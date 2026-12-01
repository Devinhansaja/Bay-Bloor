import { Fragment } from "react";
import { cx } from "../../shared/format.js";
import { useInView } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { christmas } from "../christmas/season.js";
import { Lines, Reveal } from "../PageEffects.jsx";
import { FilterLink } from "../ShopContext.jsx";

const CIRCLES = [
  ["women", "Women", "products/473-1.jpg"], ["men", "Men", "products/450-1.jpg"], ["yoga", "Yoga Wear", "products/560-1.jpg"],
  ["batik", "Batik", "products/475-1.jpg"], ["business", "Business", "products/442-1.jpg"],
  ["casual", "Casual", "products/470-1.jpg"], ["ballroom", "Ballroom", "site/cat-47.jpg"],
];
const CARDS = [
  ["casual", "Casual Wear", "site/cat-46.jpg"], ["yoga", "Yoga Wear", "products/560-7.jpg"],
  ["batik", "Batik Wear", "site/cat-49.jpg"], ["ballroom", "Ballroom Dancing Costumes", "site/cat-47.jpg"],
];
const PROMOS = [
  {
    className: "promo-sale", filter: "business", eyebrow: "Professional Wear", title: ["Dressed for", "Business"], button: "Shop Business",
    image: "products/473-1.jpg", alt: "Woman in a tailored dark blazer and skirt",
  },
  {
    className: "promo-new", filter: "yoga", eyebrow: "Fitness & Yoga", title: ["Made to", "Move"], button: "Shop Yoga Wear",
    image: "products/560-5.jpg", alt: "Lilac fitness dress with a pleated skirt",
  },
];
const TICKER = [...(christmas ? [christmas.greeting] : []), "Style for Every Occasion", "Bay & Bloor Designers", "Batik Wear", "Professional Wear", "Yoga Wear", "Casual Wear", "Toronto"];

export function Circles() {
  return (
    <div className="wrap">
      <ul className="circles">
        {CIRCLES.map(([filter, label, image], i) => (
          <li key={filter} style={{ "--i": i }}><FilterLink filter={filter}><img src={`/images/${image}`} alt="" />{label}</FilterLink></li>
        ))}
        <li style={{ "--i": CIRCLES.length }}><FilterLink filter="all"><span className="sale-dot">ALL</span>Shop All</FilterLink></li>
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

export function Categories() {
  const [cards, seen] = useInView();
  return (
    <Reveal className="wrap section" id="categories">
      <div className="section-head">
        <div><p className="eyebrow">Shop by Category</p><h2><Lines of={["Find Your", "Perfect Style"]} /></h2></div>
        <FilterLink filter="all" className="link">View All Products <Icon name="arrow" /></FilterLink>
      </div>
      <div ref={cards} className={cx("cats reveal-cards", seen && "in")}>
        {CARDS.map(([filter, label, image], i) => (
          <FilterLink key={filter} filter={filter} className="cat" style={{ "--i": i }}>
            <img src={`/images/${image}`} alt="" loading="lazy" />
            <div><h3>{label}</h3><span>Explore Now <Icon name="arrow" /></span></div>
          </FilterLink>
        ))}
      </div>
    </Reveal>
  );
}

export function Promos() {
  return (
    <Reveal className="wrap promos">
      {PROMOS.map((promo) => (
        <article key={promo.filter} className={`promo ${promo.className}`}>
          <div>
            <p className="eyebrow">{promo.eyebrow}</p>
            <h2><Lines of={promo.title} /></h2>
            <FilterLink filter={promo.filter} className="btn">{promo.button} <Icon name="arrow" /></FilterLink>
          </div>
          <img src={`/images/${promo.image}`} alt={promo.alt} loading="lazy" />
        </article>
      ))}
    </Reveal>
  );
}
