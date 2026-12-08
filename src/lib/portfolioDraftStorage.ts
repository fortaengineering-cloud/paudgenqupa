const DB_NAME = "genqupa_portfolio_draft_db";
const STORE_NAME = "draft_photos";
const DB_VERSION = 1;
const TEXT_DRAFT_KEY = "teacher_portfolio_draft_v2";

export interface PortfolioDraftText {
  studentId?: string;
  title?: string;
  aspectTag?: string;
  activityDate?: string;
  description?: string;
  savedAt?: number;
}

interface StoredPhotoRecord {
  id: number;
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePortfolioDraftFiles(files: File[]): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      files.forEach((f, idx) => {
        const record: StoredPhotoRecord = {
          id: idx + 1,
          name: f.name,
          type: f.type || "image/jpeg",
          lastModified: f.lastModified || Date.now(),
          blob: f,
        };
        store.put(record);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors in private browsing / restricted WebViews
  }
}

export async function loadPortfolioDraftFiles(): Promise<File[]> {
  try {
    const db = await openDraftDb();
    const records = await new Promise<StoredPhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredPhotoRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records.map(
      (rec) =>
        new File([rec.blob], rec.name, {
          type: rec.type || "image/jpeg",
          lastModified: rec.lastModified || Date.now(),
        })
    );
  } catch {
    return [];
  }
}

export async function clearPortfolioDraftFiles(): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors
  }
}

export function savePortfolioDraftText(draft: PortfolioDraftText): void {
  try {
    localStorage.setItem(
      TEXT_DRAFT_KEY,
      JSON.stringify({ ...draft, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadPortfolioDraftText(): PortfolioDraftText {
  try {
    const raw = localStorage.getItem(TEXT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as PortfolioDraftText) : {};
  } catch {
    return {};
  }
}

export function clearPortfolioDraftText(): void {
  try {
    localStorage.removeItem(TEXT_DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}
