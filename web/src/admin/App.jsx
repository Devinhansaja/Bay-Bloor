import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { auth } from "../shared/firebase.js";
import { cx } from "../shared/format.js";
import ThemePicker from "../shared/theme.jsx";
import { ToastHost, toast } from "../shared/toast.jsx";
import { api, onSignedOut } from "./api.js";
import Categories from "./Categories.jsx";
import Gallery from "./Gallery.jsx";
import Login from "./Login.jsx";
import Orders from "./Orders.jsx";
import Products from "./Products.jsx";
import Promos from "./Promos.jsx";
import Settings from "./Settings.jsx";

const TABS = [["Orders", Orders], ["Products", Products], ["Categories", Categories], ["Offers & Events", Promos], ["Gallery", Gallery], ["Settings", Settings]];

function Dashboard({ data, refresh, onSignOut }) {
  const [tab, setTab] = useState(0);
  const [entering, setEntering] = useState(true);

  // Cards come in one after another when a tab opens, but not while searching.
  useEffect(() => {
    setEntering(true);
    const timer = setTimeout(() => setEntering(false), 1500);
    return () => clearTimeout(timer);
  }, [tab]);

  return (
    <div className="app">
      <aside>
        <div className="brand"><img src="/images/logo.png" alt="" /><span>Bay &amp; Bloor<small>Admin</small></span></div>
        {/* --tab slides the gold highlight */}
        <nav style={{ "--tab": tab, "--tabs": TABS.length }}>
          {TABS.map(([label], i) => (
            <button key={label} className={i === tab ? "active" : undefined} aria-current={i === tab ? "page" : undefined}
              onClick={() => setTab(i)}>{label}</button>
          ))}
        </nav>
        <div className="aside-foot">
          <a href="/" target="_blank" rel="noopener">View shop</a>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </aside>
      <main>
        {/* All tabs stay loaded, so searches and unsaved settings are kept */}
        {TABS.map(([label, Panel], i) => (
          <section key={label} hidden={i !== tab} className={cx(i === tab && entering && "enter")}>
            <Panel data={data} refresh={refresh} />
          </section>
        ))}
      </main>
    </div>
  );
}

export default function App() {
  const [status, setStatus] = useState("loading"); // loading, login or ready
  const [data, setData] = useState(null);
  const [startError, setStartError] = useState("");

  const showLogin = useCallback(() => { setData(null); setStatus("login"); }, []);
  const refresh = useCallback(async () => {
    setData(await api("GET", "/data"));
    setStatus("ready");
  }, []);

  useEffect(() => onSignedOut(showLogin), [showLogin]);
  useEffect(() => {
    let active = true;
    refresh().catch((err) => {
      if (!active) return;
      if (err.message !== "Please sign in.") {
        showLogin();
        setStartError(err.message);
        return;
      }
      if (!auth) { showLogin(); return; }
      const unsub = onAuthStateChanged(auth, async (fbUser) => {
        unsub();
        if (!active) return;
        if (!fbUser) { showLogin(); return; }
        try {
          const idToken = await fbUser.getIdToken();
          await api("POST", "/login", { idToken });
          if (active) await refresh();
        } catch {
          if (active) showLogin();
        }
      });
    });
    return () => { active = false; };
  }, [refresh, showLogin]);

  async function signOut() {
    try {
      await Promise.all([
        auth ? firebaseSignOut(auth).catch(() => {}) : Promise.resolve(),
        api("POST", "/logout").catch(() => {}),
      ]);
      location.replace("/sign-in");
    } catch (err) { toast(err.message); }
  }

  return (
    <>
      {status === "loading" && (
        <main className="login"><form><img src="/images/logo.png" alt="" /><p className="hint" style={{ textAlign: "center" }}>Loading dashboard…</p></form></main>
      )}
      {status === "login" && <Login startError={startError} onSignedIn={refresh} />}
      {status === "ready" && data && <Dashboard data={data} refresh={refresh} onSignOut={signOut} />}
      <ThemePicker className="theme-btn" />
      <ToastHost />
    </>
  );
}
