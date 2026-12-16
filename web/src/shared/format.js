const number = new Intl.NumberFormat("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Prices never use a dollar sign: "CAD 189.99"
export const money = (amount) => `CAD ${number.format(amount)}`;
/** Photos are either files on this site (images/...) or full web addresses. */
export const photoUrl = (path) => (path.startsWith("https://") || path.startsWith("/") ? path : `/${path}`);
export const pad = (n) => String(n).padStart(2, "0");
export const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const cx = (...names) => names.filter(Boolean).join(" ");
