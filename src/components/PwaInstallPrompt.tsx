import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const DISMISS_KEY = "pwa_install_dismissed_at";
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafariBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isWebkit = /WebKit/i.test(ua);
  const isCriOS = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
  return isIos && isWebkit && !isCriOS;
}

function wasRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < THREE_DAYS_MS;
  } catch {
    return false;
  }
}

export function PwaInstallPrompt() {
  const { toast } = useToast();
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => (typeof window !== "undefined" ? window.__deferredInstallPrompt ?? null : null)
  );
  const [isIos] = useState<boolean>(() => isIosSafariBrowser());
  const [dismissed, setDismissed] = useState<boolean>(() => wasRecentlyDismissed());
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const onAvailable = () => {
      if (window.__deferredInstallPrompt) {
        setDeferredPrompt(window.__deferredInstallPrompt);
      }
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      window.__deferredInstallPrompt = null;
      toast({
        title: "Aplikasi Tunas GenQuPa berhasil dipasang!",
        description: "Buka langsung dari layar utama perangkat Anda.",
      });
    };

    window.addEventListener("pwa-install-available", onAvailable);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("pwa-install-available", onAvailable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [toast]);

  if (installed) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleDismiss = () => {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (isIos) {
      setShowIosGuide(true);
      return;
    }
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      window.__deferredInstallPrompt = null;
    } else {
      handleDismiss();
    }
  };

  const showBanner = !dismissed || showIosGuide;

  return (
    <>
      {showBanner ? (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 print:hidden animate-in slide-in-from-bottom-4 duration-300">
          <div className="rounded-2xl border border-teal-200 bg-white/95 backdrop-blur shadow-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <img
                src="/icons/icon-192.png"
                alt="Tunas GenQuPa"
                className="h-11 w-11 rounded-xl border border-teal-100 shrink-0 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 leading-tight">
                  Pasang Aplikasi Tunas GenQuPa
                </p>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Akses lebih cepat dari layar utama HP/Laptop tanpa buka browser.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Tutup"
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIos ? (
              <div className="rounded-xl bg-teal-50/80 border border-teal-100 p-2.5 text-xs text-teal-950 space-y-1">
                <p className="font-semibold">Cara pasang di iPhone / iPad:</p>
                <p className="flex items-center gap-1.5">
                  1. Ketuk ikon <Share className="h-3.5 w-3.5 inline text-teal-700" />{" "}
                  <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                </p>
                <p>
                  2. Pilih <strong>&ldquo;Tambah ke Layar Utama&rdquo;</strong> (Add to Home Screen).
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="flex-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white h-9 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Install Sekarang
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDismiss}
                  className="rounded-xl border-slate-200 text-slate-600 h-9 text-xs"
                >
                  Nanti
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="fixed bottom-4 left-4 z-40 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setDismissed(false);
              if (isIos) setShowIosGuide(true);
              else void handleInstallClick();
            }}
            className="rounded-full bg-white/95 backdrop-blur border-teal-300 text-teal-800 hover:bg-teal-50 shadow-md h-8 px-3 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Install App
          </Button>
        </div>
      )}
    </>
  );
}
