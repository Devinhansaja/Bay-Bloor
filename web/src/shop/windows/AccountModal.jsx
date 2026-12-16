import { useEffect, useRef, useState } from "react";
import {
  EmailAuthProvider, GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged,
  reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword,
  signInWithPopup, signOut, updatePassword, updateProfile,
} from "firebase/auth";
import Dialog from "../../shared/Dialog.jsx";
import { auth } from "../../shared/firebase.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";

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
    case "auth/weak-password": return "Password must be at least 6 characters.";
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

export default function AccountModal({ open, onClose, onUserChange }) {
  const redirecting = useRef(false);
  const [user, setUser] = useState(null); // { uid, email, name, photoURL, role }
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [hasPasswordProvider, setHasPasswordProvider] = useState(false);
  const [mode, setMode] = useState("login"); // login | signup | forgot | change-pw-guest | edit-profile | change-pw
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!auth) return undefined;
    return onAuthStateChanged(auth, async (fbUser) => {
      if (redirecting.current) return;
      if (!fbUser) {
        setUser(null);
        setHasPasswordProvider(false);
        onUserChange?.(null);
        return;
      }
      setHasPasswordProvider(fbUser.providerData.some((p) => p.providerId === "password"));
      async function syncWithServer(forceRefresh) {
        const idToken = await fbUser.getIdToken(forceRefresh);
        const { user: synced } = await sendJson("POST", "/api/auth/sync", { idToken, name: fbUser.displayName || "" });
        return synced;
      }
      try {
        let synced;
        try {
          synced = await syncWithServer(false);
        } catch {
          synced = await syncWithServer(true);
        }
        setUser(synced);
        onUserChange?.(synced);
      } catch (err) {
        console.warn("Account sync failed:", err?.message || err);
        const fallback = {
          uid: fbUser.uid, email: fbUser.email || "", name: fbUser.displayName || "",
          photoURL: fbUser.photoURL || "", role: "customer",
        };
        setUser(fallback);
        onUserChange?.(fallback);
      }
    });
  }, [onUserChange]);

  function resetMessages(nextMode) {
    if (nextMode) setMode(nextMode);
    setError("");
    setNotice("");
    setPassword("");
    setConfirmPassword("");
    setCurrentPassword("");
  }

  function openEditProfile() {
    setName(user?.name || "");
    resetMessages("edit-profile");
  }

  async function completeLogin(fbUser, displayName = "") {
    redirecting.current = true;
    try {
      const idToken = await fbUser.getIdToken();
      const { user: synced } = await sendJson("POST", "/api/auth/sync", { idToken, name: displayName || fbUser.displayName || "" });
      if (synced.role === "admin") {
        location.replace("/admin");
        return;
      }
      redirecting.current = false;
      setUser(synced);
      onUserChange?.(synced);
      toast(`Welcome${synced.name ? `, ${synced.name}` : ""}!`);
      resetMessages("login");
      onClose?.();
      if (location.pathname !== "/") location.replace("/");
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
    redirecting.current = true;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await completeLogin(cred.user);
    } catch (err) {
      redirecting.current = false;
      setError(authError(err));
    }
    setBusy(false);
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
        redirecting.current = true;
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
        await completeLogin(cred.user, name.trim());
      } else if (mode === "login") {
        redirecting.current = true;
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await completeLogin(cred.user);
      } else if (mode === "forgot") {
        const cleanEmail = email.trim();
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice(`Password reset link sent to ${cleanEmail}. Check your inbox (and spam folder).`);
      } else if (mode === "change-pw-guest") {
        if (password.length < 8) throw new Error("New password must be at least 8 characters.");
        if (password !== confirmPassword) throw new Error("New passwords do not match.");
        const cred = await signInWithEmailAndPassword(auth, email.trim(), currentPassword);
        await updatePassword(cred.user, password);
        await signOut(auth).catch(() => {});
        resetMessages("login");
        setNotice("Password changed successfully! Please sign in with your new password.");
      } else if (mode === "edit-profile") {
        const fbUser = auth.currentUser;
        if (!fbUser) throw new Error("Please sign in again.");
        const cleanName = name.trim();
        if (!cleanName) throw new Error("Please enter your name.");
        await updateProfile(fbUser, { displayName: cleanName });
        const idToken = await fbUser.getIdToken(true);
        const { user: updated } = await sendJson("PUT", "/api/auth/profile", { idToken, name: cleanName });
        setUser(updated);
        onUserChange?.(updated);
        toast("Profile updated!");
        resetMessages("login");
      } else if (mode === "change-pw") {
        if (password.length < 8) throw new Error("New password must be at least 8 characters.");
        if (password !== confirmPassword) throw new Error("New passwords do not match.");
        const fbUser = auth.currentUser;
        if (!fbUser?.email) throw new Error("Please sign out and sign in again.");
        await reauthenticateWithCredential(fbUser, EmailAuthProvider.credential(fbUser.email, currentPassword));
        await updatePassword(fbUser, password);
        toast("Password updated!");
        resetMessages("login");
      }
    } catch (err) {
      redirecting.current = false;
      setError(authError(err));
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
      onUserChange?.(null);
      resetMessages("login");
      toast("Signed out");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <Dialog open={open} onClose={onClose} className="modal account-modal" id="accountModal" aria-labelledby="accountTitle">
      <button className="icon-btn modal-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      {user?.photoURL && !avatarFailed
        ? <img className="account-avatar" src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
        : user
          ? <div className="account-avatar account-avatar-fallback" aria-hidden="true">{userInitials(user)}</div>
          : <img className="account-logo" src="/images/logo.png" alt="" />}

      {user ? (
        mode === "edit-profile" ? (
          <form className="account-form" onSubmit={onSubmit}>
            <h2 id="accountTitle">Edit Profile</h2>
            <label>Full name
              <input type="text" autoComplete="name" required maxLength="120"
                value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="btn" disabled={busy}>Save Changes</button>
            <button type="button" className="account-link" disabled={busy} onClick={() => resetMessages("login")}>Back to Account</button>
          </form>
        ) : mode === "change-pw" ? (
          <form className="account-form" onSubmit={onSubmit}>
            <h2 id="accountTitle">Change Password</h2>
            <label>Current password
              <input type="password" autoComplete="current-password" required maxLength="200"
                value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </label>
            <label>New password (8+ characters)
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label>Confirm new password
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </label>
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="btn" disabled={busy}>Update Password</button>
            <button type="button" className="account-link" disabled={busy} onClick={() => resetMessages("login")}>Back to Account</button>
          </form>
        ) : (
          <div className="account-profile">
            <h2 id="accountTitle">{user.name || "Your Account"}</h2>
            <p className="account-email">{user.email}</p>
            <span className={`account-role ${user.role}`}>{user.role === "admin" ? "Administrator" : "Customer"}</span>
            {error && <p className="account-error" role="alert">{error}</p>}
            <div className="account-actions">
              {user.role === "admin" && (
                <button className="btn" disabled={busy} onClick={openAdminPanel}>Open Admin Panel</button>
              )}
              <a className="btn btn-outline" href="/profile">Edit Profile</a>
              {hasPasswordProvider && (
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => resetMessages("change-pw")}>Change Password</button>
              )}
              <button type="button" className="account-link" disabled={busy} onClick={handleSignOut}>Sign Out</button>
            </div>
          </div>
        )
      ) : (
        <form className="account-form" onSubmit={onSubmit}>
          <h2 id="accountTitle">
            {mode === "signup" ? "Create Account" : mode === "forgot" ? "Forgot Password" : mode === "change-pw-guest" ? "Change Password" : "Sign In"}
          </h2>
          {(mode === "login" || mode === "signup") && (
            <>
              <div className="account-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : undefined}
                  onClick={() => resetMessages("login")}>Sign In</button>
                <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : undefined}
                  onClick={() => resetMessages("signup")}>Sign Up</button>
              </div>
              <button type="button" className="btn btn-outline google-btn" disabled={busy} onClick={handleGoogleSignIn}>
                <GoogleIcon /> Continue with Google
              </button>
              <div className="account-divider"><span>or</span></div>
            </>
          )}
          {mode === "forgot" && (
            <p className="account-hint">Enter your email address and we'll send you a link to reset your password.</p>
          )}
          {mode === "signup" && (
            <label>Full name
              <input type="text" autoComplete="name" required maxLength="120"
                value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label>Email
            <input type="email" autoComplete="username" required maxLength="200"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode === "change-pw-guest" && (
            <label>Current password
              <input type="password" autoComplete="current-password" required maxLength="200"
                value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </label>
          )}
          {mode !== "forgot" && (
            <label>{mode === "change-pw-guest" ? "New password (8+ characters)" : `Password ${mode === "signup" ? "(8+ characters)" : ""}`}
              <input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required
                minLength={mode === "login" ? undefined : 8} maxLength="200"
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          {(mode === "signup" || mode === "change-pw-guest") && (
            <label>{mode === "change-pw-guest" ? "Confirm new password" : "Confirm password"}
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </label>
          )}
          {notice && <p className="account-success" role="status">{notice}</p>}
          {error && <p className="account-error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>
            {mode === "signup" ? "Create Account" : mode === "forgot" ? "Send Reset Email" : mode === "change-pw-guest" ? "Change Password" : "Sign In"}
          </button>
          {mode === "login" && (
            <div className="account-links">
              <button type="button" className="account-link" disabled={busy} onClick={() => resetMessages("forgot")}>Forgot password?</button>
              <button type="button" className="account-link" disabled={busy} onClick={() => resetMessages("change-pw-guest")}>Change password</button>
            </div>
          )}
          {(mode === "forgot" || mode === "change-pw-guest") && (
            <button type="button" className="account-link" disabled={busy} onClick={() => resetMessages("login")}>Back to Sign In</button>
          )}
        </form>
      )}
    </Dialog>
  );
}
