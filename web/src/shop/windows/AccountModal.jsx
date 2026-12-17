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
import { COUNTRIES, PROVINCES } from "./checkout-parts.jsx";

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

function AccountIcons({ name }) {
  const props = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" };
  switch (name) {
    case "shield":
      return <svg {...props} width={14} height={14}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></svg>;
    case "dashboard":
      return <svg {...props}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>;
    case "edit":
      return <svg {...props}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" /></svg>;
    case "lock":
      return <svg {...props}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
    case "logout":
      return <svg {...props}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>;
    case "arrow":
      return <svg {...props} width={16} height={16}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>;
    case "chevron":
      return <svg {...props} width={16} height={16}><path d="m9 18 6-6-6-6" /></svg>;
    case "copy":
      return <svg {...props} width={13} height={13}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
    case "check":
      return <svg {...props} width={13} height={13}><polyline points="20 6 9 17 4 12" /></svg>;
    default:
      return null;
  }
}

export default function AccountModal({ open, onClose, onUserChange }) {
  const redirecting = useRef(false);
  const [user, setUser] = useState(null); // { uid, email, name, photoURL, role }
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [hasPasswordProvider, setHasPasswordProvider] = useState(false);
  const [mode, setMode] = useState("login"); // login | signup | forgot | change-pw-guest | edit-profile | change-pw
  const [name, setName] = useState("");
  const [shipping, setShipping] = useState({ phone: "", country: "CA", line1: "", line2: "", city: "", state: "", postal_code: "" });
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
    const s = user?.shipping || {};
    setShipping({
      phone: s.phone || "",
      country: s.country || "CA",
      line1: s.line1 || "",
      line2: s.line2 || "",
      city: s.city || "",
      state: s.state || "",
      postal_code: s.postal_code || "",
    });
    resetMessages("edit-profile");
  }

  async function removeSavedCard() {
    const fbUser = auth?.currentUser;
    if (!fbUser || !user) return;
    setBusy(true);
    setError("");
    try {
      const idToken = await fbUser.getIdToken();
      const { user: updated } = await sendJson("PUT", "/api/auth/profile", {
        idToken, name: user.name || fbUser.displayName || "Customer", removeCard: true,
      });
      setUser(updated);
      onUserChange?.(updated);
      toast("Saved card removed");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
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
        const idToken = await fbUser.getIdToken();
        const { user: updated } = await sendJson("PUT", "/api/auth/profile", { idToken, name: cleanName, shipping });
        setUser(updated);
        onUserChange?.(updated);
        toast("Profile updated!");
        resetMessages("login");
      } else if (mode === "change-pw") {
        const fbUser = auth.currentUser;
        if (!fbUser?.email) throw new Error("Please sign out and sign in again.");
        if (!hasPasswordProvider) {
          await sendPasswordResetEmail(auth, fbUser.email);
          setNotice(`Password setup email sent to ${fbUser.email}. Check your inbox (and spam folder).`);
        } else {
          if (password.length < 8) throw new Error("New password must be at least 8 characters.");
          if (password !== confirmPassword) throw new Error("New passwords do not match.");
          await reauthenticateWithCredential(fbUser, EmailAuthProvider.credential(fbUser.email, currentPassword));
          await updatePassword(fbUser, password);
          toast("Password updated!");
          resetMessages("login");
        }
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

  async function copyEmail() {
    if (!user?.email) return;
    try {
      await navigator.clipboard.writeText(user.email);
      setCopiedEmail(true);
      toast("Email copied");
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch { /* ignore clipboard failure */ }
  }

  return (
    <Dialog open={open} onClose={onClose} className="modal account-modal" id="accountModal" aria-labelledby="accountTitle">
      <div className="account-glow" aria-hidden="true" />
      <button className="icon-btn modal-close account-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>

      <div className="account-hero">
        {user ? (
          <div className="account-avatar-wrap">
            {user.photoURL && !avatarFailed
              ? <img className="account-avatar" src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
              : <div className="account-avatar account-avatar-fallback" aria-hidden="true">{userInitials(user)}</div>}
            <span className="account-status-dot" title="Signed in" aria-hidden="true" />
          </div>
        ) : (
          <img className="account-logo" src="/images/logo.png" alt="" />
        )}
      </div>

      {user ? (
        mode === "edit-profile" ? (
          <form className="account-form account-view account-edit-scroll" key="edit-profile" onSubmit={onSubmit}>
            <h2 id="accountTitle">Edit Profile</h2>
            <p className="account-hint">Saved details automatically fill in at checkout.</p>
            <label>Full name
              <input type="text" autoComplete="name" required maxLength="120"
                value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>Phone
              <input type="tel" autoComplete="tel" maxLength="40" placeholder="+1 (416) 555-0199"
                value={shipping.phone} onChange={(e) => setShipping({ ...shipping, phone: e.target.value })} />
            </label>
            <label>Country / Region
              <select value={shipping.country || "CA"}
                onChange={(e) => {
                  const next = e.target.value;
                  setShipping({ ...shipping, country: next, state: next === "CA" ? (PROVINCES.some(([c]) => c === shipping.state) ? shipping.state : "ON") : "" });
                }}>
                {COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </label>
            <label>Street address
              <input type="text" autoComplete="street-address" maxLength="200" placeholder="House number and street name"
                value={shipping.line1} onChange={(e) => setShipping({ ...shipping, line1: e.target.value })} />
            </label>
            <label>Apartment / Suite (optional)
              <input type="text" maxLength="200"
                value={shipping.line2} onChange={(e) => setShipping({ ...shipping, line2: e.target.value })} />
            </label>
            <div className="account-two">
              <label>City
                <input type="text" autoComplete="address-level2" maxLength="120"
                  value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} />
              </label>
              {(shipping.country || "CA") === "CA" ? (
                <label>Province
                  <select value={shipping.state || "ON"} onChange={(e) => setShipping({ ...shipping, state: e.target.value })}>
                    {PROVINCES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                  </select>
                </label>
              ) : (
                <label>State / Region
                  <input type="text" autoComplete="address-level1" maxLength="60" placeholder="State or region"
                    value={shipping.state} onChange={(e) => setShipping({ ...shipping, state: e.target.value })} />
                </label>
              )}
            </div>
            <label>{(shipping.country || "CA") === "CA" ? "Postal code" : "Postal / ZIP code"}
              <input type="text" autoComplete="postal-code" maxLength="30" placeholder={(shipping.country || "CA") === "CA" ? "M5X 1C7" : "Postal / ZIP code"}
                value={shipping.postal_code} onChange={(e) => setShipping({ ...shipping, postal_code: e.target.value })} />
            </label>
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="btn account-primary-cta" disabled={busy}>
              <span>{busy ? "Saving…" : "Save Changes"}</span>
              <AccountIcons name="arrow" />
            </button>
            <button type="button" className="account-back-btn" disabled={busy} onClick={() => resetMessages("login")}>← Back to Account</button>
          </form>
        ) : mode === "change-pw" ? (
          <form className="account-form account-view" key="change-pw" onSubmit={onSubmit}>
            <h2 id="accountTitle">{hasPasswordProvider ? "Change Password" : "Set / Change Password"}</h2>
            {hasPasswordProvider ? (
              <>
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
                <button className="btn account-primary-cta" disabled={busy}>
                  <span>{busy ? "Updating…" : "Update Password"}</span>
                  <AccountIcons name="arrow" />
                </button>
              </>
            ) : (
              <>
                <p className="account-hint">
                  You signed in with Google ({user.email}). Send a secure link to set or change a password for your account.
                </p>
                <button className="btn account-primary-cta" disabled={busy}>
                  <span>{busy ? "Sending…" : "Send Password Setup Email"}</span>
                  <AccountIcons name="arrow" />
                </button>
              </>
            )}
            {notice && <p className="account-success" role="status">{notice}</p>}
            {error && <p className="account-error" role="alert">{error}</p>}
            <button type="button" className="account-back-btn" disabled={busy} onClick={() => resetMessages("login")}>← Back to Account</button>
          </form>
        ) : (
          <div className="account-profile account-view" key="profile">
            <h2 id="accountTitle">{user.name || "Your Account"}</h2>
            <button type="button" className="account-email-chip" onClick={copyEmail} title="Click to copy email">
              <span>{user.email}</span>
              <AccountIcons name={copiedEmail ? "check" : "copy"} />
            </button>
            <span className={`account-role ${user.role}`}>
              {user.role === "admin" && <AccountIcons name="shield" />}
              {user.role === "admin" ? "Administrator" : "Customer"}
            </span>
            {error && <p className="account-error" role="alert">{error}</p>}
            <div className="account-actions">
              {user.role === "admin" && (
                <button type="button" className="account-primary-cta" disabled={busy} onClick={openAdminPanel}>
                  <span className="cta-left">
                    <AccountIcons name="dashboard" />
                    <span>{busy ? "Opening…" : "Open Admin Panel"}</span>
                  </span>
                  <span className="cta-arrow"><AccountIcons name="arrow" /></span>
                </button>
              )}
              <div className="account-menu">
                <button type="button" className="account-tile" disabled={busy} onClick={openEditProfile}>
                  <span className="account-tile-icon"><AccountIcons name="edit" /></span>
                  <span className="account-tile-text">
                    <strong>Edit Profile &amp; Address</strong>
                    <small>{user.shipping?.line1 ? `${user.shipping.line1}${user.shipping.city ? `, ${user.shipping.city}` : ""}` : "Save your checkout & delivery details"}</small>
                  </span>
                  <span className="account-tile-chev"><AccountIcons name="chevron" /></span>
                </button>
                <button type="button" className="account-tile" disabled={busy} onClick={() => resetMessages("change-pw")}>
                  <span className="account-tile-icon"><AccountIcons name="lock" /></span>
                  <span className="account-tile-text">
                    <strong>{hasPasswordProvider ? "Change Password" : "Set / Change Password"}</strong>
                    <small>{hasPasswordProvider ? "Update your account password" : "Add or reset a login password"}</small>
                  </span>
                  <span className="account-tile-chev"><AccountIcons name="chevron" /></span>
                </button>
                {user.savedCard && (
                  <div className="account-saved-card">
                    <span>
                      <strong>{user.savedCard.brand} •••• {user.savedCard.last4}</strong>
                      <small>{user.savedCard.expiry ? `Exp ${user.savedCard.expiry}` : "Saved payment card"}</small>
                    </span>
                    <button type="button" className="account-remove-card" disabled={busy} onClick={removeSavedCard}>Remove</button>
                  </div>
                )}
              </div>
              <button type="button" className="account-signout" disabled={busy} onClick={handleSignOut}>
                <AccountIcons name="logout" />
                <span>Sign Out</span>
              </button>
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
