import { describe, it, expect } from 'vitest';
import { extractJson } from '../src/ai/client.js';
import { ConcurrencyQueue } from '../src/ai/queue.js';

describe('extractJson', () => {
  it('parses plain, fenced and noisy JSON', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! Here you go: {"a":{"b":2}} thanks')).toEqual({ a: { b: 2 } });
  });
  it('throws on non JSON', () => {
    expect(() => extractJson('no json here')).toThrow();
  });
});

describe('ConcurrencyQueue', () => {
  it('never runs more than max tasks at once', async () => {
    const q = new ConcurrencyQueue(2, { onFull: () => new Error('full') });
    let active = 0;
    let peak = 0;
    const task = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 15));
      active--;
    };
    await Promise.all(Array.from({ length: 8 }, () => q.run(task)));
    expect(peak).toBeLessThanOrEqual(2);
  });

  it('rejects quickly when too many jobs are waiting', async () => {
    const q = new ConcurrencyQueue(1, { maxWaiting: 1, onFull: () => new Error('full') });
    let release!: () => void;
    const first = q.run(() => new Promise<void>((r) => { release = r; }));
    const second = q.run(async () => 'ok');
    await expect(q.run(async () => 'x')).rejects.toThrow('full');
    release();
    await first;
    await expect(second).resolves.toBe('ok');
  });
  it('rejects a job that waits too long', async () => {
    const q = new ConcurrencyQueue(1, { maxWaitMs: 20, onFull: () => new Error('slow') });
    let release!: () => void;
    const first = q.run(() => new Promise<void>((r) => { release = r; }));
    await expect(q.run(async () => 'x')).rejects.toThrow('slow');
    release();
    await first;
    expect(q.stats).toEqual({ active: 0, waiting: 0 });
  });
});
