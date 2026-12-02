import { useRef, useState } from "react";
import Dialog from "../shared/Dialog.jsx";
import { cx, photoUrl } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { shrinkPhoto } from "./shrinkPhoto.js";

const without = (list, index) => list.filter((_, i) => i !== index);

const startValues = (p) => ({
  name: p?.name || "",
  tagNo: p?.tagNo || "",
  sizes: p?.sizes.join(", ") || "",
  price: p?.price ? p.price.toFixed(2) : "",
  qty: String(p?.qty ?? ""),
  shipping: p && p.shipping !== null ? p.shipping.toFixed(2) : "",
  desc: p?.desc || "",
  tags: p?.tags || [],
  showWas: Boolean(p?.was), // after a price drop: show the old price crossed out
  was: p?.was ? p.was.toFixed(2) : "",
  inStock: p ? p.inStock : true,
  visible: p ? p.visible : true,
});

function addColours(list, text) {
  const result = [...list];
  for (const name of text.split(",").map((c) => c.trim()).filter(Boolean)) {
    if (!result.some((c) => c.toLowerCase() === name.toLowerCase())) result.push(name);
  }
  return result;
}

function Colours({ colours, setColours, text, setText }) {
  const input = useRef(null);
  const add = () => {
    setColours(addColours(colours, text));
    setText("");
  };
  return (
    <fieldset>
      <legend>Colours</legend>
      <div className="chips">
        {colours.map((colour, i) => (
          <span key={colour} className="chip">
            {colour}<button type="button" aria-label={`Remove ${colour}`} onClick={() => setColours(without(colours, i))}>✕</button>
          </span>
        ))}
      </div>
      <div className="add-row">
        <input ref={input} id="colourInput" maxLength="40" placeholder="Type a colour, such as Greenish Blue" aria-label="Colour"
          value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault(); // add the colour instead of saving the product
            add();
          }} />
        <button type="button" className="btn light" onClick={() => { add(); input.current.focus(); }}>Add Colour</button>
      </div>
    </fieldset>
  );
}

function Photos({ photos, setPhotos, max, uploading, onUpload }) {
  const off = photos.length >= max || uploading;
  return (
    <fieldset>
      <legend>Photos: {photos.length} of {max}</legend>
      <p className="hint">Up to {max} photos. Click ★ on a photo to make it the main photo. The main photo shows first in the shop.</p>
      <div className="photos">
        {photos.map((photo, i) => (
          <div key={photo} className={cx("photo", i === 0 && "main")}>
            <button type="button" className="photo-pick" aria-pressed={i === 0} aria-label={i === 0 ? `Photo ${i + 1} is the main photo` : `Make photo ${i + 1} the main photo`}
              title={i === 0 ? "Main photo" : "Make this the main photo"} onClick={() => setPhotos([photo, ...without(photos, i)])}>
              <img src={photoUrl(photo)} alt="" />
              <span className="photo-star" aria-hidden="true">{i === 0 ? "★" : "☆"}</span>
              {i === 0 && <span className="photo-badge">Main photo</span>}
            </button>
            <div>
              <span>{i === 0 ? "" : "Set as main"}</span>
              <button type="button" aria-label={`Remove photo ${i + 1}`} disabled={uploading} onClick={() => setPhotos(without(photos, i))}>✕</button>
            </div>
          </div>
        ))}
      </div>
      <label className={cx("btn light upload", off && "off")}>
        {uploading ? "Uploading…" : "Upload Photos"}
        <input type="file" id="upload" accept="image/jpeg,image/png,image/webp" multiple disabled={off} onChange={onUpload} />
      </label>
    </fieldset>
  );
}

