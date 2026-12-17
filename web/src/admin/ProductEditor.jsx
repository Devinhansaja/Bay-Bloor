import { useRef, useState } from "react";
import Dialog from "../shared/Dialog.jsx";
import { cx, photoUrl } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { shrinkPhoto } from "./shrinkPhoto.js";

const without = (list, index) => list.filter((_, i) => i !== index);
const PRESET_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "One Size"];

const Req = () => <span className="req-tag" aria-label="required">* Required</span>;
const Opt = () => <span className="opt-tag">(Optional)</span>;

const startValues = (p) => ({
  name: p?.name || "",
  tagNo: p?.tagNo || "",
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

function addItems(list, text) {
  const result = [...list];
  for (const name of text.split(",").map((c) => c.trim()).filter(Boolean)) {
    if (!result.some((c) => c.toLowerCase() === name.toLowerCase())) result.push(name);
  }
  return result;
}

function Sizes({ sizes, setSizes, text, setText }) {
  const input = useRef(null);
  const has = (size) => sizes.some((s) => s.toLowerCase() === size.toLowerCase());
  const toggle = (size) => {
    if (has(size)) setSizes(sizes.filter((s) => s.toLowerCase() !== size.toLowerCase()));
    else setSizes([...sizes, size]);
  };
  const customSizes = sizes.filter((s) => !PRESET_SIZES.some((p) => p.toLowerCase() === s.toLowerCase()));
  const add = () => {
    setSizes(addItems(sizes, text));
    setText("");
  };

  return (
    <fieldset>
      <legend><span className="field-head">Sizes <Opt /></span></legend>
      <div className="size-picks" role="group" aria-label="Standard sizes">
        {PRESET_SIZES.map((size) => {
          const active = has(size);
          return (
            <button key={size} type="button" className={cx("size-pick", active && "on")} aria-pressed={active} onClick={() => toggle(size)}>
              {size}
            </button>
          );
        })}
      </div>
      {customSizes.length > 0 && (
        <div className="chips">
          {customSizes.map((size) => (
            <span key={size} className="chip">
              {size}
              <button type="button" aria-label={`Remove ${size}`} onClick={() => setSizes(sizes.filter((s) => s !== size))}>✕</button>
            </span>
          ))}
        </div>
      )}
      <div className="add-row">
        <input ref={input} maxLength="40" placeholder="Custom size (e.g. 42 or Waist 34&quot;)" aria-label="Custom size"
          value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }} />
        <button type="button" className="btn light" onClick={() => { add(); input.current.focus(); }}>Add Size</button>
      </div>
    </fieldset>
  );
}

