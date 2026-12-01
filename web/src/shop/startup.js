// Read once when the page opens, before React starts.
import { prefersReducedMotion } from "../shared/hooks.js";

// Coming back from Stripe: /?order=success&session_id=... or /?order=cancelled
const query = new URLSearchParams(location.search);
export const orderReturn = query.get("order");
export const orderSession = query.get("session_id") || "";
if (orderReturn) history.replaceState(null, "", location.pathname);

// The opening screen plays once per visit.
let seen = "1";
try {
  seen = sessionStorage.getItem("bb-intro");
  sessionStorage.setItem("bb-intro", "1");
} catch { /* storage unavailable */ }
export const showIntro = !seen && !orderReturn && !prefersReducedMotion();
