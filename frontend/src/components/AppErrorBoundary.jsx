import React from "react";

export default class AppErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (process.env.NODE_ENV !== "production") {
      console.error("ATR SAAS UI error", error, info);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6">
        <section className="w-full max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">ATR SAAS</p>
          <h1 className="mt-3 font-display text-xl font-bold tracking-tight">Não foi possível carregar esta tela</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Ocorreu um erro inesperado na interface. Recarregue a página para tentar novamente.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Recarregar página
          </button>
        </section>
      </main>
    );
  }
}
