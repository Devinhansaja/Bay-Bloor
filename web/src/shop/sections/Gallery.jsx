import { useEffect, useRef, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, photoUrl } from "../../shared/format.js";
import { useAutoplay, useSwipe } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { onOpenGallery, openGallery, useGallery } from "../gallery.js";

/** The gallery photos as a slideshow on the home page. Hidden when there are none. */
export function GallerySlides() {
  const photos = useGallery();
  const ref = useRef(null);
  const [active, setActive] = useState(0);
  const count = photos.length;
  const step = (by) => setActive((n) => (n + by + count) % count);
  useAutoplay(ref, 4500, () => step(1), { restart: active, enabled: count > 1, threshold: 0.25 });
  const swipe = useSwipe(step, 50);

  if (!count) return null;
  const now = active % count;
  const shown = photos[now];
  return (
    <section ref={ref} className="wrap section gallery-slides" id="gallery-slides" aria-roledescription="carousel" aria-labelledby="galleryTitle" {...swipe}>
      <div className="section-head">
        <div><p className="eyebrow">Moments</p><h2 id="galleryTitle">Our Gallery</h2></div>
        <button className="link" onClick={() => openGallery()}>View Gallery <Icon name="arrow" /></button>
      </div>
      <div className="gallery-stage">
        {photos.map((g, i) => (
          <button key={g.id} className={cx("gallery-slide", i === now && "on")} aria-hidden={i !== now} tabIndex={i === now ? 0 : -1}
            aria-label={g.title || `Gallery photo ${i + 1}`} onClick={() => openGallery(i)}>
            <img src={photoUrl(g.photo)} alt="" loading={i === 0 ? undefined : "lazy"} />
          </button>
        ))}
        {(shown.title || shown.details) && (
          <div key={shown.id} className="gallery-caption">
            {shown.title && <strong>{shown.title}</strong>}
            {shown.details && <span>{shown.details}</span>}
          </div>
        )}
        {count > 1 && (
          <>
            <button className="gallery-arrow prev" aria-label="Previous photo" onClick={() => step(-1)}>‹</button>
            <button className="gallery-arrow next" aria-label="Next photo" onClick={() => step(1)}>›</button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="gallery-dots">
          {photos.map((g, i) => (
            <button key={g.id} className={cx("dot", i === now && "on")} aria-label={`Show photo ${i + 1}`} aria-current={i === now} onClick={() => setActive(i)} />
          ))}
        </div>
      )}
    </section>
  );
}

/** The Gallery page: every photo in a grid. A photo opens large, with arrows to the next one. */
export function GalleryPage() {
  const photos = useGallery();
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState(null); // the photo shown large, by its place in the list
  const swipe = useSwipe((by) => setBig((n) => (n + by + photos.length) % photos.length), 50);

  useEffect(() => onOpenGallery((start) => { setOpen(true); setBig(start); }), []);
  // A link to /#gallery opens the page.
  useEffect(() => { if (location.hash === "#gallery" && photos.length) setOpen(true); }, [photos.length]);
  useEffect(() => {
    if (big === null) return undefined;
    const onKey = (e) => {
      if (e.key === "ArrowRight") setBig((n) => (n + 1) % photos.length);
      if (e.key === "ArrowLeft") setBig((n) => (n - 1 + photos.length) % photos.length);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [big, photos.length]);

  const close = () => { setOpen(false); setBig(null); };
  const shown = big !== null ? photos[big] : null;
  return (
    <Dialog open={open} onClose={close} closeOutside={false} className="checkout-page gallery-page" aria-labelledby="galleryPageTitle">
      <div className="co-scroll">
        <header className="co-head">
          {shown && <button type="button" className="co-back" onClick={() => setBig(null)}><Icon name="arrow" /> All photos</button>}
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
            <p className="gallery-note">Photos from Bay &amp; Bloor. The pieces in the gallery are not for sale.</p>
            {photos.map((g, i) => (
              <button key={g.id} className="gallery-tile" style={{ "--i": Math.min(i, 12) }} onClick={() => setBig(i)}>
                <img src={photoUrl(g.photo)} alt="" loading="lazy" />
                {g.title && <span>{g.title}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
