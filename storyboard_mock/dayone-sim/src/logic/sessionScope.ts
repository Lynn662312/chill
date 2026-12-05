// Cancels asynchronous work when retrying, switching roles or ending a shift.
export class SessionScope {
  private generation = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private requests = new Set<AbortController>();
  token() { return this.generation; }
  isCurrent(token: number) { return token === this.generation; }
  later(callback: () => void, ms: number) {
    const token = this.token();
    const timer = setTimeout(() => { this.timers.delete(timer); if (this.isCurrent(token)) callback(); }, ms);
    this.timers.add(timer);
    return timer;
  }
  async fetch(url: string, options: RequestInit) {
    const controller = new AbortController();
    this.requests.add(controller);
    const timer = setTimeout(() => controller.abort(), 22000);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    finally { clearTimeout(timer); this.requests.delete(controller); }
  }
  reset() {
    this.generation++;
    for (const timer of this.timers) clearTimeout(timer);
    for (const request of this.requests) request.abort();
    this.timers.clear(); this.requests.clear();
  }
}
