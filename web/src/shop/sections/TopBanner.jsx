import { FilterLink } from "../ShopContext.jsx";
import { SantaFlights } from "../christmas/Effects.jsx";
import OfferBar from "./OfferBar.jsx";
import { COLLECTION } from "../year.js";

/** The "Collection" banner at the top of the page. It drifts slowly and has a soft shine. */
export default function TopBanner() {
  return (
    <section className="top-banner" id="home" aria-label={`Collection ${COLLECTION}`}>
      <OfferBar />
      <FilterLink filter="all" className="top-banner-stage santa-sky">
        {/* A blurred copy fills the space on very wide screens, so the picture is never cut */}
        <img className="top-banner-fill" src="/images/site/banner-1.webp" alt="" />
        <span className="top-banner-frame">
          <img className="top-banner-photo" src="/images/site/banner-1.webp" width="1600" height="676"
            alt={`Collection ${COLLECTION}, style for every occasion. Eight models in yoga, business, evening, batik and casual wear. Shop now.`} />
          <span className="top-banner-shine" aria-hidden="true" />
        </span>
        <SantaFlights />
      </FilterLink>
    </section>
  );
}

/** The store's second picture, with the lady in the green and red print dress. It sits just under the top banner. */
export function SecondBanner() {
  return (
    <FilterLink filter="all" className="wrap second-banner">
      <img src="/images/site/banner-2.webp" width="1600" height="900" loading="lazy"
        alt="Modern collection for every style. Four models in a batik shirt, a casual T-shirt, a print dress with a matching head wrap, and a red evening gown. Shop now." />
      <span className="btn">Shop Now</span>
    </FilterLink>
  );
}
