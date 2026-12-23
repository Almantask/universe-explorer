interface Job {
  key: string;
  priority: number;
  run: (signal: AbortSignal) => Promise<void>;
  /** The last round of requests that still wanted this. */
  round: number;
}

/**
 * Downloads a few things at a time, most wanted first. Requests are repeated
 * every frame they are still wanted; anything not repeated is dropped before it
 * starts, so a fast flight does not queue up places already left behind.
 */
export class RequestQueue {
  private readonly waiting = new Map<string, Job>();
  private readonly running = new Set<string>();
  private readonly limit: number;
  private round = 0;
  /** Called whenever something has finished downloading. */
  onDone: () => void = () => {};

  constructor(limit = 12) {
    this.limit = limit;
  }

  get busy(): boolean {
    return this.waiting.size + this.running.size > 0;
  }

  /** Lower priorities go first. `keep` holds the request even if it is never repeated. */
  request(key: string, priority: number, run: Job['run'], keep = false): void {
    if (this.running.has(key)) return;
    const round = keep ? Infinity : this.round;
    const job = this.waiting.get(key);
    if (job) {
      job.priority = Math.min(priority, job.round < this.round ? Infinity : job.priority);
      job.round = Math.max(job.round, round);
    } else {
      this.waiting.set(key, { key, priority, run, round });
    }
  }

  /** Call once per frame, after all requests for it have been made. */
  flush(): void {
    for (const [key, job] of this.waiting) if (job.round < this.round) this.waiting.delete(key);
    this.round++;
    this.start();
  }

  private start(): void {
    if (this.running.size >= this.limit || this.waiting.size === 0) return;
    const next = [...this.waiting.values()].sort((a, b) => a.priority - b.priority);
    for (const job of next.slice(0, this.limit - this.running.size)) {
      this.waiting.delete(job.key);
      this.running.add(job.key);
      job.run(AbortSignal.timeout(20_000)).finally(() => {
        this.running.delete(job.key);
        this.start();
        this.onDone();
      });
    }
  }
}
