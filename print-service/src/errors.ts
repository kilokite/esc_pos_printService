export class ValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class PrinterError extends Error {
  readonly statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = 'PrinterError';
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
