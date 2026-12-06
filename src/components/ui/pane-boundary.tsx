"use client";

import { Component, type ReactNode } from "react";

/**
 * Keeps one broken panel from taking down the whole screen (T-14.07.01). The rest of the
 * cockpit keeps working; "Try again" re-mounts just this panel.
 */
export class PaneBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null; tries: number }> {
  state: { error: Error | null; tries: number } = { error: null, tries: 0 };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[pane:${this.props.name}]`, error);
  }

  render() {
    if (!this.state.error) return <div key={this.state.tries} className="contents">{this.props.children}</div>;
    return (
      <div role="alert" className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-bad p-3 text-sm">
        <p>
          <span className="font-medium text-bad">{this.props.name} hit a problem.</span> The rest of the screen still works, and saved notes are safe.
        </p>
        <button
          type="button"
          onClick={() => this.setState((s) => ({ error: null, tries: s.tries + 1 }))}
          className="min-h-9 rounded-md border border-border bg-surface px-3"
        >
          Try again
        </button>
      </div>
    );
  }
}
