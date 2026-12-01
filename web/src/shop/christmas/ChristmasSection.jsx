import Icon from "../../shared/Icon.jsx";
import { LinesHeading, Reveal } from "../PageEffects.jsx";
import { FilterLink, useShop } from "../ShopContext.jsx";
import { SantaFlights } from "./Effects.jsx";
import { christmas } from "./season.js";

const HOLIDAY_DRESS = "holiday_dress";

/** The green section with the tree, Santa and friends. */
export function ChristmasSection() {
  const { byId, openProduct } = useShop();
  if (!christmas) return null;
  return (
    <section className="xmas santa-sky" aria-label={christmas.greeting}>
      <SantaFlights />
      <div className="wrap xmas-inner">
        <div className="xmas-copy">
          <p className="eyebrow">The Holiday Season</p>
          <LinesHeading lines={[christmas.greeting, <em key="name">From Bay &amp; Bloor</em>]} />
          <p>Find something special for the season, from elegant dresses to professional wear.</p>
          {christmas.countdown && <p className="xmas-days">{christmas.countdown}</p>}
          <div className="xmas-links">
            <FilterLink filter="all" className="btn">Shop All <Icon name="arrow" /></FilterLink>
            {byId.has(HOLIDAY_DRESS) && (
              <button className="xmas-link" onClick={() => openProduct(HOLIDAY_DRESS)}>See the Holiday Dress</button>
            )}
          </div>
        </div>
        <Reveal as="div" className="xmas-scene">
          <img src="/images/site/christmas-scene.webp" width="1300" height="773" loading="lazy"
            alt="Christmas tree with presents, Santa, a reindeer, a snowman, an elf and a gingerbread man" />
        </Reveal>
      </div>
    </section>
  );
}

/** The models' CC BY 4.0 licence requires this credit wherever the pictures are used. */
export function ChristmasCredit() {
  if (!christmas) return null;
  const link = (href, text) => <a href={href} target="_blank" rel="noopener">{text}</a>;
  return (
    <p className="wrap xmas-credit">
      Christmas pictures made from the 3D models{" "}
      {link("https://sketchfab.com/3d-models/stylized-christmas-pack-ea57b1cc9a1644229d2b1aef1901ca3a", "Stylized Christmas Pack")} and{" "}
      {link("https://sketchfab.com/3d-models/stylized-christmas-characters-santas-sleigh-516e18053eb540839a9d9a1a6b721b81", "Stylized Christmas Characters & Santa's Sleigh")} by{" "}
      {link("https://sketchfab.com/willowboxart", "WillowBoxArt")}, licensed under{" "}
      {link("http://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}. We arranged, lit and animated them.
    </p>
  );
}
