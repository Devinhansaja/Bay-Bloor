/** Three photos with the store's name across them. */
export default function Zoom() {
  return (
    <section className="zoom" id="zoom" aria-label="Bay and Bloor, style for every moment">
      <div className="zoom-pin">
        <div className="zoom-panel side left"><img src="/images/products/473-1.jpg" alt="" loading="lazy" /></div>
        <div className="zoom-panel center"><img src="/images/products/442-1.jpg" alt="" loading="lazy" /></div>
        <div className="zoom-panel side right"><img src="/images/products/475-1.jpg" alt="" loading="lazy" /></div>
        <p className="zoom-word" aria-hidden="true">BAY &amp; BLOOR</p>
        <p className="zoom-caption">Style for every moment.</p>
      </div>
    </section>
  );
}
