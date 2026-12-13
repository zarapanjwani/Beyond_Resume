import { describe, it, expect } from 'vitest';
import { AppError } from '../src/utils/errors.js';

describe('AppError', () => {
  it('maps codes to HTTP status', () => {
    expect(new AppError('NOT_FOUND', 'x').status).toBe(404);
    expect(new AppError('RATE_LIMITED', 'x').status).toBe(429);
    expect(new AppError('INSUFFICIENT_CREDITS', 'x').status).toBe(402);
  });
});
