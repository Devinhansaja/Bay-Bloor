import { useState } from "react";
import Dialog from "../shared/Dialog.jsx";
import { cx, photoUrl } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { order as inOrder } from "./helpers.jsx";
import { shrinkPhoto } from "./shrinkPhoto.js";

const blank = { photo: "", title: "", details: "", visible: true };

function GalleryEditor({ item, maxPhotoBytes, onClose, onSaved }) {
  const [values, setValues] = useState(() => ({ ...blank, ...item }));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (name) => (e) => setValues({ ...values, [name]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  async function onUpload(e) {
    const [file] = e.target.files;
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { path } = await api("POST", "/upload", await shrinkPhoto(file, maxPhotoBytes));
      setValues((v) => ({ ...v, photo: path }));
    } catch (err) { setError(err.message); }
    setUploading(false);
  }

  async function save(e) {
    e.preventDefault();
    if (!values.photo) { setError("Please upload a photo."); return; }
    setSaving(true);
    setError("");
    try {
      await api(item ? "PUT" : "POST", item ? `/gallery/${item.id}` : "/gallery", values);
      onSaved(item ? "Saved" : "Added to the gallery");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm("Delete this gallery photo? This can't be undone. To hide it instead, untick \"Show on the website\".")) return;
    setSaving(true);
    try {
      await api("DELETE", `/gallery/${item.id}`);
      onSaved("Deleted");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const busy = saving || uploading;
  return (
    <Dialog open onClose={onClose} closeOutside={false} id="editor" aria-labelledby="galleryTitle">
      <form className="form" onSubmit={save}>
        <header>
          <h2 id="galleryTitle">{item ? "Edit Gallery Photo" : "Add Gallery Photo"}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <fieldset>
          <legend>Photo</legend>
          {values.photo && (
            <div className="photos">
              <div className="photo gallery-photo"><img src={photoUrl(values.photo)} alt="" /></div>
            </div>
          )}
          <label className={cx("btn light upload", busy && "off")}>
            {uploading ? "Uploading…" : values.photo ? "Change Photo" : "Upload Photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={onUpload} />
          </label>
        </fieldset>
        <label>Title (optional) <input value={values.title} onChange={set("title")} maxLength="80" placeholder="Fall Fashion Show 2026" /></label>
        <label>Words under the title (optional) <textarea rows="2" maxLength="300" value={values.details} onChange={set("details")} /></label>
        <label className="check"><input type="checkbox" checked={values.visible} onChange={set("visible")} /> Show on the website</label>
        <p className="error" role="alert">{error}</p>
        <footer>
          {item && <button type="button" className="btn danger" disabled={busy} onClick={remove}>Delete</button>}
          <button className="btn" disabled={busy}>{item ? "Save" : "Add"}</button>
        </footer>
      </form>
    </Dialog>
  );
}

/** Photos that show on the home page slideshow and the Gallery page. They can't be bought. */
export default function Gallery({ data, refresh }) {
  const [editing, setEditing] = useState(null); // { item }, where item is null for a new one
  const list = data.gallery;

  async function done(message) {
    setEditing(null);
    try {
      await refresh();
      toast(message);
    } catch (err) { toast(err.message); }
  }

  async function move(item, step) {
    try {
      await api("PUT", `/gallery/${item.id}/move`, { step });
      await refresh();
    } catch (err) { toast(err.message); }
  }

  return (
    <>
      <header>
        <h1>Gallery</h1>
        <button className="btn" onClick={() => setEditing({ item: null })}>Add Photo</button>
      </header>
      <p className="hint promo-hint">
        Your own designs, for display only. They show on the home page as "Our Own Designs" and on their own page,
        marked as not for sale. The arrows change the order.
      </p>
      <div className="cat-tree">
        {list.map((g, i) => (
          <div key={g.id} className={cx("cat-row gallery-row", !g.visible && "off")} style={inOrder(i)}>
            <img src={photoUrl(g.photo)} alt="" loading="lazy" />
            <button className="cat-row-name" onClick={() => setEditing({ item: g })}>
              <b>{g.title || "No title"}</b>
              <small>{g.visible ? "Showing" : "Hidden"}{g.details && ` · ${g.details}`}</small>
            </button>
            <span className="cat-row-move">
              <button aria-label="Move up" disabled={i === 0} onClick={() => move(g, -1)}>↑</button>
              <button aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(g, 1)}>↓</button>
            </span>
            <button className="btn light" onClick={() => setEditing({ item: g })}>Edit</button>
          </div>
        ))}
        {list.length === 0 && <p className="empty">No gallery photos yet. Add one to start the home page slideshow.</p>}
      </div>
      {editing && <GalleryEditor item={editing.item} maxPhotoBytes={data.maxPhotoBytes} onClose={() => setEditing(null)} onSaved={done} />}
    </>
  );
}
