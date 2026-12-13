import { Component, type ErrorInfo, type ReactNode } from 'react';
import { S } from '@/content/strings';
import { reportError } from '@/services/reportError';

/** Last safety net: a crash in one screen shows a short message instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, _info: ErrorInfo) { reportError(error.message, 'crash'); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center px-4 text-center">
        <span className="mb-5 h-px w-16 bg-gilt" aria-hidden />
        <h1>{S.common.errorTitle}</h1>
        <p className="mt-2 text-sm text-muted">{S.common.somethingWrong}</p>
        <button type="button" onClick={() => window.location.assign('/dashboard')} className="mt-6 inline-flex h-11 items-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-fg transition hover:brightness-110">{S.notFound.home}</button>
      </div>
    );
  }
}
