export async function forceClearAndReloadApp(): Promise<boolean> {
  const hasUnsaved =
    (window as unknown as { __hasUnsavedDraft?: boolean }).__hasUnsavedDraft === true;
  if (
    hasUnsaved &&
    !window.confirm(
      "Ada perubahan draf yang belum disimpan. Tetap perbarui aplikasi sekarang?"
    )
  ) {
    return false;
  }

  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker?.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ("caches" in window && window.caches?.keys) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore cache clear errors in restricted WebViews
  }

  const params = new URLSearchParams(window.location.search);
  params.delete("reload");
  params.delete("_v");
  params.set("_v", String(Date.now()));
  const query = params.toString();
  window.location.replace(`${window.location.pathname}${query ? `?${query}` : ""}`);
  return true;
}
