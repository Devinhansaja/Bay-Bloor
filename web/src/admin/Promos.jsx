import { useState } from "react";
import Dialog from "../shared/Dialog.jsx";
import { cx, photoUrl } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { order as inOrder } from "./helpers.jsx";
import { shrinkPhoto } from "./shrinkPhoto.js";

const KINDS = [["offer", "Offer"], ["event", "Event"]];
const shortDate = (text) => new Date(`${text}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });

/** When it shows in the shop, worked out the same way as the server. */
function status(p, today) {
  if (!p.visible) return ["", "Hidden"];
  if (p.starts && p.starts > today) return ["warn", `Starts ${shortDate(p.starts)}`];
  if (p.ends && p.ends < today) return ["bad", "Ended"];
  return ["good", "Showing now"];
}

function dates(p) {
  if (p.starts && p.ends) return p.starts === p.ends ? shortDate(p.starts) : `${shortDate(p.starts)} – ${shortDate(p.ends)}`;
  if (p.starts) return `From ${shortDate(p.starts)}`;
  if (p.ends) return `Until ${shortDate(p.ends)}`;
  return "No end date";
}

const blank = { kind: "offer", title: "", details: "", starts: "", ends: "", photo: "", link: "", button: "", visible: true };

function PromoEditor({ promo, data, onClose, onSaved }) {
  const [values, setValues] = useState(() => ({ ...blank, ...promo }));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (name) => (e) => setValues({ ...values, [name]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const [linkType, linkTarget = ""] = values.link.split(":");
  const setLink = (type, target) => setValues({ ...values, link: type ? `${type}:${target}` : "" });

  async function onUpload(e) {
    const [file] = e.target.files;
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { path } = await api("POST", "/upload", await shrinkPhoto(file, data.maxPhotoBytes));
      setValues((v) => ({ ...v, photo: path }));
    } catch (err) { setError(err.message); }
    setUploading(false);
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api(promo ? "PUT" : "POST", promo ? `/promos/${promo.id}` : "/promos", values);
      onSaved(promo ? "Saved" : "Added");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${promo.title}"? This can't be undone. To hide it instead, untick "Show on the website".`)) return;
    setSaving(true);
    try {
      await api("DELETE", `/promos/${promo.id}`);
      onSaved("Deleted");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const busy = saving || uploading;
  return (
    <Dialog open onClose={onClose} closeOutside={false} id="editor" aria-labelledby="promoTitle">
      <form className="form" onSubmit={save}>
        <header>
          <h2 id="promoTitle">{promo ? "Edit Offer or Event" : "Add Offer or Event"}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <fieldset>
          <legend>Type</legend>
          <div className="tags">
            {KINDS.map(([kind, label]) => (
              <label key={kind} className="check">
                <input type="radio" name="kind" value={kind} checked={values.kind === kind} onChange={set("kind")} />{label}
              </label>
            ))}
          </div>
        </fieldset>
        <label>Title <input value={values.title} onChange={set("title")} required maxLength="80"
          placeholder={values.kind === "event" ? "Christmas Trunk Show" : "Holiday Sale"} /></label>
        <label>Details <textarea rows="3" maxLength="600" value={values.details} onChange={set("details")}
          placeholder={values.kind === "event" ? "Time, place and what's happening" : "What the offer is and any conditions"} /></label>
        <div className="two">
          <label>Show from <input type="date" value={values.starts} onChange={set("starts")} /></label>
          <label>Show until <input type="date" value={values.ends} min={values.starts || undefined} onChange={set("ends")} /></label>
        </div>
        <p className="hint">The shop shows it from the first day to the end of the last day, Toronto time. Leave a date empty for no limit.</p>

        <fieldset>
          <legend>Button</legend>
          <div className="two">
            <label>Goes to
              <select value={linkType} onChange={(e) => setLink(e.target.value, e.target.value === "collection" ? "all" : data.products[0]?.id || "")}>
                <option value="">No button</option>
                <option value="collection">A collection</option>
                <option value="product">A product</option>
              </select>
            </label>
            {linkType === "collection" && (
              <label>Collection
                <select value={linkTarget} onChange={(e) => setLink("collection", e.target.value)}>
                  <option value="all">All products</option>
                  <option value="featured">Featured</option>
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.parent ? `${data.categories.find((m) => m.id === c.parent)?.name} › ${c.name}` : c.name}</option>
                  ))}
                </select>
              </label>
            )}
            {linkType === "product" && (
              <label>Product
                <select value={linkTarget} onChange={(e) => setLink("product", e.target.value)}>
                  {data.products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.tagNo ? ` (#${p.tagNo})` : ""}</option>)}
                </select>
              </label>
            )}
          </div>
          {linkType && <label>Button text <input value={values.button} onChange={set("button")} maxLength="30" placeholder={linkType === "product" ? "View Item" : "Shop Now"} /></label>}
        </fieldset>

        <fieldset>
          <legend>Photo (optional)</legend>
          {values.photo && (
            <div className="photos">
              <div className="photo">
                <img src={photoUrl(values.photo)} alt="" />
                <div><span /><button type="button" aria-label="Remove photo" onClick={() => setValues({ ...values, photo: "" })}>✕</button></div>
              </div>
            </div>
          )}
          <label className={cx("btn light upload", busy && "off")}>
            {uploading ? "Uploading…" : values.photo ? "Change Photo" : "Upload Photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={onUpload} />
          </label>
        </fieldset>

        <label className="check"><input type="checkbox" checked={values.visible} onChange={set("visible")} /> Show on the website</label>
        <p className="error" role="alert">{error}</p>
        <footer>
          {promo && <button type="button" className="btn danger" disabled={busy} onClick={remove}>Delete</button>}
          <button className="btn" id="saveProduct" disabled={busy}>{promo ? "Save" : "Add"}</button>
        </footer>
      </form>
    </Dialog>
  );
}

export default function Promos({ data, refresh }) {
  const [editing, setEditing] = useState(null); // { promo }, where promo is null for a new one

  async function onSaved(message) {
    setEditing(null);
    try {
      await refresh();
      toast(message);
    } catch (err) { toast(err.message); }
  }

  return (
    <>
      <header>
        <h1>Offers &amp; Events</h1>
        <button className="btn" onClick={() => setEditing({ promo: null })}>Add Offer or Event</button>
      </header>
      <p className="hint promo-hint">
        These show in the shop on their dates. An offer here is an announcement: to change what customers pay, edit the product's price too.
      </p>
      <div className="promo-list">
        {data.promos.map((p, i) => {
          const [tone, label] = status(p, data.today);
          return (
            <button key={p.id} className={cx("item promo-item", !p.visible && "off")} style={inOrder(i)} onClick={() => setEditing({ promo: p })}>
              {p.photo ? <img src={photoUrl(p.photo)} alt="" loading="lazy" /> : <i className="promo-icon" aria-hidden="true">{p.kind === "event" ? "📅" : "🏷️"}</i>}
              <span>
                <small>{p.kind === "event" ? "Event" : "Offer"} · {dates(p)}</small>
                <b>{p.title}</b>
                <i className={cx("pill", tone)}>{label}</i>
              </span>
            </button>
          );
        })}
        {data.promos.length === 0 && <p className="empty">No offers or events yet. Add one to show it in the shop.</p>}
      </div>
      {editing && <PromoEditor promo={editing.promo} data={data} onClose={() => setEditing(null)} onSaved={onSaved} />}
    </>
  );
}
