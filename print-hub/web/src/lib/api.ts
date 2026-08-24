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

export interface StatusPayload {
  ok: boolean;
  agents: AgentInfo[];
  jobs: JobRecord[];
  publicPrint: { enabled: boolean; windowMs: number; max: number };
}

export async function fetchStatus(): Promise<StatusPayload> {
  const res = await fetch('/api/status');
  if (!res.ok) throw new Error('无法读取状态');
  return res.json() as Promise<StatusPayload>;
}

export async function sendPrint(job: unknown, token?: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const url = token ? '/api/print' : '/api/public/print';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(job),
  });
  return res.json() as Promise<{ ok: boolean; id?: string; error?: string }>;
}
