import { FilterLink } from "../ShopContext.jsx";
import OfferBar from "./OfferBar.jsx";
import { YEAR } from "../year.js";

/** The "Collection" banner at the top of the page. It drifts slowly and has a soft shine. */
export default function TopBanner() {
  return (
    <section className="top-banner" id="home" aria-label={`Collection ${YEAR}`}>
      <OfferBar />
      <FilterLink filter="all" className="top-banner-stage">
        {/* A blurred copy fills the space on very wide screens, so the picture is never cut */}
        <img className="top-banner-fill" src="/images/site/banner-1.webp" alt="" />
        <span className="top-banner-frame">
          <img className="top-banner-photo" src="/images/site/banner-1.webp" width="1600" height="676"
            alt={`Collection ${YEAR}, style for every occasion. Eight models in yoga, business, evening, batik and casual wear. Shop now.`} />
          <span className="top-banner-shine" aria-hidden="true" />
        </span>
      </FilterLink>
    </section>
  );
}
