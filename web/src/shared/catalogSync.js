const CHANNEL_NAME = "bayandbloor-catalog";
const STORAGE_KEY = "bayandbloor-catalog-updated";
const POLL_MS = 10_000;

/** Notify other open shop tabs in this browser that products or categories changed. */
export function notifyCatalogUpdated() {
  const ts = Date.now();
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ type: "catalog-updated", ts });
      channel.close();
    }
  } catch { /* BroadcastChannel unavailable */ }
  try {
    localStorage.setItem(STORAGE_KEY, String(ts));
  } catch { /* storage unavailable */ }
}

/** Listen for catalog updates across tabs, window focus, and periodic polling. */
export function subscribeCatalogUpdates(onUpdate) {
  let channel = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.addEventListener("message", (event) => {
        if (event.data?.type === "catalog-updated") onUpdate();
      });
    }
  } catch { /* BroadcastChannel unavailable */ }

  const onStorage = (event) => {
    if (event.key === STORAGE_KEY) onUpdate();
  };
  const onFocus = () => onUpdate();
  const onVisibility = () => {
    if (document.visibilityState === "visible") onUpdate();
  };

  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibility);

  const timer = window.setInterval(() => {
    if (document.visibilityState === "visible") onUpdate();
  }, POLL_MS);

  return () => {
    channel?.close();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisibility);
    window.clearInterval(timer);
  };
}
