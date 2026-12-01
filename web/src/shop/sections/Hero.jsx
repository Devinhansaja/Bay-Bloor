import { useEffect, useRef, useState } from "react";
import { cx, pad } from "../../shared/format.js";
import { useAutoplay } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { photoOf, photoUrl, priceText } from "../catalogue.js";
import { SantaFlights } from "../christmas/Effects.jsx";
import { magnetic } from "../effects.js";
import { Lines } from "../PageEffects.jsx";
import { useShop } from "../ShopContext.jsx";
import { ContactItems } from "./Footer.jsx";

// `look` lists the products shown by the + button.
const SLIDES = [
  {
    image: "/images/products/468-1.jpg", alt: "Woman in a white top and tailored dark trousers", look: ["468", "473"],
    eyebrow: "Collection 2026", title: ["Style for", "Every Moment"], text: ["Professional wear, casual outfits, batik", "and yoga wear for men and women."],
  },
  {
    image: "/images/products/442-1.jpg", alt: "Man in a patterned navy suit with gold-tone clasps", look: ["442", "448"],
    eyebrow: "Menswear", title: ["Tailored", "To Stand Out"], text: ["Rayon suit jackets and vests", "in rich, deep colours."],
  },
  {
    image: "/images/products/475-1.jpg", alt: "Man in a black and gold batik shirt", look: ["475", "470"],
    eyebrow: "Batik Wear", title: ["Bold Batik,", "Pure Cotton"], text: ["Striking pattern and colour", "in 100% cotton."],
  },
];

export default function Hero({ onOpenLookbook }) {
  const { byId, openProduct } = useShop();
  const ref = useRef(null);
  const [slide, setSlide] = useState(0);
  const [shown, setShown] = useState(0); // the words change a moment after the photo
  const [lookOpen, setLookOpen] = useState(false);

  const goTo = (i) => { setSlide(i); setLookOpen(false); };
  useAutoplay(ref, 6000, () => goTo((slide + 1) % SLIDES.length), { restart: slide, enabled: !lookOpen, threshold: 0 });
  useEffect(() => {
    const timer = setTimeout(() => setShown(slide), 350);
    return () => clearTimeout(timer);
  }, [slide]);

  const copy = SLIDES[shown];
  return (
    <section ref={ref} className="hero santa-sky" id="home" aria-roledescription="carousel" aria-label="Featured collections">
      <SantaFlights />
      <div className="hero-media">
        {SLIDES.map((s, i) => <img key={s.image} className={i === slide ? "active" : undefined} src={s.image} alt={s.alt} />)}
        <button className="hotspot" aria-label="Shop this look" aria-expanded={lookOpen} onClick={() => setLookOpen(!lookOpen)}>+</button>
        <div className={cx("look", lookOpen && "show")} id="look">
          {copy.look.map((id) => byId.get(id)).filter(Boolean).map((p) => (
            <button key={p.id} onClick={() => openProduct(p.id)}>
              <img src={photoUrl(photoOf(p))} alt="" /><span>{p.name}<b>{priceText(p)}</b></span>
            </button>
          ))}
        </div>
      </div>

      <div className="wrap hero-inner">
        <div className={cx("hero-copy", shown !== slide && "out")} aria-live="polite">
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1><Lines of={copy.title} /></h1>
          <p className="lead"><Lines of={copy.text} /></p>
        </div>
        <div className="hero-cta">
          <a href="#bestsellers" className="btn" {...magnetic}>Shop Now <Icon name="arrow" /></a>
          <button className="play" onClick={onOpenLookbook} {...magnetic}><span><Icon name="play" /></span>Watch Lookbook</button>
        </div>
        <ul className="hero-perks"><ContactItems /></ul>
      </div>

      <ol className="dots">
        {SLIDES.map((s, i) => (
          <li key={s.image}>
            <button className={i === slide ? "active" : undefined} aria-label={`Slide ${i + 1}`} onClick={() => goTo(i)}>{pad(i + 1)}</button>
          </li>
        ))}
      </ol>
    </section>
  );
}
