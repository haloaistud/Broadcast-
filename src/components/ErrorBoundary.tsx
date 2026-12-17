import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare readonly props: Readonly<{ children: React.ReactNode }>;
  declare state: ErrorBoundaryState;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error?.message || 'An unexpected application error occurred.';
    let isQuotaError = readable.toLowerCase().includes('quota exceeded');
    try {
      const parsed = JSON.parse(readable);
      if (parsed && typeof parsed.error === 'string') {
        isQuotaError = isQuotaError || parsed.error.toLowerCase().includes('quota exceeded');
        readable = parsed.error;
      }
    } catch {
      // Plain error message
    }
    return {
      hasError: true,
      message: readable,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-red-500/25 bg-[#111827] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h1 className="font-heading text-lg font-bold text-white">Studio Recovery Notice</h1>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              {this.state.isQuotaError
                ? 'Daily Firestore free-tier usage quota was exceeded. Quota resets tomorrow, or you can upgrade your Firebase plan in the Firebase Console.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
