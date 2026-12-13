import { describe, it, expect } from 'vitest';
import { cleanMessage, normalizeRoute } from '../src/services/errorLogService.js';

describe('error log cleaning', () => {
  it('turns ids into :id and drops query strings', () => {
    expect(normalizeRoute('/api/v1/jd-matches/3fa85f64-5717-4562-b3fc-2c963f66afa6/pdf?x=1')).toBe('/jd-matches/:id/pdf');
    expect(normalizeRoute('/api/v1/chat/conversations')).toBe('/chat/conversations');
    expect(normalizeRoute('/credits?page=2')).toBe('/credits');
  });
  it('removes emails and long numbers and caps length', () => {
    expect(cleanMessage('Failed for a@b.com phone 9876543210')).toBe('Failed for [email] phone [number]');
    expect(cleanMessage('x'.repeat(500))).toHaveLength(200);
  });
});
