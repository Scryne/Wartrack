import React from 'react';

interface ErrorBoundaryProps {
  /** What broke, in the operator's words: "Harita", "Haber listesi". */
  name: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error(`[${this.props.name}]`, error, errorInfo);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="empty empty-fill" role="alert">
        <p className="empty-title">{this.props.name} açılamadı</p>
        <p className="empty-body">Diğer bölümler çalışmaya devam ediyor. Yeniden açmak sorunu çözmezse sayfayı yenileyin.</p>
        <div className="empty-actions">
          <button type="button" className="btn" onClick={() => this.setState({ hasError: false })}>
            Yeniden aç
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
            Sayfayı yenile
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
