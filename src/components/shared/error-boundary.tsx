import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean; message: string };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message:
        error instanceof Error ? error.message : "Kesalahan tidak diketahui.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ui]", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6 dark:bg-gray-950">
          <div
            role="alert"
            className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-theme-lg dark:border-red-500/30 dark:bg-gray-900"
          >
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-red-100 text-xl font-bold text-red-600 dark:bg-red-500/15 dark:text-red-400">
              !
            </div>
            <h1 className="mt-4 text-lg font-semibold text-gray-800 dark:text-white/90">
              Terjadi kesalahan pada tampilan
            </h1>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Silakan muat ulang halaman. Jika masalah berlanjut, hubungi admin
              SPPG.
            </p>
            {this.state.message && (
              <p className="mt-3 max-h-32 overflow-auto rounded-lg bg-gray-50 p-3 font-mono text-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.reload();
              }}
              className="mt-5 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-600"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
