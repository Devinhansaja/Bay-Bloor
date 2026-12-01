import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/admin.css";
import ErrorBoundary from "../shared/ErrorBoundary.jsx";
import App from "./App.jsx";

createRoot(document.querySelector("#root")).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
);
