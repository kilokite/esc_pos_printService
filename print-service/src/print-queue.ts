import { randomUUID } from 'node:crypto';
import type { AppConfig } from './config';
import { errorMessage } from './errors';
import { executePrint } from './printer';
import type { PrintJob } from './receipt/types';

export interface EnqueueResult {
  id: string;
  queued: number;
}

export class PrintQueue {
  private chain: Promise<void> = Promise.resolve();
  private pending = 0;

  constructor(private readonly config: AppConfig) {}

  get pendingCount(): number {
    return this.pending;
  }

  run(job: PrintJob): { result: EnqueueResult; done: Promise<void> } {
    const id = job.id?.trim() || randomUUID();
    const prepared: PrintJob = { ...job, id };
    this.pending += 1;
    const queued = this.pending;

    const done = this.chain.then(() => executePrint(prepared, this.config));
    this.chain = done.then(
      () => {
        console.log(`[print-service] 打印完成 ${id}`);
      },
      (err) => {
        console.error(`[print-service] 打印失败 ${id}:`, errorMessage(err));
      },
    ).finally(() => {
      this.pending -= 1;
    });

    return { result: { id, queued }, done };
  }
}
