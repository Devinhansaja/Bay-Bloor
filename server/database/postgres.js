// The online database: Postgres, such as Neon. It has the same functions as sqlite.js.
const { Pool, types } = require("pg");
const { attachDatabasePool } = require("@vercel/functions");

types.setTypeParser(types.builtins.INT8, Number); // counts, totals and times are far below the safe limit

// Always encrypt the connection and check the server's certificate, except for a database on this computer.
function secure(address) {
  const url = new URL(address);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) url.searchParams.set("sslmode", "verify-full");
  return url.href;
}

// The SQL is written with ? for each value. Postgres uses $1, $2 and so on.
function numbered(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

const functionsFor = (client) => ({
  one: async (sql, ...values) => (await client.query(numbered(sql), values)).rows[0] ?? null,
  all: async (sql, ...values) => (await client.query(numbered(sql), values)).rows,
  run: async (sql, ...values) => (await client.query(numbered(sql), values)).rowCount, // how many rows changed
});

function open(address) {
  const pool = new Pool({ connectionString: secure(address), max: 2, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 });
  pool.on("error", (e) => console.error(`Database connection lost: ${e.message}`));
  attachDatabasePool(pool); // closes unused connections before Vercel pauses the function

  return {
    ...functionsFor(pool),
    /** Saves all the changes or none. Inside `work`, use only the functions it is given. */
    async transaction(work) {
      const client = await pool.connect();
      let broken;
      try {
        await client.query("BEGIN");
        const result = await work(functionsFor(client));
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK").catch((error) => { broken = error; });
        throw e;
      } finally {
        client.release(broken); // a broken connection is closed, not reused
      }
    },
  };
}

module.exports = { open };
