import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { EMAIL, openEmail } from "../catalogue.js";
import { Reveal } from "../PageEffects.jsx";
import { ChristmasCredit } from "../christmas/Credit.jsx";
import { FilterLink, useShop } from "../ShopContext.jsx";
import { Logo } from "./Header.jsx";
import { YEAR } from "../year.js";

const Info = ({ icon, title, text }) => <><Icon name={icon} /><div><strong>{title}</strong><small>{text}</small></div></>;
const LOCATION_LINK = "https://www.google.com/maps/search/?api=1&query=First+Canadian+Place+100+King+Street+West+Toronto+ON+M5X+1C7+Canada";

/** Address and email. Used in the features strip. */
export function ContactItems() {
  return (
    <>
      <li>
        <a href={LOCATION_LINK} target="_blank" rel="noopener noreferrer" aria-label="Open 100 King Street West, Toronto in Google Maps">
          <Info icon="pin" title="Toronto, Canada" text="100 King Street West" />
        </a>
      </li>
      <li><a href={`mailto:${EMAIL}`}><Info icon="mail" title="Email Us" text="We're happy to help" /></a></li>
    </>
  );
}

export function Features() {
  return (
    <Reveal as="ul" className="wrap features">
      <ContactItems />
      <li><FilterLink filter="all"><Info icon="bag" title="Men & Women" text="Browse all products" /></FilterLink></li>
    </Reveal>
  );
}

const INSTAGRAM = "bayandbloordesigners";
const INSTAGRAM_LINK = `https://www.instagram.com/${INSTAGRAM}/`;

/** Joins the style list by opening the customer's email app. */
function onSubscribe(e) {
  e.preventDefault();
  const address = new FormData(e.currentTarget).get("email");
  openEmail("Style list", `Hello,

Please add me to your style list: ${address}
`);
  toast("Opening your email app. Press send there to join.");
}

export function Instagram() {
  return (
    <Reveal className="insta">
      <Icon name="instagram" />
      <h2 className="insta-handle">@{INSTAGRAM}</h2>
      <p>Like what you see? Shop the looks from our instafeed</p>
      <a className="btn" href={INSTAGRAM_LINK} target="_blank" rel="noopener noreferrer">Follow Us</a>
    </Reveal>
  );
}

export function Footer() {
  const { cats } = useShop();
  return (
    <footer className="footer" id="contact">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Logo />
          <h4>Follow Us On</h4>
          <a className="footer-social" href={INSTAGRAM_LINK} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><Icon name="instagram" /></a>
        </div>
        <div>
          <h4>About Us</h4>
          <p>Welcome to <b>BAY &amp; BLOOR DESIGNERS</b>, your destination for trend-forward fashion made simple.</p>
        </div>
        <div>
          <h4>Stay in Touch</h4>
          <form className="footer-subscribe" onSubmit={onSubscribe}>
            <input type="email" name="email" required placeholder="Put your email address" aria-label="Email address" />
            <button>Subscribe</button>
          </form>
        </div>
        <nav aria-label="Useful links">
          <h4>Useful Links</h4>
          <a href="#home">Home</a>
          {cats.mains.map((m) => <FilterLink key={m.id} filter={m.id}>{m.name}</FilterLink>)}
          {cats.categories.filter((c) => c.parent).map((c) => (
            <FilterLink key={c.id} filter={c.id}>{c.name} <small>· {cats.catById.get(c.parent)?.name}</small></FilterLink>
          ))}
        </nav>
      </div>
      <ChristmasCredit />
      <p className="made-by">
        Website by
        <span className="made-by-name">GLOMA International</span>
      </p>
      <p className="wordmark" aria-hidden="true">BAY &amp; BLOOR</p>
      <div className="footer-contact">
        <div className="wrap">
          <p><a href={LOCATION_LINK} target="_blank" rel="noopener noreferrer">Bay and Bloor Designers Inc. First Canadian Place, 5700-100 King Street West, Toronto ON Canada. M5X 1C7</a></p>
          <p><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        </div>
        <p className="copyright">Copyright © {YEAR} Bay &amp; Bloor Designers</p>
      </div>
    </footer>
  );
}
