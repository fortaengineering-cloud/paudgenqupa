import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

async function clearCachesAndHardReload() {
  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ("caches" in window && window.caches.keys) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore cache clear errors in restricted WebViews
  }
  const sep = window.location.search ? "&" : "?";
  window.location.replace(
    `${window.location.pathname}${window.location.search}${sep}reload=${Date.now()}`
  );
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: "",
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || "Terjadi kesalahan yang tidak terduga.",
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught React error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAF8F3]">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-center">
            <h1 className="text-lg font-bold text-slate-900">
              Terjadi Kendala Tampilan
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Aplikasi mengalami gangguan saat memuat halaman. Tekan tombol di bawah untuk membersihkan cache dan memuat ulang.
            </p>
            <div className="max-h-32 overflow-y-auto rounded-xl bg-slate-50 border border-slate-200 p-3 text-left text-xs font-mono text-red-700 break-words">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => void clearCachesAndHardReload()}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
            >
              Muat Ulang &amp; Bersihkan Cache
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
