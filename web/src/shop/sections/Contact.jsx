import { Fragment, useEffect, useState } from "react";
import Icon from "../../shared/Icon.jsx";
import { EMAIL, PHONE, PHONE_LINK } from "../catalogue.js";
import { SantaFlights } from "../christmas/Effects.jsx";
import { LinesHeading } from "../PageEffects.jsx";

const toronto = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const UNITS = [["hour", "Hours"], ["minute", "Minutes"], ["second", "Seconds"]];
const torontoTime = () => Object.fromEntries(toronto.formatToParts(new Date()).map((part) => [part.type, part.value]));

function Clock() {
  const [time, setTime] = useState(torontoTime);
  useEffect(() => {
    const timer = setInterval(() => setTime(torontoTime()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="timer" role="img" aria-label="Current time in Toronto">
      {UNITS.map(([unit, label], i) => (
        <Fragment key={unit}>
          {i > 0 && <i>:</i>}
          {/* A new key makes the number slide in when it changes */}
          <div><b><span key={time[unit]} className="tick">{time[unit]}</span></b><small>{label}</small></div>
        </Fragment>
      ))}
    </div>
  );
}

export default function Contact() {
  return (
    <section className="countdown santa-sky" id="contact">
      <SantaFlights />
      <img className="coin" src="/images/logo.png" alt="" />
      <p className="eyebrow">Toronto Time</p>
      <LinesHeading lines={[<Fragment key="name"><em>Bay &amp; Bloor</em> Designers Inc.</Fragment>]} />
      <Clock />
      <address>First Canadian Place, 5700-100 King Street<br />Toronto, ON, Canada M5X 1C7</address>
      <div className="contact-links">
        <a className="btn" href={PHONE_LINK}><Icon name="phone" /> {PHONE}</a>
        <a className="btn" href={`mailto:${EMAIL}`}><Icon name="mail" /> {EMAIL}</a>
      </div>
    </section>
  );
}
