import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { subscribeCatalogUpdates } from "../shared/catalogSync.js";
import { toast } from "../shared/toast.jsx";
import { NO_SIZE, cleanCart, coloursOf, emailPriceQuestion, hasPrice, inBag, maxOf, photoOf, photoUrl, categoryTools } from "./catalogue.js";
import { bagLanded, flyToBag } from "./effects.js";

const CART_KEY = "bayandbloor-cart";
const WISHLIST_KEY = "bayandbloor-wishlist";

function load(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

const ShopContext = createContext(null);
export const useShop = () => useContext(ShopContext);

/** `products` is null if the list couldn't be loaded. Saved bags and wishlists are then left alone. */
export function ShopProvider({ products: initialProducts, categories: initialCategories, children }) {
  const [loaded, setLoaded] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const loadFailed = loaded === null;
  const products = useMemo(() => loaded || [], [loaded]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const cats = useMemo(() => categoryTools(categories), [categories]);

  const lastProductsJson = useRef(JSON.stringify(initialProducts));
  const lastCategoriesJson = useRef(JSON.stringify(initialCategories));
  const refreshing = useRef(false);

  const refreshCatalog = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch("/api/products", { cache: "no-store" }),
        fetch("/api/categories", { cache: "no-store" }),
      ]);
      if (prodRes.ok) {
        const nextProducts = await prodRes.json();
        const nextJson = JSON.stringify(nextProducts);
        if (nextJson !== lastProductsJson.current) {
          lastProductsJson.current = nextJson;
          setLoaded(nextProducts);
        }
      }
      if (catRes.ok) {
        const nextCategories = await catRes.json();
        const nextJson = JSON.stringify(nextCategories);
        if (nextJson !== lastCategoriesJson.current) {
          lastCategoriesJson.current = nextJson;
          setCategories(nextCategories);
        }
      }
    } catch { /* keep current catalog when offline */ } finally {
      refreshing.current = false;
    }
  }, []);

  useEffect(() => subscribeCatalogUpdates(refreshCatalog), [refreshCatalog]);

  const [cart, setCartState] = useState(() => cleanCart(load(CART_KEY), byId));
  const [wishlist, setWishlist] = useState(() => load(WISHLIST_KEY).filter((id) => byId.has(id)));
  const [flying, setFlying] = useState(0); // items on their way: the bag's number changes when they land
  const [search, setSearch] = useState({ filter: "featured", query: "" });
  const [quick, setQuick] = useState({ open: false, id: null, visit: 0 });
  const [config, setConfig] = useState({ payments: false, shipping: null, tax: false });

  // Always the newest bag, so several quick clicks are all counted.
  const latestCart = useRef(cart);
  const setCart = (next) => { latestCart.current = next; setCartState(next); };

  useEffect(() => { if (!loadFailed) save(CART_KEY, cart); }, [cart, loadFailed]);
  useEffect(() => { if (!loadFailed) save(WISHLIST_KEY, wishlist); }, [wishlist, loadFailed]);

  useEffect(() => {
    const request = new AbortController();
    fetch("/api/config", { signal: request.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data) setConfig(data); })
      .catch(() => {}); // orders by email still work
    return () => request.abort();
  }, []);

  function askPrice(p) {
    emailPriceQuestion(p);
    toast("Opening your email app. Press send there to ask us.");
  }

  function addToCart(p, { size = p.sizes[0] || NO_SIZE, colour = coloursOf(p)[0] || "", image, silent = false } = {}) {
    if (!hasPrice(p)) { askPrice(p); return false; }
    const bag = latestCart.current;
    if (inBag(bag, p.id) >= maxOf(p)) { toast(`You can add up to ${maxOf(p)} of this item`); return false; }
    const from = !silent && image?.getBoundingClientRect();
    const picture = image?.currentSrc || photoUrl(photoOf(p));
    setQuick((q) => ({ ...q, open: false })); // so the flight to the bag is visible

    const same = (line) => line.id === p.id && line.size === size && line.colour === colour;
    setCart(bag.some(same)
      ? bag.map((line) => (same(line) ? { ...line, qty: line.qty + 1 } : line))
      : [...bag, { id: p.id, size, colour, qty: 1 }]);
    if (silent) return true;
    setFlying((n) => n + 1);

    const flight = from ? flyToBag(from, picture) : Promise.resolve();
    flight.catch(() => {}).then(() => {
      setFlying((n) => n - 1);
      bagLanded();
      toast(`${p.name} added to your bag`);
    });
    return true;
  }

  function changeQty(index, step) {
    const bag = latestCart.current;
    const line = bag[index];
    const p = line && byId.get(line.id);
    if (!p) return;
    if (step > 0 && inBag(bag, p.id) >= maxOf(p)) { toast(`You can add up to ${maxOf(p)} of this item`); return; }
    setCart(bag.map((l, i) => (i === index ? { ...l, qty: l.qty + step } : l)).filter((l) => l.qty > 0));
  }

  function toggleWish(id) {
    const saved = wishlist.includes(id);
    setWishlist(saved ? wishlist.filter((x) => x !== id) : [...wishlist, id]);
    toast(saved ? "Removed from wishlist" : "Saved to wishlist");
  }

  function openProduct(id) {
    if (!byId.has(id)) { toast("Sorry, this item is no longer available"); return; }
    setQuick((q) => ({ open: true, id, visit: q.visit + 1 })); // a new visit starts with no options chosen
  }

  const shop = {
    products, byId, loadFailed, config, cats,
    cart, changeQty, addToCart, askPrice,
    removeLine: (index) => setCart(latestCart.current.filter((_, i) => i !== index)),
    clearCart: () => setCart([]),
    subtotal: cart.reduce((sum, line) => sum + byId.get(line.id).price * line.qty, 0),
    cartCount: Math.max(0, cart.reduce((n, line) => n + line.qty, 0) - flying),
    wishlist, toggleWish,
    ...search,
    setFilter: (filter) => setSearch({ filter, query: "" }),
    setQuery: (query) => setSearch({ filter: "all", query }),
    quick, openProduct, closeProduct: () => setQuick((q) => ({ ...q, open: false })),
  };
  return <ShopContext value={shop}>{children}</ShopContext>;
}

/** A link to the product list that also picks a collection. */
export function FilterLink({ filter, children, onClick, ...props }) {
  const { setFilter } = useShop();
  return <a href="#bestsellers" {...props} onClick={() => { setFilter(filter); onClick?.(); }}>{children}</a>;
}
