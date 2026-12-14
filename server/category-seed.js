// The first categories, and how the old flat collections map onto them.
// After the first start, categories are managed in the admin panel.

// parent "" makes a main category. Sub categories have a main category as parent.
const STARTER_CATEGORIES = [
  { id: "women", name: "Women", parent: "", photo: "images/products/473-1.jpg" },
  { id: "women-business", name: "Business Wear", parent: "women", photo: "images/products/468-1.jpg" },
  { id: "women-yoga", name: "Yoga Wear", parent: "women", photo: "images/products/560-7.jpg" },
  { id: "women-casual", name: "Casual Wear", parent: "women", photo: "images/products/beige-outfit-1.jpg" },
  { id: "women-ballroom", name: "Ballroom Dancing Costumes", parent: "women", photo: "images/site/cat-47.jpg" },
  { id: "men", name: "Men", parent: "", photo: "images/products/450-1.jpg" },
  { id: "men-business", name: "Business Wear", parent: "men", photo: "images/products/442-1.jpg" },
  { id: "men-batik", name: "Batik", parent: "men", photo: "images/site/cat-49.jpg" },
  { id: "men-casual", name: "Casual Wear", parent: "men", photo: "images/site/cat-46.jpg" },
];

/** Moves a product from the old flat collections (such as "men" and "business") to the new categories. */
function convertTags(tags) {
  const has = (t) => tags.includes(t);
  const women = has("women"), men = has("men");
  const out = new Set(has("featured") ? ["featured"] : []);
  const both = (style) => {
    if (women || !men) out.add(`women-${style}`);
    if (men || !women) out.add(`men-${style}`);
  };
  if (has("business")) both("business");
  if (has("casual")) both("casual");
  if (has("yoga")) out.add("women-yoga");
  if (has("ballroom")) out.add("women-ballroom");
  if (has("batik")) out.add("men-batik");
  // A product with no sub category stays in its main category.
  if (women && ![...out].some((t) => t.startsWith("women-"))) out.add("women");
  if (men && ![...out].some((t) => t.startsWith("men-"))) out.add("men");
  return [...out];
}

/** Offer buttons that pointed at an old collection. */
const OLD_COLLECTIONS = { business: "all", casual: "all", yoga: "women-yoga", ballroom: "women-ballroom", batik: "men-batik" };

module.exports = { STARTER_CATEGORIES, convertTags, OLD_COLLECTIONS };
