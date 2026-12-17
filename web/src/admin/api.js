import { notifyCatalogUpdated } from "../shared/catalogSync.js";

let signedOut = () => {};
/** Called when the server says the admin is no longer signed in. */
export function onSignedOut(action) {
  signedOut = action;
  return () => { signedOut = () => {}; };
}

export async function api(method, route, body) {
  const options = { method };
  if (body instanceof Blob) options.body = body;
  else if (body) Object.assign(options, { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  let r;
  try { r = await fetch(`/api/admin${route}`, options); } catch { throw new Error("Can't reach the store server. Is it running?"); }
  const result = await r.json().catch(() => ({}));
  if (r.status === 401 && route !== "/login") signedOut();
  if (!r.ok) throw new Error(result.error || "Something went wrong.");
  if (method !== "GET" && /^\/(products|categories)(\/|$)/.test(route)) notifyCatalogUpdated();
  return result;
}
