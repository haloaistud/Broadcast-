import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { formatUserError } from '../utils/format';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  compact?: boolean;
  title?: string;
  resetKey?: string | number;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
  isFreeTierMetric: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare readonly props: Readonly<ErrorBoundaryProps>;
  declare state: ErrorBoundaryState;
  declare setState: (
    state:
      | ErrorBoundaryState
      | ((prevState: Readonly<ErrorBoundaryState>, props: Readonly<ErrorBoundaryProps>) => ErrorBoundaryState | null)
      | Pick<ErrorBoundaryState, keyof ErrorBoundaryState>
      | null,
    callback?: () => void
  ) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
      isFreeTierMetric: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || '';
    const lower = raw.toLowerCase();
    const isQuotaError = lower.includes('quota exceeded');
    const isFreeTierMetric = lower.includes('(free tier database)');
    const readable = formatUserError(error, 'An unexpected application error occurred.');
    return {
      hasError: true,
      message: readable,
      isQuotaError,
      isFreeTierMetric,
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({
        hasError: false,
        message: '',
        isQuotaError: false,
        isFreeTierMetric: false,
      });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  private handleTryAgain = () => {
    this.setState({
      hasError: false,
      message: '',
      isQuotaError: false,
      isFreeTierMetric: false,
    });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      const cfg = firebaseConfig as { projectId?: string; firestoreDatabaseId?: string };
      const upgradeUrl =
        cfg.projectId && cfg.firestoreDatabaseId
          ? `https://console.firebase.google.com/project/${encodeURIComponent(
              cfg.projectId
            )}/firestore/databases/${encodeURIComponent(
              cfg.firestoreDatabaseId
            )}/data?openUpgradeDialog=true`
          : null;

      const body = (
        <div className="w-full max-w-md rounded-xl border border-red-500/25 bg-[#111827] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3 text-red-400">
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <h1 className="font-heading text-lg font-bold text-white">
              {this.props.title || 'Studio Recovery Notice'}
            </h1>
          </div>
          <p className="text-xs leading-relaxed text-slate-300 break-words">
            {this.state.isQuotaError
              ? 'Daily Firestore free-tier usage quota was exceeded. Quota resets tomorrow at midnight Pacific, or you can upgrade your plan in the Firebase Console.'
              : this.state.message}
          </p>
          {this.state.isFreeTierMetric && upgradeUrl && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-medium text-indigo-300 underline hover:text-indigo-200"
            >
              Open Firestore database upgrade options
            </a>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleTryAgain}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.06]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload Studio
            </button>
          </div>
        </div>
      );

      if (this.props.compact) {
        return <div className="flex min-h-[340px] items-center justify-center p-6">{body}</div>;
      }

      return (
        <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
          {body}
        </div>
      );
    }
    return this.props.children;
  }
}
