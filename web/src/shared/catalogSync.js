const CHANNEL_NAME = "bayandbloor-catalog";
const STORAGE_KEY = "bayandbloor-catalog-updated";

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

/**
 * Listen for catalog updates made in the admin panel (same browser, other tabs).
 * Avoids periodic polling so Firestore daily read quota isn't exhausted.
 */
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

  window.addEventListener("storage", onStorage);

  return () => {
    channel?.close();
    window.removeEventListener("storage", onStorage);
  };
}
