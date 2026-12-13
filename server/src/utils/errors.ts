/** Standard API error codes (PRD section 4.1). */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INSUFFICIENT_CREDITS'
  | 'DAILY_LIMIT_REACHED'
  | 'NO_RESUME'
  | 'JD_INPUT_CONFLICT'
  | 'AI_UNAVAILABLE'
  | 'AI_INVALID_OUTPUT'
  | 'FILE_INVALID'
  | 'CONFLICT'
  | 'BUSY'
  | 'INTERNAL';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  INSUFFICIENT_CREDITS: 402,
  DAILY_LIMIT_REACHED: 429,
  NO_RESUME: 409,
  JD_INPUT_CONFLICT: 400,
  AI_UNAVAILABLE: 503,
  AI_INVALID_OUTPUT: 502,
  FILE_INVALID: 400,
  CONFLICT: 409,
  BUSY: 503,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields?: Record<string, string>;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    opts: { fields?: Record<string, string>; details?: Record<string, unknown>; status?: number } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = opts.status ?? STATUS[code];
    this.fields = opts.fields;
    this.details = opts.details;
  }
}

export const notFound = (message = 'Not found.') => new AppError('NOT_FOUND', message);
export const unauthenticated = (message = 'Please log in to continue.') => new AppError('UNAUTHENTICATED', message);
export const validationError = (message: string, fields?: Record<string, string>) =>
  new AppError('VALIDATION_ERROR', message, { fields });
