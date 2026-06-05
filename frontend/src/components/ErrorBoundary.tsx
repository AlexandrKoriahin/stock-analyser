import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('UI render error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="m-3 p-3 rounded-lg border border-rose-800 bg-rose-950/40 text-rose-200 text-sm">
          <div className="font-semibold mb-1">Render error in the charts/results area.</div>
          <div className="font-mono text-xs whitespace-pre-wrap break-words">{this.state.error.message}</div>
          <button
            className="mt-2 px-2 py-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700"
            onClick={() => this.setState({ error: null })}
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
