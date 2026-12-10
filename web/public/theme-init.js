// Sets the colours before the page is drawn, so it never flashes the wrong theme.
// React takes over in src/shared/theme.jsx
(() => {
  let mode = "auto";
  try { mode = localStorage.getItem("bayandbloor-theme"); } catch { /* storage unavailable */ }
  if (!["light", "dark", "night"].includes(mode)) mode = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = mode;
})();
