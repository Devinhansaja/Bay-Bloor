import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { clamp, cx, pad } from "../../shared/format.js";
import { useLayoutChange, useReducedMotion, useScrollFrame } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { EMAIL, TITLES, coloursOf, findProducts, hasPrice, photoOf, photoUrl, priceText } from "../catalogue.js";
import { tilt } from "../effects.js";
import { FilterLink, useShop } from "../ShopContext.jsx";

function QuickButton({ product: p, image }) {
  const { addToCart, askPrice, openProduct } = useShop();
  if (p.inStock === false) return <span className="tag">Sold Out</span>;
  if (!hasPrice(p)) return <button className="quick-add" onClick={() => askPrice(p)}>Ask for Price</button>;
  if (p.sizes.length > 1 || coloursOf(p).length > 1) {
    return <button className="quick-add" onClick={() => openProduct(p.id)}>{coloursOf(p).length > 1 ? "Choose Options" : "Choose Size"}</button>;
  }
  return <button className="quick-add" onClick={() => addToCart(p, { image: image.current })}>Add to Bag</button>;
}

function ProductCard({ product: p, index }) {
  const { openProduct, wishlist, toggleWish } = useShop();
  const image = useRef(null);
  const saved = wishlist.includes(p.id);
  return (
    <article className="product" style={{ animationDelay: `${index * 50}ms` }}>
      <div className="product-media" {...tilt}>
        <button className="open" aria-label={`View ${p.name}`} onClick={() => openProduct(p.id)}>
          <img ref={image} src={photoUrl(photoOf(p))} alt={p.name} />
        </button>
        <button className={cx("wish", saved && "on")} aria-pressed={saved} aria-label={`Save ${p.name}`} onClick={() => toggleWish(p.id)}>
          <Icon name="heart" />
        </button>
        <QuickButton product={p} image={image} />
      </div>
      <h3>{p.name}</h3>
      <p className="price">{priceText(p)}</p>
      {p.rating > 0 && (
        <p className="stars" aria-label={`${p.rating} out of 5, ${p.reviews} ratings`}>
          {"★".repeat(p.rating)}{"☆".repeat(5 - p.rating)}<small>({p.reviews})</small>
        </p>
      )}
    </article>
  );
}

function EmptyMessage() {
  const { loadFailed, filter, query } = useShop();
  if (loadFailed) return "The products couldn't be loaded. Please refresh the page, or contact us.";
  if (query.trim()) return "No products found. Try another search.";
  if (filter === "wishlist") return "Your wishlist is empty. Tap a heart to save a piece.";
  if (filter !== "ballroom") return "There are no products here yet.";
  return (
    <>
      <img src="/images/site/cat-47.jpg" alt="Blush ballroom dress" />
      <span>
        There are no ballroom costumes to order online yet.<br />
        <a className="btn" href={`mailto:${EMAIL}?subject=Ballroom%20costume%20enquiry`}>Ask About Costumes</a>
      </span>
    </>
  );
}

/** The product list. On large screens it moves sideways while the page scrolls down. */
export default function ProductRail() {
  const { products, filter, query, wishlist } = useShop();
  const list = useMemo(() => findProducts(products, { filter, query, wishlist }), [products, filter, query, wishlist]);
  const term = query.trim();
  const [eyebrow, title] = term ? ["Search", `Results for “${term}”`] : TITLES[filter];

  const rail = useRef(null), pin = useRef(null), view = useRef(null), track = useRef(null);
  const travel = useRef(0); // how far the list moves sideways, in pixels
  const [position, setPosition] = useState(1);
  const reduced = useReducedMotion();
  const now = Math.min(position, list.length);

  function update() {
    let progress = 0;
    if (travel.current) {
      progress = clamp(-rail.current.getBoundingClientRect().top / travel.current);
      track.current.style.transform = `translate3d(${-progress * travel.current}px, 0, 0)`;
    } else if (view.current.scrollWidth > view.current.clientWidth) {
      progress = clamp(view.current.scrollLeft / (view.current.scrollWidth - view.current.clientWidth));
    }
    setPosition(Math.round(progress * Math.max(0, list.length - 1)) + 1);
  }

  function measure() {
    const section = rail.current;
    section.classList.remove("pinned");
    section.style.height = "";
    track.current.style.transform = "";
    view.current.scrollLeft = 0;
    travel.current = 0;
    if (innerWidth > 900 && innerHeight >= 600 && !reduced) {
      section.classList.add("pinned");
      const distance = track.current.offsetWidth - view.current.clientWidth;
      if (distance > 4) {
        travel.current = distance;
        section.style.height = `${pin.current.offsetHeight + distance}px`;
      } else section.classList.remove("pinned");
    }
    update();
  }

  const remeasure = useEffectEvent(measure);
  useLayoutEffect(() => { remeasure(); }, [list, reduced]);
  useLayoutChange(measure);
  useScrollFrame(update);

  // Keyboard users: scroll the page so the focused card comes into view.
  const onFocus = (e) => {
    if (!travel.current || !e.target.matches(":focus-visible")) return;
    const card = e.target.closest(".product");
    const progress = clamp((card.offsetLeft - track.current.firstElementChild.offsetLeft) / travel.current);
    scrollTo({ top: rail.current.getBoundingClientRect().top + scrollY + progress * travel.current, behavior: "instant" });
  };

  return (
    <section ref={rail} className="rail section" id="bestsellers">
      <div ref={pin} className="rail-pin">
        <div className="wrap section-head">
          <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
          <div className="rail-side">
            <p className="rail-count" aria-hidden="true"><b>{pad(now)}</b> / <span>{pad(list.length)}</span></p>
            <i className="rail-bar"><i style={{ scale: `${list.length ? now / list.length : 0} 1` }} /></i>
            <FilterLink filter="all" className="link">View All Products <Icon name="arrow" /></FilterLink>
          </div>
        </div>
        <div ref={view} className="rail-view" onScroll={update}>
          <div ref={track} className="products" id="products" onFocus={onFocus}>
            {/* The collection is part of the key, so cards animate in again when it changes */}
            {list.map((p, i) => <ProductCard key={`${filter}-${p.id}`} product={p} index={i} />)}
          </div>
        </div>
        {list.length === 0 && <p className="empty wrap"><EmptyMessage /></p>}
      </div>
    </section>
  );
}
