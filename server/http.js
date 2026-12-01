// Small helpers shared by the API files.
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Stops the request with a message for the visitor unless `ok` is true. */
const need = (ok, message, status = 400) => { if (!ok) throw new HttpError(status, message); };

const TOO_LARGE = "That file or request is too large.";

module.exports = { HttpError, need, TOO_LARGE };
