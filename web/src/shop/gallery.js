// Gallery photos from the admin panel. Loaded once and shared by the home page slideshow, the menu and the Gallery page.
import { useEffect, useState } from "react";

let loading = null;
const load = () => (loading ??= fetch("/api/gallery")
  .then((r) => (r.ok ? r.json() : []))
  .then((list) => (Array.isArray(list) ? list : []))
  .catch(() => [])); // the rest of the shop works without them

export function useGallery() {
  const [photos, setPhotos] = useState([]);
  useEffect(() => {
    let active = true;
    load().then((list) => { if (active) setPhotos(list); });
    return () => { active = false; };
  }, []);
  return photos;
}

/* The Gallery page opens from the menu, the slideshow and links to /#gallery. */
const listeners = new Set();
const closeListeners = new Set();
export const onOpenGallery = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const openGallery = (start = null) => listeners.forEach((fn) => fn(start));
export const onCloseGallery = (fn) => { closeListeners.add(fn); return () => closeListeners.delete(fn); };
export const closeGallery = () => closeListeners.forEach((fn) => fn());
