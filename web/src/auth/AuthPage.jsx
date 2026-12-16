import { useEffect, useRef, useState } from "react";
import {
  EmailAuthProvider, GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged,
  reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword,
  signInWithPopup, signOut, updatePassword, updateProfile,
} from "firebase/auth";
import { auth } from "../shared/firebase.js";
import { prefersReducedMotion } from "../shared/hooks.js";
import ThemePicker from "../shared/theme.jsx";
import { ToastHost, toast } from "../shared/toast.jsx";

const googleProvider = new GoogleAuthProvider();

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="google-icon" aria-hidden="true">
      <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.5Z" />
      <path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.8V7.1H2.8a10 10 0 0 0 0 9.2l3.4-2.7Z" />
      <path fill="#EA4335" d="M12 6c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.8 7.1l3.4 2.7C7 7.3 9.3 6 12 6Z" />
    </svg>
  );
}

function authError(err) {
  switch (err?.code) {
    case "auth/invalid-email": return "Please enter a valid email address.";
    case "auth/email-already-in-use": return "An account with this email already exists. Please sign in.";
    case "auth/weak-password": return "Password must be at least 8 characters.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "Wrong email or password.";
    case "auth/popup-closed-by-user": return "Google sign-in was cancelled.";
    case "auth/popup-blocked": return "Popup was blocked by your browser. Please allow popups and try again.";
    case "auth/too-many-requests": return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/user-disabled": return "This account has been disabled.";
    default: return err?.message || "Something went wrong. Please try again.";
  }
}