function Colours({ colours, setColours, text, setText }) {
  const input = useRef(null);
  const add = () => {
    setColours(addItems(colours, text));
    setText("");
  };
  return (
    <fieldset>
      <legend><span className="field-head">Colours <Opt /></span></legend>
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
      <legend><span className="field-head">Photos: {photos.length} of {max} <Req /></span></legend>
      <p className="hint">At least 1 photo is required (up to {max}). Click ★ on a photo to make it the main photo. The main photo shows first in the shop.</p>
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
      <legend><span className="field-head">Price drop <Opt /></span></legend>
      {dropped && <p className="hint">The price is lower than before (CA$ {savedPrice.toFixed(2)}). Choose how the shop shows it.</p>}
      <label className="check"><input type="radio" name="priceDrop" checked={!values.showWas} onChange={() => choose(false)} /> Show the new price only</label>
      <label className="check"><input type="radio" name="priceDrop" checked={values.showWas} onChange={() => choose(true)} /> Show the old price crossed out, then the new price</label>
      {values.showWas && (
        <label>
          <span className="field-head">Old price (CAD) <Req /></span>
          <div className="prefix-input">
            <span>CA$</span>
            <input type="number" min="0.5" max="100000" step="0.01" required value={values.was}
              onChange={(e) => setValues((v) => ({ ...v, was: e.target.value }))} placeholder="Higher than the new price" />
          </div>
        </label>
      )}
      {values.showWas && Number(values.was) > price && price > 0 && (
        <p className="hint">The shop shows: <s>CA$ {Number(values.was).toFixed(2)}</s> <b>CA$ {price.toFixed(2)}</b></p>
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
function CategoryPicker({ categories, tags, setTags, refresh }) {
  const mains = categories.filter((c) => !c.parent).map((m) => ({
    ...m,
    subs: categories.filter((c) => c.parent === m.id),
  }));
  // Detect which main category is currently selected from existing product tags
  const initialMain = mains.find((m) => tags.includes(m.id) || m.subs.some((s) => tags.includes(s.id)))?.id || "";
  const [selectedMain, setSelectedMain] = useState(initialMain);
  const activeMain = mains.find((m) => m.id === selectedMain) || null;
  const featured = tags.includes("featured");

  function chooseMain(mainId) {
    setSelectedMain(mainId);
    // Keep "featured" and switch product category to this main category (preserving any of its subs if already chosen)
    const target = mains.find((m) => m.id === mainId);
    const keepSubs = target ? target.subs.map((s) => s.id).filter((id) => tags.includes(id)) : [];
    const next = [...(featured ? ["featured"] : []), ...(keepSubs.length ? keepSubs : [mainId])];
    setTags(next);
  }

  function toggleSub(subId) {
    if (!activeMain) return;
    const subIds = activeMain.subs.map((s) => s.id);
    const currentSubs = tags.filter((t) => subIds.includes(t));
    const nextSubs = currentSubs.includes(subId) ? currentSubs.filter((t) => t !== subId) : [...currentSubs, subId];
    // If at least one sub is selected, store those subs; if all subs unticked, keep the main category selected
    const next = [...(featured ? ["featured"] : []), ...(nextSubs.length ? nextSubs : [activeMain.id])];
    setTags(next);
  }

  function toggleFeatured() {
    setTags(featured ? tags.filter((t) => t !== "featured") : ["featured", ...tags]);
  }

  return (
    <fieldset className="cat-selector">
      <legend><span className="field-head">Categories <Req /></span></legend>
      <div className="field-group">
        <span className="field-label">1. Select Main Category</span>
        <div className="cat-pick-pills">
          {mains.map((m) => (
            <button key={m.id} type="button" className={cx("cat-pill", selectedMain === m.id && "on")}
              onClick={() => chooseMain(m.id)}>
              {m.name}
            </button>
          ))}
        </div>
      </div>

      {activeMain && activeMain.subs.length > 0 && (
        <div className="field-group">
          <span className="field-label">2. Select {activeMain.name} Category</span>
          <div className="cat-pick-pills">
            {activeMain.subs.map((s) => (
              <button key={s.id} type="button" className={cx("cat-pill", tags.includes(s.id) && "on")}
                onClick={() => toggleSub(s.id)}>
                {s.name}
              </button>
            ))}
          </div>
          <p className="hint">Pick one or more sub-categories under {activeMain.name} (leave unticked to place under general {activeMain.name}).</p>
        </div>
      )}

      <label className="check featured-check">
        <input type="checkbox" checked={featured} onChange={toggleFeatured} />
        Featured (shown first in the shop)
      </label>

      <NewCategory categories={categories} refresh={refresh}
        onAdded={(id) => {
          const added = categories.find((c) => c.id === id);
          if (added?.parent) setSelectedMain(added.parent);
          else if (!selectedMain) setSelectedMain(id);
          setTags(tags.includes(id) ? tags : [...tags, id]);
        }} />
    </fieldset>
  );
}

export default function ProductEditor({ product, categories, maxPhotos, maxPhotoBytes, onClose, onSaved, refresh }) {
  const [values, setValues] = useState(() => startValues(product));
  const [sizes, setSizes] = useState(product?.sizes || []);
  const [sizeText, setSizeText] = useState("");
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
    if (!values.tags.some((t) => t !== "featured")) {
      setError("Please select at least one category.");
      return;
    }
    const { qty, showWas, was, ...rest } = values;
    const allSizes = addItems(sizes, sizeText); // include a custom size typed but not added yet
    const allColours = addItems(colours, colourText); // include a colour typed but not added yet
    setSizes(allSizes);
    setSizeText("");
    setColours(allColours);
    setColourText("");
    const body = { ...rest, sizes: allSizes, colours: allColours, photos, was: showWas ? was : "" };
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
        <label>
          <span className="field-head">Item name <Req /></span>
          <input {...field("name")} required maxLength="120" />
        </label>
        <div className="two">
          <label>
            <span className="field-head">Price (CAD) <Req /></span>
            <div className="prefix-input">
              <span>CA$</span>
              <input {...field("price")} type="number" min="0.5" max="100000" step="0.01" required placeholder="0.00" />
            </div>
          </label>
          <label>
            <span className="field-head">Quantity in stock <Req /></span>
            <input {...field("qty")} type="number" min="0" max="100000" step="1" required placeholder="e.g. 10" />
          </label>
          <label>
            <span className="field-head">Shipping cost per piece (CAD) <Opt /></span>
            <div className="prefix-input">
              <span>CA$</span>
              <input {...field("shipping")} type="number" min="0" max="1000" step="0.01" placeholder="Use store delivery fee" />
            </div>
          </label>
          <label>
            <span className="field-head">Tag number <Opt /></span>
            <input {...field("tagNo")} maxLength="40" placeholder="20260801V" />
          </label>
        </div>
        <Sizes sizes={sizes} setSizes={setSizes} text={sizeText} setText={setSizeText} />
        <p className="hint">
          Sizes empty: customers must type their preferred size and colour.
          Quantity covers all sizes and colours together, and goes down when an order is paid online.
          Enter 0 for sold out, or 0 shipping for free delivery.
        </p>
        <PriceDrop values={values} setValues={setValues} savedPrice={product?.price || 0} />
        <label>
          <span className="field-head">Description <Opt /></span>
          <textarea {...field("desc")} rows="3" maxLength="1000" />
        </label>
        <Colours colours={colours} setColours={setColours} text={colourText} setText={setColourText} />
        <CategoryPicker categories={categories} tags={values.tags}
          setTags={(tags) => setValues((v) => ({ ...v, tags }))} refresh={refresh} />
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
