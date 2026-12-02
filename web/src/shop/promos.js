// Offers and events from the admin panel. Loaded once and shared by the bar, the popup and the Offers section.
import { useEffect, useState } from "react";

let loading = null;
const load = () => (loading ??= fetch("/api/promos")
  .then((r) => (r.ok ? r.json() : []))
  .then((list) => (Array.isArray(list) ? list : []))
  .catch(() => [])); // the rest of the shop works without them

export function usePromos() {
  const [promos, setPromos] = useState([]);
  useEffect(() => {
    let active = true;
    load().then((list) => { if (active) setPromos(list); });
    return () => { active = false; };
  }, []);
  return promos;
}

/** Which offer or event each product is in: product id → the newest offer that lists it. */
export function useOfferFor() {
  const promos = usePromos();
  const map = new Map();
  for (const p of promos) for (const id of p.products || []) if (!map.has(id)) map.set(id, p);
  return map;
}
