// Runs the API on Vercel. api/index.mjs uses this file. app.js is the server for this computer.
process.env.STORE_CLOUD = "1"; // must come before the other files are loaded
const { handleApi } = require("./api.js");
const { HttpError, TOO_LARGE } = require("./http.js");

async function readBody(request, limit) {
  if (Number(request.headers.get("content-length")) > limit) throw new HttpError(413, TOO_LARGE);
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > limit) throw new HttpError(413, TOO_LARGE);
  return bytes;
}

async function answer(request) {
  const url = new URL(request.url);
  // vercel.json sends every /api/... address to one function and adds the rest of the address as "route".
  // It's only needed if Vercel doesn't keep the original address.
  let route = url.pathname.replace(/\/+$/, "");
  if (route === "/api" || route === "/api/index") route = `/api/${url.searchParams.get("route") || ""}`;

  const host = request.headers.get("host");
  const { status, headers, body } = await handleApi({
    method: request.method, route, query: url.searchParams,
    header: (name) => request.headers.get(name) ?? undefined,
    readBody: (limit) => readBody(request, limit),
    // Vercel sets this header itself, so visitors can't fake it.
    ip: request.headers.get("x-real-ip") || (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim(),
    https: true,
    // Vercel only sends this site's own addresses here, so the page and this request must share the same one.
    isOwnSite: (origin) => Boolean(host) && origin === `https://${host}`,
  });
  return new Response(request.method === "HEAD" ? null : body, { status, headers });
}

module.exports = { fetch: answer };
