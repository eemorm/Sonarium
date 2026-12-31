import { readFile } from "node:fs/promises";
import { archive, postgres, seedArchive, syncRows } from "../lib/store";

async function main() {
  const pool = postgres();
  if (!pool) throw new Error("Set DATABASE_URL in .env.local.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(71691)");
    await client.query("CREATE SCHEMA IF NOT EXISTS sonarium; CREATE TABLE IF NOT EXISTS sonarium.migrations (version text PRIMARY KEY)");
    const version = "001_archive";
    const installed = await client.query("SELECT version FROM sonarium.migrations WHERE version = $1", [version]);
    if (!installed.rowCount) {
      await client.query(await readFile(`migrations/${version}.sql`, "utf8"));
      await client.query("INSERT INTO sonarium.migrations(version) VALUES ($1)", [version]);
      if (!process.argv.includes("--empty")) await syncRows(client, await archive(client), seedArchive());
    }
    await client.query("COMMIT");
    console.log("Sonarium PostgreSQL schema is ready.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