/** After a price drop: show only the new price, or the old price crossed out beside it. */
function PriceDrop({ values, setValues, savedPrice }) {
  const price = Number(values.price);
  const dropped = savedPrice > 0 && price > 0 && price < savedPrice; // lowered in this edit
  const choose = (showWas) => setValues((v) => ({
    ...v, showWas, was: showWas && !v.was && savedPrice > Number(v.price) ? savedPrice.toFixed(2) : v.was,
  }));
  return (
    <fieldset className={dropped && !values.showWas ? "price-drop new" : "price-drop"}>
      <legend>Price drop</legend>
      {dropped && <p className="hint">The price is lower than before (CAD {savedPrice.toFixed(2)}). Choose how the shop shows it.</p>}
      <label className="check"><input type="radio" name="priceDrop" checked={!values.showWas} onChange={() => choose(false)} /> Show the new price only</label>
      <label className="check"><input type="radio" name="priceDrop" checked={values.showWas} onChange={() => choose(true)} /> Show the old price crossed out, then the new price</label>
      {values.showWas && (
        <label>Old price (CAD)
          <input type="number" min="0.5" max="100000" step="0.01" required value={values.was}
            onChange={(e) => setValues((v) => ({ ...v, was: e.target.value }))} placeholder="Higher than the new price" />
        </label>
      )}
      {values.showWas && Number(values.was) > price && price > 0 && (
        <p className="hint">The shop shows: <s>CAD {Number(values.was).toFixed(2)}</s> <b>CAD {price.toFixed(2)}</b></p>
      )}
    </fieldset>
  );
}

/** Adds a main or sub category without leaving the product. The new one is ticked for this product. */
function NewCategory({ categories, refresh, onAdded }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    if (!name.trim()) { setError("Please enter a category name."); return; }
    setSaving(true);
    setError("");
    try {
      const { id } = await api("POST", "/categories", { name, parent, photo: "" });
      await refresh();
      onAdded(id);
      toast("Category added");
      setName("");
      setOpen(false);
    } catch (err) { setError(err.message); }
    setSaving(false);
  }

  if (!open) return <button type="button" className="btn light new-cat-btn" onClick={() => setOpen(true)}>+ New Category</button>;
  return (
    <div className="new-cat">
      <div className="add-row">
        <input autoFocus maxLength="40" placeholder="Category name, such as Scarves" aria-label="New category name" value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault(); // add the category instead of saving the product
            add();
          }} />
        <select aria-label="Where the new category goes" value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">Main category</option>
          {categories.filter((c) => !c.parent).map((m) => <option key={m.id} value={m.id}>Sub category of {m.name}</option>)}
        </select>
      </div>
      <div className="add-row">
        <button type="button" className="btn" disabled={saving} onClick={add}>{saving ? "Adding…" : "Add Category"}</button>
        <button type="button" className="btn light" disabled={saving} onClick={() => { setOpen(false); setError(""); }}>Cancel</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="hint">You can add a photo for it later in the Categories tab.</p>
    </div>
  );
}

