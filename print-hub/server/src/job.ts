export interface PrintJob {
  id?: string;
  copies?: number;
  options?: Record<string, unknown>;
  commands: Array<{ op: string; [key: string]: unknown }>;
}

export function parsePrintJob(input: unknown): PrintJob {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('打印 JSON 必须是对象');
  }
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.commands) || raw.commands.length === 0) {
    throw new Error('commands 必须是非空数组');
  }
  const commands = raw.commands.map((cmd, i) => {
    if (typeof cmd !== 'object' || cmd === null || typeof (cmd as { op?: unknown }).op !== 'string') {
      throw new Error(`commands[${i}].op 无效`);
    }
    return cmd as PrintJob['commands'][number];
  });

  const job: PrintJob = { commands };
  if (typeof raw.id === 'string' && raw.id.trim()) job.id = raw.id;
  if (typeof raw.copies === 'number') job.copies = raw.copies;
  if (raw.options && typeof raw.options === 'object') {
    job.options = raw.options as Record<string, unknown>;
  }
  return job;
}
