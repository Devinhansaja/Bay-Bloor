import { useState } from "react";
import { cx } from "../../shared/format.js";
import { useScrollFrame } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import ThemePicker from "../../shared/theme.jsx";
import { PHONE_LINK } from "../catalogue.js";
import { FilterLink, useShop } from "../ShopContext.jsx";

const NAV = [
  { label: "Home", href: "#home" },
  { label: "Women", filter: "women" },
  { label: "Men", filter: "men" },
  { label: "Yoga Wear", filter: "yoga" },
  { label: "Batik", filter: "batik" },
  { label: "Contact", href: "#contact" },
];

export function Logo() {
  return (
    <a href="#home" className="logo">
      <img src="/images/logo.png" alt="" /><span><b>Bay &amp; Bloor</b><small>Designers</small></span>
    </a>
  );
}

const Badge = ({ id, count }) => <b className="badge" id={id} hidden={!count}>{count}</b>;

export default function Header({ onOpenCart }) {
  const { query, setQuery, setFilter, wishlist, cartCount } = useShop();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("Home");
  useScrollFrame(() => setScrolled(scrollY > 10));

  const goToProducts = () => document.querySelector("#bestsellers").scrollIntoView();

  return (
    <header className={cx("header", scrolled && "scrolled", menuOpen && "open")} id="header">
      <button className="icon-btn menu-toggle" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="nav"
        onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /></button>
      <Logo />
      <nav className="nav" id="nav" aria-label="Main">
        {NAV.map(({ label, href, filter }) => {
          const props = { className: active === label ? "active" : undefined, onClick: () => { setActive(label); setMenuOpen(false); } };
          return filter
            ? <FilterLink key={label} filter={filter} {...props}>{label}</FilterLink>
            : <a key={label} href={href} {...props}>{label}</a>;
        })}
      </nav>
      <div className="header-actions">
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setMenuOpen(false); goToProducts(); }}>
          <Icon name="search" />
          <input type="search" placeholder="Search for products..." aria-label="Search for products"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </form>
        <ThemePicker className="icon-btn" />
        <a className="icon-btn call" href={PHONE_LINK} aria-label="Call us"><Icon name="phone" /></a>
        <button className="icon-btn" aria-label="Show wishlist" onClick={() => { setFilter("wishlist"); goToProducts(); }}>
          <Icon name="heart" /><Badge id="wishCount" count={wishlist.length} />
        </button>
        <button className="icon-btn" id="cartBtn" aria-label="Open shopping bag" onClick={onOpenCart}>
          <Icon name="bag" /><Badge id="cartCount" count={cartCount} />
        </button>
      </div>
    </header>
  );
}
