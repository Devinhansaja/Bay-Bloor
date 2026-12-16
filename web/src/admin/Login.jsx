import { useRef, useState } from "react";
import { GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, updatePassword } from "firebase/auth";
import { auth } from "../shared/firebase.js";
import { prefersReducedMotion } from "../shared/hooks.js";
import { api } from "./api.js";

const googleProvider = new GoogleAuthProvider();

function authErrorMessage(err) {
  switch (err?.code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Wrong email or password.";
    case "auth/weak-password":
      return "Please choose a stronger password (at least 8 characters).";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/popup-closed-by-user":
      return "Google sign-in was cancelled.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Please allow popups and try again.";
    default:
      return err?.message || "Sign in failed. Please try again.";
  }
}

async function syncUser(idToken) {
  const r = await fetch("/api/auth/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Sign in failed. Please try again.");
  return data.user;
}

export default function Login({ startError, onSignedIn }) {
  const form = useRef(null);
  const [mode, setMode] = useState("login"); // "login" | "forgot" | "change"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(startError);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const shake = () => {
    if (!prefersReducedMotion()) form.current?.animate({ translate: ["0", "-9px", "8px", "-5px", "3px", "0"] }, 420);
  };

  async function onSubmit(e) {
    e.preventDefault();
    if (!auth) {
      setError("Firebase Authentication is not configured.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");

    if (mode === "forgot") {
      try {
        const cleanEmail = email.trim();
        await api("POST", "/reset-password", { email: cleanEmail });
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice(`Password reset link sent to ${cleanEmail}. Check your inbox (and spam folder).`);
      } catch (err) {
        setError(authErrorMessage(err));
        shake();
      }
      setBusy(false);
      return;
    }

    if (mode === "change") {
      try {
        if (newPassword.length < 8) throw new Error("New password must be at least 8 characters.");
        if (newPassword !== confirmPassword) throw new Error("New passwords do not match.");
        const cleanEmail = email.trim();
        await api("POST", "/reset-password", { email: cleanEmail });
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        await updatePassword(cred.user, newPassword);
        await signOut(auth).catch(() => {});
        setMode("login");
        setPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setNotice("Password changed successfully! Sign in with your new password.");
      } catch (err) {
        setError(authErrorMessage(err));
        shake();
      }
      setBusy(false);
      return;
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await cred.user.getIdToken(true);
      const user = await syncUser(idToken);
      if (user.role !== "admin") {
        location.replace("/");
        return;
      }
      await api("POST", "/login", { idToken });
      await onSignedIn();
    } catch (err) {
      setError(authErrorMessage(err));
      shake();
    }
    setPassword("");
    setBusy(false);
  }

  function switchMode(next) {
    setMode(next);
    setError("");
    setNotice("");
    setPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  async function handleGoogleSignIn() {
    if (!auth) {
      setError("Firebase Authentication is not configured.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken(true);
      const user = await syncUser(idToken);
      if (user.role !== "admin") {
        location.replace("/");
        return;
      }
      await api("POST", "/login", { idToken });
      await onSignedIn();
    } catch (err) {
      setError(authErrorMessage(err));
      shake();
    }
    setBusy(false);
  }

  return (
    <main className="login">
      <form ref={form} onSubmit={onSubmit}>
        <img src="/images/logo.png" alt="" />
        <h1>{mode === "login" ? "Store Admin" : mode === "forgot" ? "Forgot Password" : "Change Password"}</h1>
        {mode === "forgot" && (
          <p className="hint">Enter your authorized administrator email. We'll send a verification link to reset your password.</p>
        )}
        <label>Email <input type="email" name="email" autoComplete="username" required maxLength="200"
          value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {mode !== "forgot" && (
          <label>{mode === "change" ? "Current password" : "Password"}
            <input type="password" name="password" autoComplete="current-password" required maxLength="200"
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {mode === "change" && (
          <>
            <label>New password (8+ characters)
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </label>
            <label>Confirm new password
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </label>
          </>
        )}
        <button className="btn" disabled={busy}>
          {mode === "login" ? "Sign In" : mode === "forgot" ? "Send Reset Email" : "Change Password"}
        </button>
        {mode === "login" && (
          <button type="button" className="btn light google-btn" disabled={busy} onClick={handleGoogleSignIn}>
            <svg viewBox="0 0 24 24" className="google-icon" aria-hidden="true">
              <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.5Z" />
              <path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10 10 0 0 0 12 22Z" />
              <path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.8V7.1H2.8a10 10 0 0 0 0 9.2l3.4-2.7Z" />
              <path fill="#EA4335" d="M12 6c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.8 7.1l3.4 2.7C7 7.3 9.3 6 12 6Z" />
            </svg>
            Continue with Google
          </button>
        )}
        {mode === "login" ? (
          <div className="login-links">
            <button type="button" className="login-link" disabled={busy} onClick={() => switchMode("forgot")}>Forgot password?</button>
            <button type="button" className="login-link" disabled={busy} onClick={() => switchMode("change")}>Change password</button>
          </div>
        ) : (
          <button type="button" className="login-link" disabled={busy} onClick={() => switchMode("login")}>Back to Sign In</button>
        )}
        {notice && <p className="success" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </main>
  );
}
