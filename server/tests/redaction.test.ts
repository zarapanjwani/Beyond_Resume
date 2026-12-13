import { describe, it, expect } from 'vitest';
import { redactText, redactDeep } from '../src/services/redactionService.js';

const ctx = { name: 'Priya Sharma', email: 'priya.sharma@gmail.com' };

describe('redaction', () => {
  it('removes emails', () => {
    expect(redactText('Contact me at someone.else@company.co.in please', ctx)).toBe('Contact me at [EMAIL] please');
    expect(redactText('priya.sharma@gmail.com', ctx)).toBe('[EMAIL]');
  });

  it('removes Indian and international phone numbers', () => {
    expect(redactText('Call +91 98765 43210 now', ctx)).toContain('[PHONE]');
    expect(redactText('Call 9876543210', ctx)).toBe('Call [PHONE]');
    expect(redactText('Call 98765-43210', ctx)).toBe('Call [PHONE]');
    expect(redactText('Phone: +1 (415) 555-2671', ctx)).toContain('[PHONE]');
    expect(redactText('Phone: 415-555-2671', ctx)).toContain('[PHONE]');
    expect(redactText('Reach +44 20 7946 0958', ctx)).toContain('[PHONE]');
  });

  it('does not eat normal numbers, years or metrics', () => {
    const s = 'Improved load time by 40% for 10000 users between 2022-2024 using 3 microservices';
    expect(redactText(s, ctx)).toBe(s);
  });

  it('removes URLs, bare domains and handles', () => {
    expect(redactText('See https://github.com/priya123/app', ctx)).toBe('See [LINK]');
    expect(redactText('Portfolio: www.priyasharma.dev', ctx)).toBe('Portfolio: [LINK]');
    expect(redactText('linkedin.com/in/priya-sharma-123', ctx)).toBe('[LINK]');
    expect(redactText('Twitter: @priya_codes', ctx)).toBe('Twitter: [LINK]');
  });

  it('keeps technical text such as annotations and dotted names', () => {
    const s = 'Used @Override and @Component in Spring; Node.js, ASP.NET and Vue.js';
    expect(redactText(s, ctx)).toBe(s);
  });

  it("removes the account holder's own name, including single parts", () => {
    expect(redactText('Priya Sharma built a chat app', ctx)).toBe('[NAME] built a chat app');
    expect(redactText('Mentored by Sharma', ctx)).toBe('Mentored by [NAME]');
    expect(redactText('PRIYA led the team', ctx)).toBe('[NAME] led the team');
  });

  it('removes labelled postal codes and street-like addresses', () => {
    expect(redactText('Pincode: 110001', ctx)).toContain('[ADDRESS]');
    expect(redactText('New Delhi - 110001', ctx)).toContain('[ADDRESS]');
    expect(redactText('Flat 4B, Green Park Colony, Delhi', ctx)).toContain('[ADDRESS]');
    expect(redactText('221 Baker Street, London', ctx)).toContain('[ADDRESS]');
  });

  it('does not treat a 6 digit user count as a postal code', () => {
    expect(redactText('Handled 100000 requests per day', ctx)).toBe('Handled 100000 requests per day');
  });

  it('redacts deeply inside objects and arrays', () => {
    const out = redactDeep({ a: ['mail me@x.com'], b: { c: 'Priya Sharma', n: 5 } }, ctx);
    expect(out).toEqual({ a: ['mail [EMAIL]'], b: { c: '[NAME]', n: 5 } });
  });

  it('removes extra terms such as the institution', () => {
    expect(redactText('Studied at ABC Institute of Technology', { extraTerms: ['ABC Institute of Technology'] })).toBe('Studied at [ORG]');
  });
});
