import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error) {
    console.error('[DARNA CHEF ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF7F0] text-[#13221C] p-6">
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#E5DECB] p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#0A3D2E]">DARNA CHEF</h1>
            <p className="text-sm text-[#52625B]">
              حدث خطأ غير متوقّع — Une erreur inattendue est survenue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-[#0A3D2E] text-white text-sm font-medium"
            >
              إعادة التحميل / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
