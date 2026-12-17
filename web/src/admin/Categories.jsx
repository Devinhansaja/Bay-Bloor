import { useState } from "react";
import Dialog from "../shared/Dialog.jsx";
import { cx, photoUrl } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { order as inOrder } from "./helpers.jsx";
import { shrinkPhoto } from "./shrinkPhoto.js";

/** How many products are in a category. A main category also counts its sub categories' products. */
function countProducts(products, ids) {
  return products.filter((p) => p.tags.some((t) => ids.includes(t))).length;
}

function CategoryEditor({ category, defaultParent = "", mains, maxPhotoBytes, onClose, onSaved, onSelectCategory, onAddSub }) {
  const currentMain = category ? mains.find((m) => m.id === category.id) : null;
  const subs = currentMain?.subs || [];
  const hasSubs = subs.length > 0;
  const parentOptions = mains.filter((m) => m.id !== category?.id);
  const [values, setValues] = useState({ name: category?.name || "", parent: category?.parent ?? defaultParent, photo: category?.photo || "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isSub = Boolean(values.parent);
  const selectedParent = isSub ? mains.find((m) => m.id === values.parent) : null;

  function setKind(sub) {
    if (sub) {
      if (!parentOptions.length) return;
      setValues((v) => ({ ...v, parent: v.parent || parentOptions[0].id }));
    } else {
      setValues((v) => ({ ...v, parent: "" }));
    }
  }

  async function onUpload(e) {
    const [file] = e.target.files;
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const { path } = await api("POST", "/upload", await shrinkPhoto(file, maxPhotoBytes));
      setValues((v) => ({ ...v, photo: path }));
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(category ? "PUT" : "POST", category ? `/categories/${category.id}` : "/categories", values);
      onSaved(category ? "Category saved" : "Category added");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${category.name}"? Its products stay in the shop, just not in this category. This can't be undone.`)) return;
    setBusy(true);
    try {
      await api("DELETE", `/categories/${category.id}`);
      onSaved("Category deleted");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} closeOutside={false} id="editor" aria-labelledby="categoryTitle">
      <form className="form" onSubmit={save}>
        <header>
          <h2 id="categoryTitle">{category ? "Edit Category" : "Add Category"}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <label>Name <input value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} required maxLength="40" placeholder="Evening Wear" /></label>
        <div className="field-group">
          <span className="field-label">Category Type</span>
          <div className="cat-type-toggle" role="tablist">
            <button type="button" role="tab" aria-selected={!isSub} className={cx(!isSub && "on")}
              onClick={() => setKind(false)}>Main Category</button>
            <button type="button" role="tab" aria-selected={isSub} className={cx(isSub && "on")}
              disabled={hasSubs || !parentOptions.length} onClick={() => setKind(true)}>Sub Category</button>
          </div>
        </div>
        {isSub && (
          <div className="field-group">
            <span className="field-label">Select Main Category</span>
            <div className="cat-pick-pills" role="radiogroup" aria-label="Select main category">
              {parentOptions.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={values.parent === m.id}
                  className={cx("cat-pill", values.parent === m.id && "on")}
                  onClick={() => setValues({ ...values, parent: m.id })}>
                  {m.name}
                </button>
              ))}
            </div>
            {selectedParent && (
              <p className="hint">
                {selectedParent.subs.length
                  ? `Existing under ${selectedParent.name}: ${selectedParent.subs.map((s) => s.name).join(", ")}`
                  : `No sub categories under ${selectedParent.name} yet.`}
              </p>
            )}
          </div>
        )}
        {category && !isSub && (
          <fieldset className="cat-selector">
            <legend>Sub Categories under {category.name} ({subs.length})</legend>
            {subs.length > 0 ? (
              <div className="cat-pick-pills">
                {subs.map((s) => (
                  <button key={s.id} type="button" className="cat-pill" onClick={() => onSelectCategory(s)}>
                    {s.name}
                  </button>
                ))}
              </div>
            ) : (
              <p className="hint">No sub categories under {category.name} yet.</p>
            )}
            <button type="button" className="btn light new-cat-btn" onClick={() => onAddSub(category.id)}>
              + Add Sub Category under {category.name}
            </button>
          </fieldset>
        )}
        {hasSubs && <p className="hint">This category has sub categories, so it stays a main category.</p>}
        <fieldset>
          <legend>Photo (optional)</legend>
          <p className="hint">Shown in the round category pictures and category cards. Without one, the shop uses a product photo.</p>
          {values.photo && (
            <div className="photos">
              <div className="photo">
                <img src={photoUrl(values.photo)} alt="" />
                <div><span /><button type="button" aria-label="Remove photo" onClick={() => setValues({ ...values, photo: "" })}>✕</button></div>
              </div>
            </div>
          )}
          <label className={cx("btn light upload", busy && "off")}>
            {values.photo ? "Change Photo" : "Upload Photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={onUpload} />
          </label>
        </fieldset>
        <p className="error" role="alert">{error}</p>
        <footer>
          {category && <button type="button" className="btn danger" disabled={busy} onClick={remove}>Delete</button>}
          <button className="btn" id="saveProduct" disabled={busy}>{category ? "Save" : "Add"}</button>
        </footer>
      </form>
    </Dialog>
  );
}

