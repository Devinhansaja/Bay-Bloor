import { useEffect, useRef, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, money, pad } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { coloursOf, hasPrice, photoOf, photoUrl, sizesOf } from "../catalogue.js";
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

/** Products in the same specific category as `product` (preferring sub-categories over main categories). */
function sameCategoryItems(product, products, cats) {
  if (!product) return [];
  const tags = product.tags.filter((t) => t !== "featured");
  const subTag = tags.find((t) => cats.catById.get(t)?.parent);
  const matchTags = subTag ? [subTag] : tags;
  if (!matchTags.length) return [product];
  const list = products.filter((o) => o.tags.some((t) => matchTags.includes(t)));
  return list.length ? list : [product];
}

/** The words and options. It starts fresh for each product. */
function ProductInfo({ product: p, categoryItems, image, activePhoto, onPhoto, onBuyNow }) {
  const { addToCart, openProduct } = useShop();
  const sizes = sizesOf(p);
  const colours = coloursOf(p);
  const [size, setSize] = useState(onlyOption(sizes));
  const [colour, setColour] = useState(onlyOption(colours));
  const soldOut = p.inStock === false;
  const priced = hasPrice(p);

  const gallery = p.photos.length > 1;
  const hasCategorySiblings = categoryItems.length > 1;

  const validate = () => {
    if (!size) { toast("Please select a size first"); return false; }
    if (colours.length && !colour) { toast("Please select a colour first"); return false; }
    return true;
  };

  const onAdd = () => {
    if (priced && validate()) addToCart(p, { size, colour, image: image.current });
  };

  const onBuy = () => {
    if (!priced || !validate()) return;
    if (addToCart(p, { size, colour, image: image.current, silent: true })) onBuyNow?.();
  };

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
      {hasCategorySiblings && (
        <>
          <h4 className="qv-photos-label">More in This Category</h4>
          <div className="thumbs">
            {categoryItems.map((o) => (
              <button key={o.id} className={cx(o.id === p.id && "active")} aria-label={`View ${o.name}`} onClick={() => openProduct(o.id)}>
                <img src={photoUrl(photoOf(o))} alt="" />
              </button>
            ))}
          </div>
        </>
      )}
      <p className="qv-price"><Price product={p} /></p>
      <p className="qv-meta">{details(p)}</p>
      <h4>{sizes.length > 1 ? "Select Size" : "Size"}</h4>
      <div className="sizes">
        <Choices options={sizes} selected={size} onChoose={setSize} />
      </div>
      {colours.length > 0 && (
        <div>
          <h4>{colours.length > 1 ? "Select Colour" : "Colour"}</h4>
          <div className="sizes"><Choices options={colours} selected={colour} onChoose={setColour} /></div>
        </div>
      )}
      <div className="qv-actions">
        <button className="qv-btn qv-add" id="qvAdd" disabled={soldOut || !priced} onClick={onAdd}>
          {soldOut ? "Sold Out" : !priced ? "Coming Soon" : "Add to Bag"}
        </button>
        {!soldOut && priced && (
          <button className="qv-btn qv-buy" id="qvBuy" onClick={onBuy}>
            Buy Now
          </button>
        )}
      </div>
      {p.desc && <p id="qvDesc">{p.desc}</p>}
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
  const { products, byId, cats, quick, openProduct, closeProduct } = useShop();
  const image = useRef(null);
  const [picked, setPicked] = useState({ visit: 0, photo: "" });
  const product = byId.get(quick.id);
  const photos = product ? (product.photos.length ? product.photos : [photoOf(product)]) : [];
  const photo = product && (picked.visit === quick.visit ? picked.photo : photos[0]);
  const photoIndex = Math.max(0, photos.indexOf(photo));

  const categoryItems = sameCategoryItems(product, products, cats);
  const categoryIndex = product ? Math.max(0, categoryItems.findIndex((o) => o.id === product.id)) : 0;

  // Multi-photo items cycle their own photos; single-photo items cycle same-category items.
  const multiPhoto = photos.length > 1;
  const showArrows = multiPhoto || categoryItems.length > 1;
  const go = (step) => {
    if (multiPhoto) {
      setPicked({ visit: quick.visit, photo: photos[(photoIndex + step + photos.length) % photos.length] });
    } else if (categoryItems.length > 1) {
      const next = categoryItems[(categoryIndex + step + categoryItems.length) % categoryItems.length];
      if (next) openProduct(next.id);
    }
  };
  const currentNum = multiPhoto ? photoIndex + 1 : categoryIndex + 1;
  const totalNum = multiPhoto ? photos.length : categoryItems.length;

  return (
    <Dialog open={quick.open} onClose={closeProduct} className="modal quick" id="quick" aria-labelledby="qvName">
      <button className="icon-btn close" aria-label="Close" onClick={closeProduct}><Icon name="close" /></button>
      {product && (
        <>
          <ProductInfo key={quick.visit} product={product} categoryItems={categoryItems} image={image} activePhoto={photo}
            onPhoto={(next) => setPicked({ visit: quick.visit, photo: next })} onBuyNow={onBuyNow} />
          <div className="qv-stage">
            <Photo photo={photo} name={product.name} image={image} />
            {showArrows && (
              <div className="qv-nav">
                <button aria-label={multiPhoto ? "Previous photo" : "Previous item in category"} onClick={() => go(-1)}>‹</button>
                <span>{pad(currentNum)} / {pad(totalNum)}</span>
                <button aria-label={multiPhoto ? "Next photo" : "Next item in category"} onClick={() => go(1)}>›</button>
              </div>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
