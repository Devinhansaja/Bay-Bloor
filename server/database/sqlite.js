// The database on this computer: one SQLite file. It has the same functions as postgres.js.
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");

function open(folder) {
  fs.mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(path.join(folder, "store.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000;");

  const direct = {
    one: async (sql, ...values) => db.prepare(sql).get(...values) ?? null,
    all: async (sql, ...values) => db.prepare(sql).all(...values),
    run: async (sql, ...values) => Number(db.prepare(sql).run(...values).changes), // how many rows changed
  };

  // There is one connection, so other requests wait while a transaction is open.
  let queue = Promise.resolve();
  const inTurn = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };

  return {
    one: (...args) => inTurn(() => direct.one(...args)),
    all: (...args) => inTurn(() => direct.all(...args)),
    run: (...args) => inTurn(() => direct.run(...args)),
    /** Saves all the changes or none. Inside `work`, use only the functions it is given. */
    transaction: (work) => inTurn(async () => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(direct);
        db.exec("COMMIT");
        return result;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }),
  };
}

module.exports = { open };