function Row({ category, count, first, last, onEdit, onMove, index }) {
  return (
    <div className={cx("cat-row", category.parent && "sub")} style={inOrder(index)}>
      {category.photo ? <img src={photoUrl(category.photo)} alt="" loading="lazy" /> : <i className="cat-row-icon" aria-hidden="true">🏷️</i>}
      <button className="cat-row-name" onClick={onEdit}>
        <b>{category.name}</b>
        <small>{category.parent ? "Sub category" : "Main category"} · {count} {count === 1 ? "product" : "products"}</small>
      </button>
      <span className="cat-row-move">
        <button aria-label={`Move ${category.name} up`} disabled={first} onClick={() => onMove(-1)}>↑</button>
        <button aria-label={`Move ${category.name} down`} disabled={last} onClick={() => onMove(1)}>↓</button>
      </span>
      <button className="btn light" onClick={onEdit}>Edit</button>
    </div>
  );
}

export default function Categories({ data, refresh }) {
  const [editing, setEditing] = useState(null); // { category }, where category is null for a new one
  const mains = data.categories.filter((c) => !c.parent).map((m) => ({ ...m, subs: data.categories.filter((c) => c.parent === m.id) }));

  async function done(message) {
    setEditing(null);
    try {
      await refresh();
      toast(message);
    } catch (err) { toast(err.message); }
  }

  async function move(category, step) {
    try {
      await api("PUT", `/categories/${category.id}/move`, { step });
      await refresh();
    } catch (err) { toast(err.message); }
  }

  let index = 0;
  return (
    <>
      <header>
        <h1>Categories</h1>
        <button className="btn" onClick={() => setEditing({ category: null })}>Add Category</button>
      </header>
      <p className="hint promo-hint">
        Main categories show in the shop menu. Sub categories show under them. Choose a product's categories in Products.
        The arrows change the order in the shop.
      </p>
      <div className="cat-tree">
        {mains.map((m, i) => (
          <div key={m.id} className="cat-group">
            <Row category={m} index={index++} count={countProducts(data.products, [m.id, ...m.subs.map((s) => s.id)])}
              first={i === 0} last={i === mains.length - 1} onEdit={() => setEditing({ category: m })} onMove={(step) => move(m, step)} />
            {m.subs.map((s, j) => (
              <Row key={s.id} category={s} index={index++} count={countProducts(data.products, [s.id])}
                first={j === 0} last={j === m.subs.length - 1} onEdit={() => setEditing({ category: s })} onMove={(step) => move(s, step)} />
            ))}
          </div>
        ))}
        {mains.length === 0 && <p className="empty">No categories yet. Add a main category first.</p>}
      </div>
      {editing && (
        <CategoryEditor
          key={`${editing.category?.id || "new"}-${editing.defaultParent || ""}`}
          category={editing.category}
          defaultParent={editing.defaultParent || ""}
          mains={mains}
          maxPhotoBytes={data.maxPhotoBytes}
          onClose={() => setEditing(null)}
          onSaved={done}
          onSelectCategory={(cat) => setEditing({ category: cat })}
          onAddSub={(parentId) => setEditing({ category: null, defaultParent: parentId })}
        />
      )}
    </>
  );
}
