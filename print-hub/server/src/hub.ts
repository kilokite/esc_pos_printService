import { randomUUID } from 'node:crypto';
import type { WSContext } from 'hono/ws';
import type { HubConfig } from './config.js';
import type { PrintJob } from './job.js';

export interface AgentInfo {
  id: string;
  client: string;
  connectedAt: string;
}

export interface JobRecord {
  id: string;
  source: string;
  ok: boolean;
  error?: string;
  at: string;
  agentId?: string;
}

interface Agent {
  id: string;
  client: string;
  connectedAt: number;
  ws: WSContext;
}

interface Pending {
  resolve: (result: { id: string; ok: boolean; error?: string }) => void;
}

export class PrintHub {
  private agents = new Map<string, Agent>();
  private pending = new Map<string, Pending>();
  private jobs: JobRecord[] = [];
  private cursor = 0;

  constructor(private readonly config: HubConfig) {}

  addAgent(ws: WSContext, client = 'print-service'): AgentInfo {
    const id = randomUUID();
    this.agents.set(id, {
      id,
      client,
      connectedAt: Date.now(),
      ws,
    });
    console.log(`[print-hub] 打印服务上线 ${id} (${client})，在线 ${this.agents.size}`);
    return this.toInfo(this.agents.get(id)!);
  }

  removeAgent(ws: WSContext): void {
    for (const [id, agent] of this.agents) {
      if (agent.ws === ws) {
        this.agents.delete(id);
        console.log(`[print-hub] 打印服务离线 ${id}，在线 ${this.agents.size}`);
        return;
      }
    }
  }

  listAgents(): AgentInfo[] {
    return [...this.agents.values()].map((a) => this.toInfo(a));
  }

  handleAgentMessage(raw: string): void {
    let msg: { type?: string; id?: string; ok?: boolean; error?: string };
    try {
      msg = JSON.parse(raw) as typeof msg;
    } catch {
      return;
    }
    if (msg.type === 'pong' || msg.type === 'hello') return;
    if (msg.type !== 'ack' || !msg.id) return;
    const pending = this.pending.get(msg.id);
    if (!pending) return;
    this.pending.delete(msg.id);
    pending.resolve({
      id: msg.id,
      ok: msg.ok === true,
      error: msg.ok === true ? undefined : (msg.error || '打印失败'),
    });
  }

  async dispatch(job: PrintJob, source: string): Promise<{ id: string; ok: boolean; error?: string }> {
    const agent = this.pickAgent();
    if (!agent) {
      const result = { id: job.id || randomUUID(), ok: false, error: '没有在线的打印服务' };
      this.record({ ...result, source, at: new Date().toISOString() });
      return result;
    }

    const id = job.id?.trim() || randomUUID();
    const payload = { ...job, id };

    const result = await new Promise<{ id: string; ok: boolean; error?: string }>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ id, ok: false, error: '打印超时：打印服务未回执' });
      }, this.config.printTimeoutMs);

      this.pending.set(id, {
        resolve: (ack) => {
          clearTimeout(timer);
          resolve(ack);
        },
      });

      try {
        agent.ws.send(JSON.stringify({ type: 'print', id, payload }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    });

    this.record({
      ...result,
      source,
      agentId: agent.id,
      at: new Date().toISOString(),
    });
    return result;
  }

  recentJobs(): JobRecord[] {
    return this.jobs.slice(0, 30);
  }

  private pickAgent(): Agent | undefined {
    const list = [...this.agents.values()];
    if (!list.length) return undefined;
    this.cursor = (this.cursor + 1) % list.length;
    return list[this.cursor];
  }

  private record(row: JobRecord): void {
    this.jobs.unshift(row);
    if (this.jobs.length > 50) this.jobs.length = 50;
  }

  private toInfo(agent: Agent): AgentInfo {
    return {
      id: agent.id,
      client: agent.client,
      connectedAt: new Date(agent.connectedAt).toISOString(),
    };
  }
}
