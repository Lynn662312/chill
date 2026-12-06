// Cancels asynchronous work when retrying, switching roles or ending a shift.
export class SessionScope {
  private generation = 0;
  private paused = false;
  private nextTimer = 0;
  private timers = new Map<number, { callback: () => void; remaining: number; started: number; handle?: ReturnType<typeof setTimeout> }>();
  private requests = new Set<AbortController>();
  token() { return this.generation; }
  isCurrent(token: number) { return !this.paused && token === this.generation; }
  isPaused() { return this.paused; }
  private arm(id: number) {
    const timer = this.timers.get(id);
    if (!timer || this.paused) return;
    timer.started = performance.now();
    timer.handle = setTimeout(() => {
      if (this.paused || !this.timers.delete(id)) return;
      timer.callback();
    }, timer.remaining);
  }
  later(callback: () => void, ms: number) {
    const id = ++this.nextTimer;
    this.timers.set(id, { callback, remaining: ms, started: 0 });
    this.arm(id);
    return id;
  }
  cancel(id: number) {
    clearTimeout(this.timers.get(id)?.handle);
    this.timers.delete(id);
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.generation++;
    for (const timer of this.timers.values()) {
      clearTimeout(timer.handle);
      timer.remaining = Math.max(0, timer.remaining - (performance.now() - timer.started));
      timer.handle = undefined;
    }
    for (const request of this.requests) request.abort();
    this.requests.clear();
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    for (const id of this.timers.keys()) this.arm(id);
  }
  async fetch(url: string, options: RequestInit) {
    if (this.paused) throw new DOMException('Simulation paused', 'AbortError');
    const controller = new AbortController();
    this.requests.add(controller);
    const timer = setTimeout(() => controller.abort(), 22000);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    finally { clearTimeout(timer); this.requests.delete(controller); }
  }
  reset() {
    this.generation++;
    this.paused = false;
    for (const timer of this.timers.values()) clearTimeout(timer.handle);
    for (const request of this.requests) request.abort();
    this.timers.clear(); this.requests.clear();
  }
}
