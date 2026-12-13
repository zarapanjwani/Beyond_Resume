/**
 * Concurrency limiter with back-pressure. Free tiers have tight limits, so only `max` jobs run at once.
 * When too many jobs are already waiting (or one waits too long) the job is rejected quickly with a
 * friendly error instead of piling up in memory and making every user wait.
 */
export type QueueOptions = {
  maxWaiting?: number;
  maxWaitMs?: number;
  /** Builds the error thrown when the queue is full or the wait is too long. */
  onFull: () => Error;
};

type Waiter = { resolve: () => void; reject: (e: Error) => void; timer?: NodeJS.Timeout };

export class ConcurrencyQueue {
  private active = 0;
  private waiting: Waiter[] = [];

  constructor(
    private readonly max: number,
    private readonly opts: QueueOptions,
  ) {}

  async acquire(): Promise<() => void> {
    if (this.active >= this.max) {
      if (this.waiting.length >= (this.opts.maxWaiting ?? 50)) throw this.opts.onFull();
      await new Promise<void>((resolve, reject) => {
        const w: Waiter = { resolve, reject };
        w.timer = setTimeout(() => {
          this.waiting = this.waiting.filter((x) => x !== w);
          reject(this.opts.onFull());
        }, this.opts.maxWaitMs ?? 60_000);
        w.timer.unref?.();
        this.waiting.push(w);
      });
    }
    this.active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active -= 1;
      const next = this.waiting.shift();
      if (next) {
        if (next.timer) clearTimeout(next.timer);
        next.resolve();
      }
    };
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  get stats() {
    return { active: this.active, waiting: this.waiting.length };
  }
}
