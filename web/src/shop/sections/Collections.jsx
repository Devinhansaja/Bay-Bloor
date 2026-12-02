import { Fragment } from "react";
import Icon from "../../shared/Icon.jsx";
import { christmas } from "../christmas/season.js";
import { Lines, Reveal } from "../PageEffects.jsx";
import { categoryPhoto, isList, photoUrl } from "../catalogue.js";
import { FilterLink, useShop } from "../ShopContext.jsx";

const PROMOS = [
  {
    className: "promo-sale", filter: "women-business", eyebrow: "Professional Wear", title: ["Dressed for", "Business"], button: "Shop Business",
    image: "products/473-1.jpg", alt: "Woman in a tailored dark blazer and skirt",
  },
  {
    className: "promo-new", filter: "women-yoga", eyebrow: "Fitness & Yoga", title: ["Made to", "Move"], button: "Shop Yoga Wear",
    image: "products/560-5.jpg", alt: "Lilac fitness dress with a pleated skirt",
  },
];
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

/** Each main category with cards for its sub categories. */
export function Categories() {
  const { products, cats } = useShop();
  return (
    <Reveal className="wrap section" id="categories">
      <div className="section-head">
        <div><p className="eyebrow">Shop by Category</p><h2><Lines of={["Find Your", "Perfect Style"]} /></h2></div>
        <FilterLink filter="all" className="link">View All Products <Icon name="arrow" /></FilterLink>
      </div>
      {cats.mains.map((main) => {
        const subs = cats.subsOf(main.id);
        return (
          <div key={main.id} className="cat-group">
            <div className="cat-group-head">
              <h3>{main.name}</h3>
              <FilterLink filter={main.id} className="link">Shop All {main.name} <Icon name="arrow" /></FilterLink>
            </div>
            <div className="cats">
              {(subs.length ? subs : [main]).map((c, i) => (
                <FilterLink key={c.id} filter={c.id} className="cat" style={{ "--i": i }}>
                  <img src={photoUrl(categoryPhoto(c, products, cats))} alt="" loading="lazy" />
                  <div><h3>{c.name}</h3><span>Explore Now <Icon name="arrow" /></span></div>
                </FilterLink>
              ))}
            </div>
          </div>
        );
      })}
    </Reveal>
  );
}

export function Promos() {
  const { cats } = useShop();
  return (
    <Reveal className="wrap promos">
      {PROMOS.map((promo) => (
        <article key={promo.filter} className={`promo ${promo.className}`}>
          <div>
            <p className="eyebrow">{promo.eyebrow}</p>
            <h2><Lines of={promo.title} /></h2>
            <FilterLink filter={isList(promo.filter, cats) ? promo.filter : "all"} className="btn">{promo.button} <Icon name="arrow" /></FilterLink>
          </div>
          <img src={`/images/${promo.image}`} alt={promo.alt} loading="lazy" />
        </article>
      ))}
    </Reveal>
  );
}
