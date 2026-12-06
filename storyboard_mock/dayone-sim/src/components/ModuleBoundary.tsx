import { Component, type ReactNode } from 'react';

/** A failed optional scene must always leave a way back to career selection. */
export class ModuleBoundary extends Component<{ onExit: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="fixed inset-0 grid place-items-center bg-stone-900 p-6 text-stone-100">
      <div className="max-w-sm rounded-2xl border border-white/15 p-6 shadow-2xl">
        <h1 className="text-xl font-bold">The hospital could not load</h1>
        <p className="my-4 text-sm text-stone-300">Check your connection and that WebGL is enabled, then try opening the Doctor module again.</p>
        <button className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-stone-950" onClick={this.props.onExit}>Return to role selection</button>
      </div>
    </div>;
  }
}
