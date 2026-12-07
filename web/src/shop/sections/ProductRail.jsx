import { useMemo, useRef } from "react";
import { cx } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { EMAIL, coloursOf, findProducts, titleFor, hasPrice, photoOf, photoUrl } from "../catalogue.js";
import { useOfferFor } from "../promos.js";
import { FilterLink, useShop } from "../ShopContext.jsx";
import Price from "../Price.jsx";

function QuickButton({ product: p, image }) {
  const { addToCart, askPrice, openProduct } = useShop();
  if (p.inStock === false) return <button className="card-add" disabled>Sold Out</button>;
  if (!hasPrice(p)) return <button className="card-add" onClick={() => askPrice(p)}>Ask for Price</button>;
  if (p.sizes.length > 1 || coloursOf(p).length > 1) {
    return <button className="card-add" onClick={() => openProduct(p.id)}>{coloursOf(p).length > 1 ? "Choose Options" : "Choose Size"} <Icon name="arrow" /></button>;
  }
  return <button className="card-add" onClick={() => addToCart(p, { image: image.current })}>Add to Bag <Icon name="arrow" /></button>;
}

/** The most exact category a product is in, such as Yoga Wear rather than Women. */
function categoryOf(p, cats) {
  const found = p.tags.map((t) => cats.catById.get(t)).filter(Boolean);
  return (found.find((c) => c.parent) || found[0])?.name;
}

function ProductCard({ product: p, index, offer }) {
  const { openProduct, wishlist, toggleWish, cats } = useShop();
  const image = useRef(null);
  const saved = wishlist.includes(p.id);
  const category = categoryOf(p, cats);
  return (
    <article className="product" style={{ animationDelay: `${index * 50}ms` }}>
      <div className="product-media">
        <button className="open" aria-label={`View ${p.name}`} onClick={() => openProduct(p.id)}>
          <img ref={image} src={photoUrl(photoOf(p))} alt={p.name} />
        </button>
        <button className={cx("wish", saved && "on")} aria-pressed={saved} aria-label={`Save ${p.name}`} onClick={() => toggleWish(p.id)}>
          <Icon name="heart" />
        </button>
        {category && <span className="cat-pill">{category}</span>}
        {p.inStock === false && <span className="tag">Sold Out</span>}
        {offer && <span className={cx("offer-tag", category && "low")} title={offer.title}>{offer.kind === "event" ? "Event" : "Offer"}</span>}
      </div>
      <h3>{p.name}</h3>
      <p className="price"><Price product={p} /></p>
      {p.rating > 0 && (
        <p className="stars" aria-label={`${p.rating} out of 5, ${p.reviews} ratings`}>
          {"★".repeat(p.rating)}{"☆".repeat(5 - p.rating)}<small>({p.reviews})</small>
        </p>
      )}
      <div className="card-actions">
        <QuickButton product={p} image={image} />
        <button className="view-details" onClick={() => openProduct(p.id)}>View Details</button>
      </div>
    </article>
  );
}

function EmptyMessage() {
  const { loadFailed, filter, query, cats } = useShop();
  if (loadFailed) return "The products couldn't be loaded. Please refresh the page, or contact us.";
  if (query.trim()) return "No products found. Try another search.";
  if (filter === "wishlist") return "Your wishlist is empty. Tap a heart to save a piece.";
  const category = cats.catById.get(filter);
  if (!category) return "There are no products here yet.";
  return (
    <span>
      There are no {category.name} pieces to order online yet.<br />
      <a className="btn" href={`mailto:${EMAIL}?subject=${encodeURIComponent(`${category.name} enquiry`)}`}>Ask Us About {category.name}</a>
    </span>
  );
}

/** The product list for the chosen collection or search. */
export default function ProductRail() {
  const { products, filter, query, wishlist, cats } = useShop();
  const offerFor = useOfferFor();
  const list = useMemo(() => findProducts(products, { filter, query, wishlist }, cats), [products, filter, query, wishlist, cats]);
  const term = query.trim();
  const [eyebrow, title] = term ? ["Search", `Results for “${term}”`] : titleFor(filter, cats);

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
        {list.map((p, i) => <ProductCard key={`${filter}-${p.id}`} product={p} index={i} offer={offerFor.get(p.id)} />)}
      </div>
      {list.length === 0 && <p className="empty wrap"><EmptyMessage /></p>}
    </section>
  );
}
