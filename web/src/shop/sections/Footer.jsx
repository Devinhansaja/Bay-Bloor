import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { EMAIL, PHONE, PHONE_LINK, openEmail } from "../catalogue.js";
import { Lines, Reveal } from "../PageEffects.jsx";
import { ChristmasCredit } from "../christmas/Credit.jsx";
import { FilterLink, useShop } from "../ShopContext.jsx";
import { Logo } from "./Header.jsx";

const Info = ({ icon, title, text }) => <><Icon name={icon} /><div><strong>{title}</strong><small>{text}</small></div></>;

/** Address, phone and email. Used under the intro and above the details section. */
export function ContactItems() {
  return (
    <>
      <li><Info icon="pin" title="Toronto, Canada" text="100 King Street" /></li>
      <li><a href={PHONE_LINK}><Info icon="phone" title="Call Us" text={PHONE} /></a></li>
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

export function Newsletter() {
  const onSubmit = (e) => {
    e.preventDefault();
    const address = new FormData(e.currentTarget).get("email");
    openEmail("Style list", `Hello,\n\nPlease add me to your style list: ${address}\n`);
    toast("Opening your email app. Press send there to join.");
  };
  return (
    <Reveal className="wrap newsletter">
      <img src="/images/site/cat-47.jpg" alt="Woman in a blush ballroom dress" loading="lazy" />
      <div>
        <p className="eyebrow">Stay in touch</p>
        <h2>Join Our Style List</h2>
        <p>Email us to hear about new arrivals and collections.</p>
        <form className="subscribe" onSubmit={onSubmit}>
          <input type="email" name="email" required placeholder="Enter your email" aria-label="Email address" />
          <button className="btn">Subscribe</button>
        </form>
      </div>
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
          <p><Lines of={["Your destination for", "trend-forward fashion", "made simple."]} /></p>
        </div>
        <nav aria-label="Shop">
          <h4>Shop</h4>
          <FilterLink filter="all">All Products</FilterLink>
          {cats.mains.map((m) => <FilterLink key={m.id} filter={m.id}>{m.name}</FilterLink>)}
        </nav>
        <nav aria-label="Collections">
          <h4>Collections</h4>
          {cats.categories.filter((c) => c.parent).map((c) => (
            <FilterLink key={c.id} filter={c.id}>{c.name} <small>· {cats.catById.get(c.parent)?.name}</small></FilterLink>
          ))}
        </nav>
        <div>
          <h4>Address</h4>
          <p><Lines of={["First Canadian Place", "5700-100 King Street", "Toronto, ON, Canada", "M5X 1C7"]} /></p>
        </div>
        <nav aria-label="Contact">
          <h4>Contact</h4>
          <a href={PHONE_LINK}>{PHONE}</a>
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          <p>© 2026 Bay &amp; Bloor Designers Inc.</p>
        </nav>
      </div>
      <ChristmasCredit />
      <p className="made-by">
        Website by
        <img src="/images/site/gloma.webp" alt="GLOMA International" width="440" height="353" loading="lazy" />
      </p>
      <p className="wordmark" aria-hidden="true">BAY &amp; BLOOR</p>
    </footer>
  );
}
