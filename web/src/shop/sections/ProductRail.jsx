import { useMemo, useRef } from "react";
import { cx } from "../../shared/format.js";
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

/** The product list for the chosen collection or search. */
export default function ProductRail() {
  const { products, filter, query, wishlist } = useShop();
  const list = useMemo(() => findProducts(products, { filter, query, wishlist }), [products, filter, query, wishlist]);
  const term = query.trim();
  const [eyebrow, title] = term ? ["Search", `Results for “${term}”`] : TITLES[filter];

  return (
    <section className="rail section" id="bestsellers">
      <div className="wrap section-head">
        <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
        <div className="rail-side">
          <p className="rail-count">{list.length} {list.length === 1 ? "piece" : "pieces"}</p>
          <FilterLink filter="all" className="link">View All Products <Icon name="arrow" /></FilterLink>
        </div>
      </div>
      <div className="wrap products" id="products">
        {/* The collection is part of the key, so cards animate in again when it changes */}
        {list.map((p, i) => <ProductCard key={`${filter}-${p.id}`} product={p} index={i} />)}
      </div>
      {list.length === 0 && <p className="empty wrap"><EmptyMessage /></p>}
    </section>
  );
}
