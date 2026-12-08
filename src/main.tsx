/// <reference types="vite-plugin-pwa/client" />
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import "./index.css";

window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  const activeTag = document.activeElement?.tagName;
  const isEditing =
    activeTag === "INPUT" ||
    activeTag === "TEXTAREA" ||
    activeTag === "SELECT" ||
    (window as Window & { __hasUnsavedDraft?: boolean }).__hasUnsavedDraft === true;
  if (isEditing) return;
  try {
    if (sessionStorage.getItem("app_preload_reloaded") !== "1") {
      sessionStorage.setItem("app_preload_reloaded", "1");
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

window.addEventListener("error", (event) => {
  console.error("Global window error:", event.error || event.message);
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("Unhandled promise rejection:", event.reason);
});

const UPDATE_INTERVAL_MS = 15 * 60 * 1000; // 15 menit

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    setInterval(() => {
      registration.update().catch(() => {});
    }, UPDATE_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        registration.update().catch(() => {});
      }
    });
  },
});

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
