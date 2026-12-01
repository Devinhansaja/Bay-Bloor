import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/styles.css";
import "../styles/motion.css";
import "../styles/fx.css";
import "../styles/theme.css";
import "../styles/christmas.css";
import ErrorBoundary from "../shared/ErrorBoundary.jsx";
import App from "./App.jsx";
import { ShopProvider } from "./ShopContext.jsx";

document.documentElement.classList.add("js"); // turns on the scroll-in animations

async function loadProducts() {
  try {
    const r = await fetch("/api/products");
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

loadProducts().then((products) => {
  createRoot(document.querySelector("#root")).render(
    <StrictMode>
      <ErrorBoundary>
        <ShopProvider products={products}><App /></ShopProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
});
