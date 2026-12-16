import { useState } from "react";
import { cx } from "../../shared/format.js";
import { useScrollFrame } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import ThemePicker from "../../shared/theme.jsx";
import { closeGallery, openGallery } from "../gallery.js";
import { FilterLink, useShop } from "../ShopContext.jsx";


export function Logo() {
  return (
    <a href="#home" className="logo" onClick={closeGallery}>
      <img src="/images/logo.png" alt="" /><span><b>Bay &amp; Bloor</b><small>Designers</small></span>
    </a>
  );
}

const Badge = ({ id, count }) => <b className="badge" id={id} hidden={!count}>{count}</b>;

export default function Header({ onOpenCart, onOpenAccount, accountUser }) {
  const { query, setQuery, setFilter, wishlist, cartCount, cats } = useShop();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("home");
  const item = (key) => ({ className: active === key ? "active" : undefined, onClick: () => { setActive(key); setMenuOpen(false); closeGallery(); } });
  useScrollFrame(() => setScrolled(scrollY > 10));

  const goToProducts = () => document.querySelector("#bestsellers").scrollIntoView();

  return (
    <header className={cx("header", scrolled && "scrolled", menuOpen && "open")} id="header">
      <button className="icon-btn menu-toggle" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="nav"
        onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /></button>
      <Logo />
      <nav className="nav" id="nav" aria-label="Main">
        <a href="#home" {...item("home")}>Home</a>
        {cats.mains.map((main) => {
          const subs = cats.subsOf(main.id);
          return (
            <div key={main.id} className={cx("nav-group", subs.length && "has-subs")}>
              <FilterLink filter={main.id} {...item(main.id)}>{main.name}</FilterLink>
              {subs.length > 0 && (
                <div className="nav-sub">
                  {subs.map((sub) => <FilterLink key={sub.id} filter={sub.id} {...item(sub.id)}>{sub.name}</FilterLink>)}
                </div>
              )}
            </div>
          );
        })}
        <a href="#gallery" className={active === "gallery" ? "active" : undefined}
          onClick={(e) => { e.preventDefault(); setActive("gallery"); setMenuOpen(false); openGallery(); }}>Gallery</a>
        <a href="#contact" {...item("contact")}>Contact</a>
      </nav>
      <div className="header-actions">
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setMenuOpen(false); closeGallery(); goToProducts(); }}>
          <Icon name="search" />
          <input type="search" placeholder="Search for products..." aria-label="Search for products"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </form>
        <ThemePicker className="icon-btn" />
        <button className="icon-btn" aria-label="Show wishlist" onClick={() => { closeGallery(); setFilter("wishlist"); goToProducts(); }}>
          <Icon name="heart" /><Badge id="wishCount" count={wishlist.length} />
        </button>
        <button className="icon-btn" id="cartBtn" aria-label="Open shopping bag" onClick={onOpenCart}>
          <Icon name="bag" /><Badge id="cartCount" count={cartCount} />
        </button>
        {accountUser ? (
          <button className="icon-btn admin-login-btn signed-in"
            aria-label={`Account (${accountUser.email})`}
            title={`${accountUser.name || accountUser.email} (${accountUser.role})`}
            onClick={onOpenAccount}>
            <Icon name="user" />
          </button>
        ) : (
          <a className="icon-btn admin-login-btn" href="/sign-in" aria-label="Sign in" title="Sign in / Sign up">
            <Icon name="user" />
          </a>
        )}
      </div>
    </header>
  );
}
