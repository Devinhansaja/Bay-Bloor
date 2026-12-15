import { useEffect, useRef, useState } from "react";
import { photoUrl } from "../../shared/format.js";
import { useAutoplay, useSwipe } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { onCloseGallery, onOpenGallery, openGallery, useGallery } from "../gallery.js";

/** The gallery photos on the home page: a row of small cards, the same size as the products, that moves along by itself. */
export function GallerySlides() {
  const photos = useGallery();
  const ref = useRef(null);
  const row = useRef(null);

  // Move one card along. At the end, go back to the start.
  const step = (by) => {
    const list = row.current;
    if (!list) return;
    const card = list.firstElementChild?.getBoundingClientRect().width || 200;
    const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
    if (by > 0 && atEnd) list.scrollTo({ left: 0 });
    else if (by < 0 && list.scrollLeft <= 4) list.scrollTo({ left: list.scrollWidth });
    else list.scrollBy({ left: by * (card + 20) });
  };
  useAutoplay(ref, 3500, () => step(1), { enabled: photos.length > 1, threshold: 0.25 });

  // As many cards fit across as products do in the product list, so they are the same size.
  useEffect(() => {
    const list = row.current;
    if (!list) return undefined;
    // The same counts as .products in classic.css: 4, then 3 under 1100px, then 2 under 620px.
    const fit = () => list.style.setProperty("--cols", innerWidth > 1100 ? 4 : innerWidth > 620 ? 3 : 2);
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(list);
    return () => watcher.disconnect();
  }, [photos.length]);

  if (!photos.length) return null;
  return (
    <section ref={ref} className="wrap section gallery-slides" id="gallery-slides" aria-labelledby="galleryTitle">
      <div className="section-head">
        <div><p className="eyebrow">For display only · Not for sale</p><h2 id="galleryTitle">Gallery</h2></div>
        <div className="gallery-head-side">
          <button className="gallery-arrow" aria-label="Previous photos" onClick={() => step(-1)}>‹</button>
          <button className="gallery-arrow" aria-label="Next photos" onClick={() => step(1)}>›</button>
          <button className="link" onClick={() => openGallery()}>View All Designs <Icon name="arrow" /></button>
        </div>
      </div>
      <div ref={row} className="gallery-row">
        {photos.map((g, i) => (
          <button key={g.id} className="gallery-card" style={{ "--i": Math.min(i, 12) }} onClick={() => openGallery(i)}>
            <span className="gallery-card-photo"><img src={photoUrl(g.photo)} alt="" loading="lazy" /></span>
            {g.title && <span className="gallery-card-title">{g.title}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The Gallery page: every photo in a grid. A photo opens large, with arrows to the next one. */
export function GalleryPage() {
  const photos = useGallery();
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState(null); // the photo shown large, by its place in the list
  const [headerH, setHeaderH] = useState(66);
  const swipe = useSwipe((by) => setBig((n) => (n + by + photos.length) % photos.length), 50);

  useEffect(() => onOpenGallery((start) => { setOpen(true); setBig(start); }), []);
  useEffect(() => onCloseGallery(() => { setOpen(false); setBig(null); }), []);
  // A link to /#gallery opens the page.
  useEffect(() => { if (location.hash === "#gallery") setOpen(true); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const header = document.getElementById("header");
    const sync = () => header && setHeaderH(Math.round(header.getBoundingClientRect().height));
    sync();
    const watcher = header ? new ResizeObserver(sync) : null;
    if (header) watcher.observe(header);
    const onKey = (e) => {
      if (e.key === "Escape") { setOpen(false); setBig(null); }
      else if (big !== null && e.key === "ArrowRight") setBig((n) => (n + 1) % photos.length);
      else if (big !== null && e.key === "ArrowLeft") setBig((n) => (n - 1 + photos.length) % photos.length);
    };
    addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      watcher?.disconnect();
      removeEventListener("keydown", onKey);
    };
  }, [open, big, photos.length]);

  const close = () => { setOpen(false); setBig(null); };
  if (!open) return null;
  const shown = big !== null ? photos[big] : null;
  return (
    <section className="gallery-page" style={{ "--header-h": `${headerH}px` }} aria-labelledby="galleryPageTitle">
      <div className="co-scroll">
        <header className="co-head">
          {shown && <button type="button" className="co-back" onClick={() => setBig(null)}><Icon name="arrow" /> All designs</button>}
          <h1 id="galleryPageTitle">Gallery</h1>
          <button type="button" className="icon-btn" aria-label="Close gallery" onClick={close}><Icon name="close" /></button>
        </header>
        {shown ? (
          <figure className="gallery-big" {...swipe}>
            <img key={shown.id} src={photoUrl(shown.photo)} alt={shown.title || ""} />
            <figcaption>
              {shown.title && <strong>{shown.title}</strong>}
              {shown.details && <span>{shown.details}</span>}
              <small>{big + 1} of {photos.length}</small>
            </figcaption>
            {photos.length > 1 && (
              <>
                <button className="gallery-arrow prev" aria-label="Previous photo" onClick={() => setBig((big - 1 + photos.length) % photos.length)}>‹</button>
                <button className="gallery-arrow next" aria-label="Next photo" onClick={() => setBig((big + 1) % photos.length)}>›</button>
              </>
            )}
          </figure>
        ) : (
          <div className="gallery-grid">
            <p className="gallery-note">Designed by Bay &amp; Bloor. These pieces are for display only and are not for sale.</p>
            {photos.map((g, i) => (
              <button key={g.id} className="gallery-tile" style={{ "--i": Math.min(i, 12) }} onClick={() => setBig(i)}>
                <img src={photoUrl(g.photo)} alt="" loading="lazy" />
                {g.title && <span>{g.title}</span>}
              </button>
            ))}
            {photos.length === 0 && <p className="gallery-note">New designs are coming soon.</p>}
          </div>
        )}
      </div>
    </section>
  );
}
