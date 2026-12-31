export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const notFound = (what: string) => new AppError(404, 'not-found', `${what} was not found`);
export const conflict = (message: string) => new AppError(409, 'conflict', message);
export const invalid = (message: string, details?: unknown) =>
  new AppError(400, 'invalid', message, details);
