import { pad } from "../../shared/format.js";
import { SantaFlights } from "../christmas/Effects.jsx";
import { LinesHeading } from "../PageEffects.jsx";
import { useShop } from "../ShopContext.jsx";

const LOOKS = [
  { id: "468", image: "468-1", name: "Tailored Ease" },
  { id: "450", image: "450-1", name: "The Double-Breasted" },
  { id: "560", image: "560-5", name: "On The Move" },
  { id: "475", image: "475-1", name: "Batik Gold" },
  { id: "470", image: "470-1", name: "Niagara Weekend" },
];

export default function Lookbook() {
  const { openProduct } = useShop();
  return (
    <section className="wrap journal santa-sky" id="journal">
      <SantaFlights />
      <p className="eyebrow">Lookbook</p>
      <LinesHeading className="giant" lines={["Wear It", "Your Way."]} />
      <div className="journal-grid">
        {LOOKS.map((look, i) => (
          <button key={look.id} className={`look-card l${i + 1}`} onClick={() => openProduct(look.id)}>
            <span><img src={`/images/products/${look.image}.jpg`} alt="" loading="lazy" /></span>
            <small><b>Look {pad(i + 1)}</b> {look.name}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
