import { Fragment, useRef } from "react";
import { useAutoplay } from "../../shared/hooks.js";
import { christmas } from "../christmas/season.js";
import { Lines, Reveal } from "../PageEffects.jsx";
import { categoryPhoto, photoUrl } from "../catalogue.js";
import { FilterLink, useShop } from "../ShopContext.jsx";

const TICKER = [...(christmas ? [christmas.greeting] : []), "Style for Every Occasion", "Bay & Bloor Designers", "Batik Wear", "Professional Wear", "Yoga Wear", "Casual Wear", "Toronto"];

/** A round picture for each main category, followed by its sub categories. */
export function Circles() {
  const { products, cats } = useShop();
  return (
    <div className="wrap">
      <ul className="circles">
        {cats.categories.map((c, i) => (
          <li key={c.id} className={c.parent ? "sub" : "main"} style={{ "--i": i }}>
            <FilterLink filter={c.id}>
              <img src={photoUrl(categoryPhoto(c, products, cats))} alt="" />
              <span>{c.name}{c.parent && <small>{cats.catById.get(c.parent)?.name}</small>}</span>
            </FilterLink>
          </li>
        ))}
        <li style={{ "--i": cats.categories.length }}><FilterLink filter="all"><span className="sale-dot">ALL</span>Shop All</FilterLink></li>
      </ul>
    </div>
  );
}

export function Ticker() {
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {/* Shown twice, so it loops without a gap */}
        {[0, 1].map((copy) => <Fragment key={copy}>{TICKER.map((text) => <span key={text}>{text}</span>)}</Fragment>)}
      </div>
    </div>
  );
}

/** Every category as a tall arch card, in a row that scrolls sideways. */
export function Categories() {
  const { products, cats } = useShop();
  const row = useRef(null);
  const list = cats.categories.filter((c) => c.parent || !cats.subsOf(c.id).length);
  const section = useRef(null);
  const step = (by) => {
    const el = row.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    if (by > 0 && atEnd) el.scrollTo({ left: 0, behavior: "smooth" });
    else if (by < 0 && el.scrollLeft <= 4) el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    else el.scrollBy({ left: by * (el.firstElementChild?.getBoundingClientRect().width + 22 || 260), behavior: "smooth" });
  };
  // Like the first website: one card along every 5 seconds.
  useAutoplay(section, 5000, () => step(1), { threshold: 0.25 });
  return (
    <Reveal ref={section} className="wrap section" id="categories">
      <div className="section-head">
        <div><p className="eyebrow">Shop by Category</p><h2><Lines of={["Explore Featured", "Categories"]} /></h2></div>
        <div className="gallery-head-side">
          <button className="gallery-arrow" aria-label="Previous categories" onClick={() => step(-1)}>‹</button>
          <button className="gallery-arrow" aria-label="Next categories" onClick={() => step(1)}>›</button>
        </div>
      </div>
      <div ref={row} className="arches">
        {list.map((c, i) => (
          <FilterLink key={c.id} filter={c.id} className="arch" style={{ "--i": Math.min(i, 12) }}>
            <img src={photoUrl(categoryPhoto(c, products, cats))} alt="" loading="lazy" />
            <span className="arch-name">{c.name}{c.parent && <small>{cats.catById.get(c.parent)?.name}</small>}</span>
            <span className="arch-more">View More</span>
          </FilterLink>
        ))}
      </div>
    </Reveal>
  );
}

/** A big photo for each main category (Men, Women) with a Shop Now button. */
export function Promos() {
  const { products, cats } = useShop();
  if (!cats.mains.length) return null;
  return (
    <Reveal className="wrap promos">
      {cats.mains.map((main) => (
        <FilterLink key={main.id} filter={main.id} className="main-tile">
          <img src={photoUrl(categoryPhoto(main, products, cats))} alt="" loading="lazy" />
          <span className="main-tile-copy">
            <strong>{main.name}</strong>
            <span className="btn">Shop Now</span>
          </span>
        </FilterLink>
      ))}
    </Reveal>
  );
}
