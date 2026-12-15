import { useEffect, useRef, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, money, pad } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { NO_SIZE, coloursOf, hasPrice, photoOf, photoUrl } from "../catalogue.js";
import { useShop } from "../ShopContext.jsx";
import Price from "../Price.jsx";

const onlyOption = (options) => (options.length === 1 ? options[0] : "");

function Choices({ options, selected, onChoose }) {
  return options.map((option) => (
    <button key={option} aria-pressed={option === selected} onClick={() => onChoose(option)}>{option}</button>
  ));
}

function details(p) {
  const shipping = p.shipping ?? null;
  const delivery = !hasPrice(p) || shipping === null ? "" : shipping === 0 ? "Free delivery within Canada" : `Delivery ${money(shipping)} each`;
  return [p.tagNo && `Item #${p.tagNo}`, delivery].filter(Boolean).join(" · ");
}

/** The words and options. It starts fresh for each product. */
function ProductInfo({ product: p, image, activePhoto, onPhoto, onBuyNow }) {
  const { products, addToCart, askPrice, openProduct } = useShop();
  const colours = coloursOf(p);
  const [size, setSize] = useState(p.sizes.length ? onlyOption(p.sizes) : NO_SIZE);
  const [colour, setColour] = useState(onlyOption(colours));
  const soldOut = p.inStock === false;
  const ask = !soldOut && !hasPrice(p);

  // Several photos: show them all. One photo: suggest other pieces from the same collection.
  const gallery = p.photos.length > 1;
  const similar = gallery ? [] : products.filter((o) => o !== p && o.tags.some((t) => t !== "featured" && p.tags.includes(t))).slice(0, 4);

  const validate = () => {
    if (!size) { toast("Please select a size first"); return false; }
    if (colours.length && !colour) { toast("Please select a colour first"); return false; }
    return true;
  };

  const onAdd = () => {
    if (ask) askPrice(p);
    else if (validate()) addToCart(p, { size, colour, image: image.current });
  };

  const onBuy = () => {
    if (!validate()) return;
    if (addToCart(p, { size, colour, image: image.current, silent: true })) onBuyNow?.();
  };

  let sizeHelp = "Type your size and colour in your bag before you order.";
  if (!hasPrice(p)) sizeHelp = "Ask us about sizes.";
  else if (colours.length) sizeHelp = "Type your size in your bag before you order.";

  return (
    <div className="qv-info">
      <h2 id="qvName">{p.name}</h2>
      {gallery && (
        <>
          <h4 className="qv-photos-label">Photos</h4>
          <div className="thumbs">
            {p.photos.map((photo, i) => (
              <button key={photo} className={cx(photo === activePhoto && "active")} aria-label={`Photo ${i + 1}`} onClick={() => onPhoto(photo)}>
                <img src={photoUrl(photo)} alt="" />
              </button>
            ))}
          </div>
        </>
      )}
      <p className="qv-price"><Price product={p} /></p>
      <p className="qv-meta">{details(p)}</p>
      <h4>{p.sizes.length > 1 ? "Select Size" : "Size"}</h4>
      <div className="sizes">
        {p.sizes.length ? <Choices options={p.sizes} selected={size} onChoose={setSize} /> : <span>{sizeHelp}</span>}
      </div>
      {colours.length > 0 && (
        <div>
          <h4>{colours.length > 1 ? "Select Colour" : "Colour"}</h4>
          <div className="sizes"><Choices options={colours} selected={colour} onChoose={setColour} /></div>
        </div>
      )}
      <div className="qv-actions">
        <button className="qv-btn qv-add" id="qvAdd" disabled={soldOut} aria-label={ask ? "Ask for the price by email" : undefined} onClick={onAdd}>
          {soldOut ? "Sold Out" : ask ? "Ask for Price" : "Add to Bag"}
        </button>
        {!soldOut && !ask && (
          <button className="qv-btn qv-buy" id="qvBuy" onClick={onBuy}>
            Buy Now
          </button>
        )}
      </div>
      {p.desc && <p id="qvDesc">{p.desc}</p>}
      {!gallery && similar.length > 0 && (
        <>
          <h4>You May Also Like</h4>
          <div className="thumbs">
            {similar.map((o) => (
              <button key={o.id} aria-label={`View ${o.name}`} onClick={() => openProduct(o.id)}><img src={photoUrl(photoOf(o))} alt="" /></button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The big photo. It fades out, changes, then fades back in. */
function Photo({ photo, name, image }) {
  const [shown, setShown] = useState({ photo: null, name: "" });
  useEffect(() => {
    const timer = setTimeout(() => setShown({ photo, name }), shown.photo ? 220 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new photo starts a change
  }, [photo, name]);
  return (
    <img ref={image} id="qvImg" className={cx(shown.photo !== photo && "out")}
      src={shown.photo ? photoUrl(shown.photo) : undefined} alt={shown.name} />
  );
}

export default function QuickView({ onBuyNow }) {
  const { products, byId, quick, openProduct, closeProduct } = useShop();
  const image = useRef(null);
  const [picked, setPicked] = useState({ visit: 0, photo: "" });
  const product = byId.get(quick.id);
  const index = products.indexOf(product);
  const photo = product && (picked.visit === quick.visit ? picked.photo : photoOf(product));
  const go = (step) => openProduct(products[(index + step + products.length) % products.length].id);

  return (
    <Dialog open={quick.open} onClose={closeProduct} className="modal quick" id="quick" aria-labelledby="qvName">
      <button className="icon-btn close" aria-label="Close" onClick={closeProduct}><Icon name="close" /></button>
      {product && (
        <>
          <ProductInfo key={quick.visit} product={product} image={image} activePhoto={photo}
            onPhoto={(next) => setPicked({ visit: quick.visit, photo: next })} onBuyNow={onBuyNow} />
          <div className="qv-stage">
            <Photo photo={photo} name={product.name} image={image} />
            <div className="qv-nav">
              <button aria-label="Previous product" onClick={() => go(-1)}>‹</button>
              <span>{pad(index + 1)} / {pad(products.length)}</span>
              <button aria-label="Next product" onClick={() => go(1)}>›</button>
            </div>
          </div>
        </>
      )}
    </Dialog>
  );
}
