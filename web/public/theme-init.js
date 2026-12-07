// Sets the colours before the page is drawn, so it never flashes the wrong theme.
// React takes over in src/shared/theme.jsx
(() => {
  let mode = null;
  try { mode = localStorage.getItem("bayandbloor-theme"); } catch { /* storage unavailable */ }
  // Light until the customer picks a mode. "auto" follows the computer.
  if (!mode) mode = "light";
  if (!["light", "dark", "night"].includes(mode)) mode = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = mode;
})();
