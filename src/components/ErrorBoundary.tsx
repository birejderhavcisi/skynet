import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Beklenmeyen bir hata oluştu.' };
  }

  override componentDidCatch(error: Error) {
    console.error('SkyNet UI ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-background text-white flex items-center justify-center p-6">
          <div className="w-full max-w-[380px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col items-center text-center gap-4">
            <h1 className="text-[18px] font-semibold text-white">Bir sorun oluştu</h1>
            <p className="text-[13px] text-on-surface-variant break-words">
              Bağlantı veya veri erişimi sırasında bir hata yakalandı. Sayfayı yenileyerek tekrar deneyebilirsin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Sayfayı Yenile</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