async function sendJson(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function userInitials(user) {
  const src = String(user?.name || user?.email || "").trim();
  if (!src) return "U";
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function AuthPage({ initialMode }) {
  const form = useRef(null);
  const redirecting = useRef(false);
  const [user, setUser] = useState(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [hasPasswordProvider, setHasPasswordProvider] = useState(false);
  const [mode, setMode] = useState(initialMode); // login | signup | forgot | change | edit-profile | change-signed
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const shake = () => {
    if (!prefersReducedMotion()) form.current?.animate({ translate: ["0", "-9px", "8px", "-5px", "3px", "0"] }, 420);
  };

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!auth) { setAuthReady(true); return undefined; }
    return onAuthStateChanged(auth, async (fbUser) => {
      if (redirecting.current) return;
      if (!fbUser) {
        setUser(null);
        setHasPasswordProvider(false);
        setAuthReady(true);
        if (initialMode === "edit-profile") location.replace("/sign-in");
        return;
      }
      setHasPasswordProvider(fbUser.providerData.some((p) => p.providerId === "password"));
      try {
        let synced;
        let usedToken;
        try {
          usedToken = await fbUser.getIdToken(false);
          ({ user: synced } = await sendJson("POST", "/api/auth/sync", { idToken: usedToken, name: fbUser.displayName || "" }));
        } catch {
          usedToken = await fbUser.getIdToken(true);
          ({ user: synced } = await sendJson("POST", "/api/auth/sync", { idToken: usedToken, name: fbUser.displayName || "" }));
        }
        if (initialMode === "login") {
          redirecting.current = true;
          if (synced.role === "admin") {
            try {
              await sendJson("POST", "/api/admin/login", { idToken: usedToken });
              location.replace("/admin");
              return;
            } catch {
              redirecting.current = false;
            }
          } else {
            location.replace("/");
            return;
          }
        }
        setUser(synced);
        if (initialMode === "edit-profile") setName(synced.name || "");
      } catch (err) {
        console.warn("Account sync failed:", err?.message || err);
        const fallback = {
          uid: fbUser.uid, email: fbUser.email || "", name: fbUser.displayName || "",
          photoURL: fbUser.photoURL || "", role: "customer",
        };
        setUser(fallback);
        if (initialMode === "edit-profile") setName(fallback.name || "");
      }
      setAuthReady(true);
    });
  }, [initialMode]);

  function resetMessages(nextMode) {
    if (nextMode) setMode(nextMode);
    setError("");
    setNotice("");
    setPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  function openEditProfile() {
    setName(user?.name || "");
    resetMessages("edit-profile");
  }

  async function completeAuth(fbUser, displayName = "") {
    redirecting.current = true;
    try {
      const idToken = await fbUser.getIdToken(true);
      const { user: synced } = await sendJson("POST", "/api/auth/sync", { idToken, name: displayName || fbUser.displayName || "" });
      if (synced.role === "admin") {
        await sendJson("POST", "/api/admin/login", { idToken });
        location.replace("/admin");
        return;
      }
      location.replace("/");
    } catch (err) {
      redirecting.current = false;
      throw err;
    }
  }

  async function handleGoogleSignIn() {
    if (!auth) { setError("Firebase Authentication is not configured."); return; }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await completeAuth(cred.user);
    } catch (err) {
      setError(authError(err));
      shake();
      setBusy(false);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (!auth) { setError("Firebase Authentication is not configured."); return; }
    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        if (password !== confirmPassword) throw new Error("Passwords do not match.");
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
        await completeAuth(cred.user, name.trim());
        return;
      }
      if (mode === "login") {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await completeAuth(cred.user);
        return;
      }
      if (mode === "forgot") {
        const cleanEmail = email.trim();
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice(`Password reset link sent to ${cleanEmail}. Check your inbox (and spam folder).`);
      } else if (mode === "change") {
        if (newPassword.length < 8) throw new Error("New password must be at least 8 characters.");
        if (newPassword !== confirmPassword) throw new Error("New passwords do not match.");
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await updatePassword(cred.user, newPassword);
        await signOut(auth).catch(() => {});
        resetMessages("login");
        setNotice("Password changed successfully! Sign in with your new password.");
      } else if (mode === "edit-profile") {
        const fbUser = auth.currentUser;
        if (!fbUser) throw new Error("Please sign in again.");
        const cleanName = name.trim();
        if (!cleanName) throw new Error("Please enter your name.");
        await updateProfile(fbUser, { displayName: cleanName });
        const idToken = await fbUser.getIdToken(true);
        const { user: updated } = await sendJson("PUT", "/api/auth/profile", { idToken, name: cleanName });
        setUser(updated);
        toast("Profile updated!");
        resetMessages(initialMode);
      } else if (mode === "change-signed") {
        const fbUser = auth.currentUser;
        if (!fbUser?.email) throw new Error("Please sign out and sign in again.");
        if (!hasPasswordProvider) {
          await sendPasswordResetEmail(auth, fbUser.email);
          setNotice(`Password setup email sent to ${fbUser.email}. Check your inbox (and spam folder).`);
        } else {
          if (newPassword.length < 8) throw new Error("New password must be at least 8 characters.");
          if (newPassword !== confirmPassword) throw new Error("New passwords do not match.");
          await reauthenticateWithCredential(fbUser, EmailAuthProvider.credential(fbUser.email, password));
          await updatePassword(fbUser, newPassword);
          toast("Password updated!");
          resetMessages(initialMode);
        }
      }
    } catch (err) {
      setError(authError(err));
      shake();
    }
    setBusy(false);
  }

  async function openAdminPanel() {
    if (!auth?.currentUser) return;
    setBusy(true);
    setError("");
    try {
      const idToken = await auth.currentUser.getIdToken(true);
      await sendJson("POST", "/api/admin/login", { idToken });
      location.href = "/admin";
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      if (user?.role === "admin") await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
      if (auth) await signOut(auth);
      setUser(null);
      if (initialMode === "edit-profile") {
        location.replace("/sign-in");
        return;
      }
      resetMessages(initialMode);
      toast("Signed out");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <>
      <main className="login">
        {initialMode === "edit-profile" && !authReady ? (
          <form><img src="/images/logo.png" alt="" /><p className="hint" style={{ textAlign: "center" }}>Loading profile…</p></form>
        ) : user ? (
          mode === "edit-profile" ? (
            <form ref={form} onSubmit={onSubmit}>
              {user.photoURL && !avatarFailed
                ? <img src={user.photoURL} className="auth-avatar" alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
                : <div className="auth-avatar auth-avatar-fallback" aria-hidden="true">{userInitials(user)}</div>}
              <h1>Edit Profile</h1>
              <p className="hint" style={{ textAlign: "center" }}>{user.email}</p>
              <label>Full name
                <input type="text" autoComplete="name" required maxLength="120" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <button className="btn" disabled={busy}>Save Changes</button>
              {user.role === "admin" && (
                <button type="button" className="btn light" disabled={busy} onClick={openAdminPanel}>Open Admin Panel</button>
              )}
              <button type="button" className="btn light" disabled={busy} onClick={() => resetMessages("change-signed")}>Change Password</button>
              <a className="btn light" href="/">Back to Shop</a>
              <button type="button" className="btn danger" disabled={busy} onClick={handleSignOut}>Sign Out</button>
              {error && <p className="error" role="alert">{error}</p>}
            </form>
          ) : mode === "change-signed" ? (
            <form ref={form} onSubmit={onSubmit}>
              {user.photoURL && !avatarFailed
                ? <img src={user.photoURL} className="auth-avatar" alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
                : <div className="auth-avatar auth-avatar-fallback" aria-hidden="true">{userInitials(user)}</div>}
              <h1>Change Password</h1>
              {hasPasswordProvider ? (
                <>
                  <label>Current password
                    <input type="password" autoComplete="current-password" required maxLength="200" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </label>
                  <label>New password (8+ characters)
                    <input type="password" autoComplete="new-password" required minLength="8" maxLength="200" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  </label>
                  <label>Confirm new password
                    <input type="password" autoComplete="new-password" required minLength="8" maxLength="200" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                  </label>
                  <button className="btn" disabled={busy}>Update Password</button>
                </>
              ) : (
                <>
                  <p className="hint" style={{ textAlign: "center" }}>
                    You signed in with Google ({user.email}). Send a link to set or change a password for your account.
                  </p>
                  <button className="btn" disabled={busy}>Send Password Email</button>
                </>
              )}
              <button type="button" className="login-link" disabled={busy} onClick={() => resetMessages(initialMode)}>Back to Profile</button>
              {notice && <p className="success" role="status">{notice}</p>}
              {error && <p className="error" role="alert">{error}</p>}
            </form>
          ) : (
            <form ref={form} onSubmit={(e) => e.preventDefault()}>
              {user.photoURL && !avatarFailed
                ? <img src={user.photoURL} className="auth-avatar" alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
                : <div className="auth-avatar auth-avatar-fallback" aria-hidden="true">{userInitials(user)}</div>}
              <h1>{user.name || "Your Account"}</h1>
              <p className="hint" style={{ textAlign: "center" }}>{user.email}</p>
              <span className={`pill ${user.role === "admin" ? "warn" : ""}`} style={{ justifySelf: "center" }}>
                {user.role === "admin" ? "Administrator" : "Customer"}
              </span>
              {user.role === "admin" && (
                <button type="button" className="btn" disabled={busy} onClick={openAdminPanel}>Open Admin Panel</button>
              )}
              <a className="btn light" href="/profile">Edit Profile</a>
              {hasPasswordProvider && (
                <button type="button" className="btn light" disabled={busy} onClick={() => resetMessages("change-signed")}>Change Password</button>
              )}
              <a className="btn light" href="/">Back to Shop</a>
              <button type="button" className="login-link" disabled={busy} onClick={handleSignOut}>Sign Out</button>
              {error && <p className="error" role="alert">{error}</p>}
            </form>
          )
        ) : (
          <form ref={form} onSubmit={onSubmit}>
            <img src="/images/logo.png" alt="" />
            <h1>
              {mode === "signup" ? "Create Account" : mode === "forgot" ? "Forgot Password" : mode === "change" ? "Change Password" : "Sign In"}
            </h1>
            {(mode === "login" || mode === "signup") && (
              <>
                <button type="button" className="btn light google-btn" disabled={busy} onClick={handleGoogleSignIn}>
                  <GoogleIcon /> Continue with Google
                </button>
                <div className="auth-divider"><span>or</span></div>
              </>
            )}
            {mode === "forgot" && (
              <p className="hint">Enter your email address and we'll send you a link to reset your password.</p>
            )}
            {mode === "signup" && (
              <label>Full name
                <input type="text" autoComplete="name" required maxLength="120" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            <label>Email
              <input type="email" name="email" autoComplete="username" required maxLength="200" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {mode !== "forgot" && (
              <label>{mode === "change" ? "Current password" : `Password ${mode === "signup" ? "(8+ characters)" : ""}`}
                <input type="password" name="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required
                  minLength={mode === "signup" ? 8 : undefined} maxLength="200" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
            )}
            {mode === "change" && (
              <label>New password (8+ characters)
                <input type="password" autoComplete="new-password" required minLength="8" maxLength="200" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </label>
            )}
            {(mode === "signup" || mode === "change") && (
              <label>{mode === "change" ? "Confirm new password" : "Confirm password"}
                <input type="password" autoComplete="new-password" required minLength="8" maxLength="200" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </label>
            )}
            <button className="btn" disabled={busy}>
              {mode === "signup" ? "Create Account" : mode === "forgot" ? "Send Reset Email" : mode === "change" ? "Change Password" : "Sign In"}
            </button>
            {mode === "login" && (
              <>
                <div className="login-links">
                  <button type="button" className="login-link" disabled={busy} onClick={() => resetMessages("forgot")}>Forgot password?</button>
                  <button type="button" className="login-link" disabled={busy} onClick={() => resetMessages("change")}>Change password</button>
                </div>
                <p className="hint auth-switch">Don't have an account? <a href="/sign-up" className="login-link">Sign up</a></p>
              </>
            )}
            {mode === "signup" && (
              <p className="hint auth-switch">Already have an account? <a href="/sign-in" className="login-link">Sign in</a></p>
            )}
            {(mode === "forgot" || mode === "change") && (
              <button type="button" className="login-link" disabled={busy} onClick={() => resetMessages("login")}>Back to Sign In</button>
            )}
            <a href="/" className="hint auth-back">← Back to Shop</a>
            {notice && <p className="success" role="status">{notice}</p>}
            {error && <p className="error" role="alert">{error}</p>}
          </form>
        )}
      </main>
      <ThemePicker className="theme-btn" />
      <ToastHost />
    </>
  );
}
