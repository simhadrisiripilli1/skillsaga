import { Component } from 'react';
import { Button, Card } from './ui/index.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('UI ErrorBoundary caught an error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center space-y-5">
          <div className="text-5xl" aria-hidden="true">
            🧩
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">That scene hit a snag</h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Something unexpected happened on this screen. Reloading usually brings everything right back.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button onClick={() => window.location.reload()}>Reload page</Button>
            <Button
              variant="secondary"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.assign('/');
              }}
            >
              Go home
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}