/** `product` is null when adding a new one. */
export default function ProductEditor({ product, categories, maxPhotos, maxPhotoBytes, onClose, onSaved, refresh }) {
  const [values, setValues] = useState(() => startValues(product));
  const [colours, setColours] = useState(product?.colours || []);
  const [colourText, setColourText] = useState("");
  const [photos, setPhotos] = useState(product?.photos || []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const field = (name) => ({ name, value: values[name], onChange: (e) => setValues({ ...values, [name]: e.target.value }) });
  const checkbox = (name) => ({ type: "checkbox", checked: values[name], onChange: (e) => setValues({ ...values, [name]: e.target.checked }) });
  const toggleTag = (tag) => setValues({
    ...values, tags: values.tags.includes(tag) ? values.tags.filter((t) => t !== tag) : [...values.tags, tag],
  });

  async function onUpload(e) {
    const files = [...e.target.files];
    e.target.value = "";
    setUploading(true);
    setError("");
    let count = photos.length;
    try {
      for (const file of files) {
        if (count >= maxPhotos) { toast(`You can add up to ${maxPhotos} photos`); break; }
        const { path } = await api("POST", "/upload", await shrinkPhoto(file, maxPhotoBytes));
        setPhotos((list) => [...list, path]);
        count++;
      }
    } catch (err) { setError(err.message); }
    setUploading(false);
  }

  async function onSubmit(e) {
    e.preventDefault();
    const { qty, sizes, showWas, was, ...rest } = values;
    const allColours = addColours(colours, colourText); // include a colour that was typed but not added yet
    setColours(allColours);
    setColourText("");
    const body = { ...rest, sizes: sizes.split(","), colours: allColours, photos, was: showWas ? was : "" };
    // Send the quantity only if it was changed, so a sale made meanwhile is kept.
    if (!product || qty !== String(product.qty ?? "")) body.qty = qty;
    setSaving(true);
    setError("");
    try {
      await api(product ? "PUT" : "POST", product ? `/products/${product.id}` : "/products", body);
      onSaved("Product saved");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!confirm(`Delete "${product.name}"? This can't be undone. To hide it instead, untick "Show in shop".`)) return;
    setSaving(true);
    try {
      await api("DELETE", `/products/${product.id}`);
      onSaved("Product deleted");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const busy = saving || uploading;
  return (
    <Dialog open onClose={onClose} closeOutside={false} id="editor" aria-labelledby="editorTitle">
      <form className="form" id="productForm" onSubmit={onSubmit}>
        <header>
          <h2 id="editorTitle">{product ? "Edit Product" : "Add Product"}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="two">
          <label>Item name <input {...field("name")} required maxLength="120" /></label>
          <label>Tag number <input {...field("tagNo")} maxLength="40" placeholder="20260801V" /></label>
          <label>Sizes, separated by commas <input {...field("sizes")} placeholder="S, M, L" /></label>
          <label>Price (CAD) <input {...field("price")} type="number" min="0.5" max="100000" step="0.01" placeholder="Contact for price" /></label>
          <label>Quantity in stock <input {...field("qty")} type="number" min="0" max="100000" step="1" placeholder="Not counted" /></label>
          <label>Shipping cost for each piece (CAD) <input {...field("shipping")} type="number" min="0" max="1000" step="0.01" placeholder="Use store delivery fee" /></label>
        </div>
        <p className="hint">
          Price empty: the shop shows “Contact us for price” and the item can't be added to the bag.
          Sizes empty: customers must type their preferred size and colour.
          Quantity covers all sizes and colours together, and goes down when an order is paid online.
          Enter 0 for sold out, or 0 shipping for free delivery.
        </p>
        <PriceDrop values={values} setValues={setValues} savedPrice={product?.price || 0} />
        <label>Description <textarea {...field("desc")} rows="3" maxLength="1000" /></label>
        <Colours colours={colours} setColours={setColours} text={colourText} setText={setColourText} />
        <fieldset>
          <legend>Categories</legend>
          <label className="check featured-check">
            <input type="checkbox" checked={values.tags.includes("featured")} onChange={() => toggleTag("featured")} />
            Featured (shown first in the shop)
          </label>
          <div className="cat-picks">
            {categories.filter((c) => !c.parent).map((main) => (
              <div key={main.id} className="cat-pick">
                <label className="check main-check">
                  <input type="checkbox" checked={values.tags.includes(main.id)} onChange={() => toggleTag(main.id)} />{main.name}
                </label>
                {categories.filter((c) => c.parent === main.id).map((sub) => (
                  <label key={sub.id} className="check">
                    <input type="checkbox" checked={values.tags.includes(sub.id)} onChange={() => toggleTag(sub.id)} />{sub.name}
                  </label>
                ))}
              </div>
            ))}
          </div>
          <p className="hint">Tick the sub category, such as Women › Business Wear. Tick only the main category if no sub category fits.</p>
          <NewCategory categories={categories} refresh={refresh}
            onAdded={(id) => setValues((v) => ({ ...v, tags: v.tags.includes(id) ? v.tags : [...v.tags, id] }))} />
        </fieldset>
        <Photos photos={photos} setPhotos={setPhotos} max={maxPhotos} uploading={uploading} onUpload={onUpload} />
        <div className="two">
          <label className="check"><input {...checkbox("inStock")} /> In stock</label>
          <label className="check"><input {...checkbox("visible")} /> Show in shop</label>
        </div>
        <p className="error" id="editorError" role="alert">{error}</p>
        <footer>
          {product && <button type="button" className="btn danger" disabled={busy} onClick={onDelete}>Delete</button>}
          <button className="btn" id="saveProduct" disabled={busy}>Save Product</button>
        </footer>
      </form>
    </Dialog>
  );
}
