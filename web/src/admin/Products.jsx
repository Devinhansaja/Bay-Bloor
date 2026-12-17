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
  const [mainFilter, setMainFilter] = useState("all"); // "all" | "featured" | mainCategory.id
  const [subFilter, setSubFilter] = useState("all"); // "all" | subCategory.id
  const [editing, setEditing] = useState(null); // { product }, where product is null for a new one

  const mains = data.categories.filter((c) => !c.parent).map((m) => ({
    ...m,
    subs: data.categories.filter((c) => c.parent === m.id),
  }));
  const activeMain = mains.find((m) => m.id === mainFilter) || null;
  const catName = new Map(data.categories.map((c) => [c.id, c.name]));

  const inCategory = (p, mainId, subId) => {
    if (mainId === "all") return true;
    if (mainId === "featured") return p.tags.includes("featured");
    if (subId !== "all") return p.tags.includes(subId);
    const m = mains.find((x) => x.id === mainId);
    const ids = m ? [m.id, ...m.subs.map((s) => s.id)] : [mainId];
    return p.tags.some((t) => ids.includes(t));
  };

  const countFor = (mainId, subId = "all") => data.products.filter((p) => inCategory(p, mainId, subId)).length;

  const q = search.trim().toLowerCase();
  const list = data.products.filter((p) =>
    inCategory(p, mainFilter, subFilter)
    && (!q || `${p.name} #${p.tagNo}`.toLowerCase().includes(q)),
  );

  function pickMain(id) {
    setMainFilter(id);
    setSubFilter("all");
  }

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
      <div className="cat-filter-bar" role="region" aria-label="Filter products by category">
        <div className="cat-filter-row">
          <button type="button" className={cx("cat-pill", mainFilter === "all" && "on")} onClick={() => pickMain("all")}>
            All <span>{data.products.length}</span>
          </button>
          <button type="button" className={cx("cat-pill", mainFilter === "featured" && "on")} onClick={() => pickMain("featured")}>
            Featured <span>{countFor("featured")}</span>
          </button>
          {mains.map((m) => (
            <button key={m.id} type="button" className={cx("cat-pill", mainFilter === m.id && "on")} onClick={() => pickMain(m.id)}>
              {m.name} <span>{countFor(m.id)}</span>
            </button>
          ))}
        </div>
        {activeMain && activeMain.subs.length > 0 && (
          <div className="cat-filter-row sub">
            <button type="button" className={cx("cat-pill", subFilter === "all" && "on")} onClick={() => setSubFilter("all")}>
              All {activeMain.name} <span>{countFor(activeMain.id)}</span>
            </button>
            {activeMain.subs.map((s) => (
              <button key={s.id} type="button" className={cx("cat-pill", subFilter === s.id && "on")} onClick={() => setSubFilter(s.id)}>
                {s.name} <span>{countFor(activeMain.id, s.id)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="grid">
        {list.map((p, i) => {
          const labels = p.tags.filter((t) => t !== "featured" && catName.has(t)).map((t) => catName.get(t));
          return (
            <button key={p.id} className={cx("item", !p.visible && "off")} style={inOrder(i)} onClick={() => setEditing({ product: p })}>
              <img src={photoUrl(p.photos[0])} alt="" loading="lazy" />
              <span>
                <b>{p.name}</b>
                {labels.length > 0 && <small className="item-cats">{labels.join(" · ")}</small>}
                {p.tagNo && <small>#{p.tagNo}</small>}
                {p.price ? money(p.price) : "No price set"}
                {!p.visible && <><br /><i className="pill">Hidden</i></>}
                <Stock product={p} />
              </span>
            </button>
          );
        })}
        {list.length === 0 && <p className="empty">No products found in this category.</p>}
      </div>
      {editing && (
        <ProductEditor product={editing.product} categories={data.categories} maxPhotos={data.maxPhotos} maxPhotoBytes={data.maxPhotoBytes}
          onClose={() => setEditing(null)} onSaved={onSaved} refresh={refresh} />
      )}
    </>
  );
}
