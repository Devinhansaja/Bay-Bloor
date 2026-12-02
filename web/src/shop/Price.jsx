import { money } from "../shared/format.js";
import { hasPrice, priceText } from "./catalogue.js";

/** True when the admin chose to show the old price crossed out after a price drop. */
export const onSale = (p) => hasPrice(p) && p.was > p.price;

/** The price. After a price drop it can show the old price crossed out, then the new one and how much less it is. */
export default function Price({ product: p, className, id }) {
  if (!onSale(p)) return <span className={className} id={id}>{priceText(p)}</span>;
  const off = Math.round((1 - p.price / p.was) * 100);
  return (
    <span className={className ? `${className} on-sale` : "on-sale"} id={id}>
      <s aria-label={`Was ${money(p.was)}`}>{money(p.was)}</s>
      <b aria-label={`Now ${money(p.price)}`}>{money(p.price)}</b>
      {off > 0 && <small className="sale-off">-{off}%</small>}
    </span>
  );
}
