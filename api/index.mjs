// Vercel runs this for every /api/... address. See vercel.json and server/cloud.js
import cloud from "../server/cloud.js";

export default { fetch: (request) => cloud.fetch(request) };
