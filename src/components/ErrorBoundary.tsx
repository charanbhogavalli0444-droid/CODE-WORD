import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('CODEWORD ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full p-6 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-4">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Something went wrong
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              We could not render this screen safely. Please reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="w-full px-5 py-3 rounded bg-cobalt text-on-cobalt font-label text-label-lg hover:bg-cobalt-deep transition-colors"
            >
              Return to home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
