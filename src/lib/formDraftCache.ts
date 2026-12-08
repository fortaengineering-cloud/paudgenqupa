declare global {
  interface Window {
    __hasUnsavedDraft?: boolean;
  }
}

export function setHasUnsavedDraft(hasDraft: boolean): void {
  if (typeof window !== "undefined") {
    window.__hasUnsavedDraft = hasDraft;
  }
}

export function saveFormDraft<T>(key: string, data: T): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ data, updatedAt: Date.now() })
    );
    setHasUnsavedDraft(true);
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

export function loadFormDraft<T>(key: string): { data: T; updatedAt: number } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: T; updatedAt?: number };
    if (!parsed || parsed.data === undefined) return null;
    return { data: parsed.data, updatedAt: parsed.updatedAt ?? 0 };
  } catch {
    return null;
  }
}

export function clearFormDraft(key: string): void {
  try {
    localStorage.removeItem(key);
    setHasUnsavedDraft(false);
  } catch {
    // Ignore storage errors
  }
}
