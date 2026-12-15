import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/styles.css";
import "../styles/motion.css";
import "../styles/fx.css";
import "../styles/theme.css";
import "../styles/christmas.css";
import "../styles/classic.css";
import ErrorBoundary from "../shared/ErrorBoundary.jsx";
import "../shared/firebase.js";
import App from "./App.jsx";
import { ShopProvider } from "./ShopContext.jsx";

/** Returns null if the list couldn't be loaded. */
async function load(address) {
  try {
    const r = await fetch(address);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

Promise.all([load("/api/products"), load("/api/categories")]).then(([products, categories]) => {
  createRoot(document.querySelector("#root")).render(
    <StrictMode>
      <ErrorBoundary>
        <ShopProvider products={products} categories={categories || []}><App /></ShopProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
});
