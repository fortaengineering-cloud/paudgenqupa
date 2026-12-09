import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { forceClearAndReloadApp } from "@/lib/appUpdater";

export function AppUpdateBanner() {
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const lastCheckRef = useRef(0);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let active = true;

    const checkVersion = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const now = Date.now();
      if (now - lastCheckRef.current < 60_000) return;
      lastCheckRef.current = now;

      try {
        const res = await fetch(`/version.json?t=${now}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (
          active &&
          typeof data?.version === "string" &&
          data.version.trim() &&
          typeof __APP_BUILD_ID__ === "string" &&
          data.version.trim() !== __APP_BUILD_ID__
        ) {
          setAvailableVersion(data.version.trim());
        }
      } catch {
        // Silently ignore network/offline errors
      }
    };

    const initialTimer = window.setTimeout(() => {
      void checkVersion();
    }, 10_000);

    const intervalId = window.setInterval(() => {
      void checkVersion();
    }, 5 * 60_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  if (!availableVersion || dismissedVersion === availableVersion) {
    return null;
  }

  return (
    <div
      style={{ left: "calc(var(--app-sidebar-offset, 0px) + 1rem)" }}
      className="fixed bottom-16 z-50 max-w-[calc(100vw-2rem)] sm:max-w-sm print:hidden transition-[left] duration-200 animate-in slide-in-from-bottom-4 duration-300"
    >
      <div className="bg-teal-900 text-white shadow-xl rounded-2xl border border-teal-700 px-4 py-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-bold leading-snug">
              Versi terbaru Tunas GenQuPa tersedia
            </p>
            <p className="text-xs text-teal-100 mt-0.5 leading-snug">
              Simpan rapor dulu, lalu klik Perbarui saat siap.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedVersion(availableVersion)}
            aria-label="Tutup"
            className="text-teal-200 hover:text-white p-0.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={isUpdating}
            onClick={() => {
              setIsUpdating(true);
              void forceClearAndReloadApp().then((proceeded) => {
                if (!proceeded) setIsUpdating(false);
              });
            }}
            className="h-8 px-3 rounded-xl bg-white text-teal-900 hover:bg-teal-50 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isUpdating ? "animate-spin" : ""}`} />
            Perbarui
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setDismissedVersion(availableVersion)}
            className="h-8 px-3 rounded-xl text-teal-100 hover:text-white hover:bg-teal-800 text-xs font-semibold"
          >
            Nanti
          </Button>
        </div>
      </div>
    </div>
  );
}
