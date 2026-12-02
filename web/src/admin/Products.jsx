import { useState } from "react";
import { cx, money, photoUrl } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { order as inOrder } from "./helpers.jsx";
import ProductEditor from "./ProductEditor.jsx";

function Stock({ product: p }) {
  if (!p.inStock || p.qty === 0) return <><br /><i className="pill bad">Sold out</i></>;
  return p.qty !== null && <><br /><i className="pill">Qty: {p.qty}</i></>;
}

export default function Products({ data, refresh }) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // { product }, where product is null for a new one
  const q = search.trim().toLowerCase();
  const list = data.products.filter((p) => `${p.name} #${p.tagNo}`.toLowerCase().includes(q));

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
        <h1>Products</h1>
        <button className="btn" onClick={() => setEditing({ product: null })}>Add Product</button>
      </header>
      <div className="filters">
        <input type="search" placeholder="Search name or tag number" aria-label="Search products"
          value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="grid">
        {list.map((p, i) => (
          <button key={p.id} className={cx("item", !p.visible && "off")} style={inOrder(i)} onClick={() => setEditing({ product: p })}>
            <img src={photoUrl(p.photos[0])} alt="" loading="lazy" />
            <span>
              <b>{p.name}</b>
              {p.tagNo && <small>#{p.tagNo}</small>}
              {p.price ? money(p.price) : "Contact for price"}
              {!p.visible && <><br /><i className="pill">Hidden</i></>}
              <Stock product={p} />
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="empty">No products found.</p>}
      </div>
      {editing && (
        <ProductEditor product={editing.product} categories={data.categories} maxPhotos={data.maxPhotos} maxPhotoBytes={data.maxPhotoBytes}
          onClose={() => setEditing(null)} onSaved={onSaved} refresh={refresh} />
      )}
    </>
  );
}
