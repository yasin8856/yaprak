interface Job {
  priority: number;
  order: number;
  signal: AbortSignal;
  run: () => Promise<void>;
}

/**
 * Serialises expensive page work. Lower priority numbers run first, aborted jobs are
 * dropped, and the whole queue can be paused while a page turn is animating.
 */
export class RenderQueue {
  private jobs: Job[] = [];
  private running = 0;
  private paused = false;
  private counter = 0;
  private readonly concurrency: number;

  constructor(concurrency = 1) {
    this.concurrency = concurrency;
  }

  add<T>(priority: number, signal: AbortSignal, task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const abort = () => reject(new DOMException('Aborted', 'AbortError'));
      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true });
      this.jobs.push({
        priority,
        order: this.counter++,
        signal,
        run: () =>
          task()
            .then(resolve, reject)
            .finally(() => signal.removeEventListener('abort', abort)),
      });
      this.pump();
    });
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) this.pump();
  }

  private pump(): void {
    while (!this.paused && this.running < this.concurrency) {
      this.jobs = this.jobs.filter((job) => !job.signal.aborted);
      if (this.jobs.length === 0) return;
      this.jobs.sort((a, b) => a.priority - b.priority || a.order - b.order);
      const job = this.jobs.shift() as Job;
      this.running++;
      void job.run().finally(() => {
        this.running--;
        this.pump();
      });
    }
  }
}
