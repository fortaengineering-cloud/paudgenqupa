import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { forceClearAndReloadApp } from "@/lib/appUpdater";

export function ForceUpdateButton() {
  const [isUpdating, setIsUpdating] = useState(false);

  const handleForceUpdate = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    const proceeded = await forceClearAndReloadApp();
    if (!proceeded) {
      setIsUpdating(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleForceUpdate()}
      disabled={isUpdating}
      title="Muat ulang paksa & bersihkan cache aplikasi"
      aria-label="Force update aplikasi"
      style={{ left: "calc(var(--app-sidebar-offset, 0px) + 1rem)" }}
      className="fixed bottom-5 z-40 print:hidden rounded-full bg-white/95 backdrop-blur border border-teal-200 shadow-lg text-teal-800 hover:bg-teal-50 h-10 w-10 p-0 justify-center sm:w-auto sm:px-3 flex items-center gap-1.5 text-xs font-semibold transition-[left,colors] duration-200 disabled:opacity-70"
    >
      <RefreshCw className={`h-4 w-4 ${isUpdating ? "animate-spin" : ""}`} />
      <span className="hidden sm:inline">Perbarui</span>
    </button>
  );
}
