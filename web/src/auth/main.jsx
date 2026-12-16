import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/admin.css";
import "../shared/firebase.js";
import AuthPage from "./AuthPage.jsx";

const authMode = document.body.dataset.authMode;
const initialMode = authMode === "signup" ? "signup" : authMode === "profile" ? "edit-profile" : "login";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthPage initialMode={initialMode} />
  </StrictMode>,
);
