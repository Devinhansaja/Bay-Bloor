import { useRef, useState } from "react";
import { prefersReducedMotion } from "../shared/hooks.js";
import { api } from "./api.js";

export default function Login({ startError, onSignedIn }) {
  const form = useRef(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState(startError);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("POST", "/login", { password });
      await onSignedIn();
    } catch (err) {
      setError(err.message);
      if (!prefersReducedMotion()) form.current?.animate({ translate: ["0", "-9px", "8px", "-5px", "3px", "0"] }, 420);
    }
    setPassword("");
    setBusy(false);
  }

  return (
    <main className="login">
      <form ref={form} onSubmit={onSubmit}>
        <img src="/images/logo.png" alt="" />
        <h1>Store Admin</h1>
        <label>Password <input type="password" name="password" autoComplete="current-password" required maxLength="200"
          value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="btn" disabled={busy}>Sign In</button>
        <p className="error" role="alert">{error}</p>
      </form>
    </main>
  );
}
