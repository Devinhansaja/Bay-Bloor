import { useRef, useState } from "react";
import Dialog from "../shared/Dialog.jsx";
import { cx } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";

const MAX_FILE = 8 * 1024 * 1024;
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
      <p className="hint">Up to {max} photos. The first one is the main photo.</p>
      <div className="photos">
        {photos.map((photo, i) => (
          <div key={photo} className="photo">
            <img src={`/${photo}`} alt={`Photo ${i + 1}`} />
            <div>
              {i === 0
                ? <span>Main</span>
                : <button type="button" onClick={() => setPhotos([photo, ...without(photos, i)])}>Make main</button>}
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

/** `product` is null when adding a new one. */
export default function ProductEditor({ product, categories, maxPhotos, onClose, onSaved }) {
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
        if (file.size > MAX_FILE) { toast(`${file.name} is larger than 8 MB`); continue; }
        const { path } = await api("POST", "/upload", file);
        setPhotos((list) => [...list, path]);
        count++;
      }
    } catch (err) { setError(err.message); }
    setUploading(false);
  }

  async function onSubmit(e) {
    e.preventDefault();
    const { qty, sizes, ...rest } = values;
    const allColours = addColours(colours, colourText); // include a colour that was typed but not added yet
    setColours(allColours);
    setColourText("");
    const body = { ...rest, sizes: sizes.split(","), colours: allColours, photos };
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
        <label>Description <textarea {...field("desc")} rows="3" maxLength="1000" /></label>
        <Colours colours={colours} setColours={setColours} text={colourText} setText={setColourText} />
        <fieldset>
          <legend>Show in</legend>
          <div className="tags">
            {categories.map((tag) => (
              <label key={tag} className="check">
                <input type="checkbox" checked={values.tags.includes(tag)} onChange={() => toggleTag(tag)} />{tag}
              </label>
            ))}
          </div>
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
