import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import seed from "../data/archive.json";
import { catalog, localSearch, tokens, type Document, type Kind } from "./catalog";
import { tableNames, tables, validateArchive, type Archive, type Table } from "./schema";

const directory = path.join(process.cwd(), ".sonarium");
const file = path.join(directory, "archive.json");
let pool: Pool | undefined;
export function postgres() {
  if (!process.env.DATABASE_URL) return undefined;
  return pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 3, connectionTimeoutMillis: 5000 });
}

export const seedArchive = () => validateArchive(seed);

export async function archive(client: Pool | PoolClient | undefined = postgres()): Promise<Archive> {
  if (client) {
    const fields = tableNames.map(table => `'${table}', (SELECT coalesce(jsonb_agg(to_jsonb(t) - '_added' ORDER BY t._added), '[]'::jsonb) FROM sonarium.${table} t)`);
    const result = await client.query(`SELECT jsonb_build_object(${fields.join(", ")}) AS archive`);
    return validateArchive(result.rows[0].archive);
  }
  try {
    return validateArchive(JSON.parse(await readFile(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return seedArchive();
    throw error;
  }
}

export async function search(query: string, kind?: Kind): Promise<Document[]> {
  const pg = postgres();
  if (!pg) return localSearch(catalog(await archive()).documents(), query, kind);
  const result = await pg.query<Document>(
    `SELECT kind, id, title, subtitle, terms, primary_terms AS "primary"
     FROM sonarium.search_documents
     WHERE terms @> $1::text[] AND ($2::text IS NULL OR kind = $2)
     ORDER BY (SELECT count(*) FROM unnest($1::text[]) AS token WHERE token = ANY(primary_terms)) DESC, title, kind, id`,
    [tokens(query), kind ?? null],
  );
  return result.rows;
}

export async function syncSearch(client: PoolClient, db: Archive) {
  await client.query("DELETE FROM sonarium.search_documents");
  await client.query(`INSERT INTO sonarium.search_documents(kind, id, title, subtitle, terms, primary_terms)
    SELECT kind, id, title, subtitle, terms, primary_terms FROM jsonb_to_recordset($1::jsonb)
    AS d(kind text, id text, title text, subtitle text, terms text[], primary_terms text[])`,
  [JSON.stringify(catalog(db).documents().map(doc => ({ ...doc, primary_terms: doc.primary })))]);
}

export async function saveRow(client: PoolClient, table: Table, row: Record<string, unknown>) {
  const keys = Object.keys(tables[table].shape);
  const quoted = keys.map(key => `"${key}"`);
  const setters = quoted.slice(1).map(key => `${key} = excluded.${key}`);
  await client.query(`INSERT INTO sonarium.${table} (${quoted.join(", ")})
    VALUES (${keys.map((_, index) => `$${index + 1}`).join(", ")})
    ON CONFLICT (id) DO UPDATE SET ${setters.join(", ")}`,
  keys.map(key => row[key] ?? null));
}

function rows(db: Archive, table: Table) {
  return db[table] as unknown as Record<string, unknown>[];
}

export async function syncRows(client: PoolClient, before: Archive, after: Archive) {
  for (const table of [...tableNames].reverse()) {
    const next = new Set(rows(after, table).map(row => row.id));
    const removed = rows(before, table).filter(row => !next.has(row.id)).map(row => row.id);
    if (removed.length) await client.query(`DELETE FROM sonarium.${table} WHERE id = ANY($1::text[])`, [removed]);
  }
  for (const table of tableNames) {
    const previous = new Map(rows(before, table).map(row => [row.id, JSON.stringify(row)]));
    for (const row of rows(after, table)) {
      if (previous.get(row.id) !== JSON.stringify(row)) await saveRow(client, table, row);
    }
  }
  await syncSearch(client, after);
}

let writing = Promise.resolve();
export async function mutate(change: (db: Archive) => void) {
  const pg = postgres();
  if (pg) {
    const client = await pg.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(71691)");
      const before = await archive(client);
      const working = structuredClone(before);
      change(working);
      await syncRows(client, before, validateArchive(working));
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return;
  }
  if (process.env.VERCEL) throw new Error("Set DATABASE_URL to enable hosted archive editing.");
  const write = writing.then(async () => {
    const data = await archive(undefined);
    change(data);
    const validated = validateArchive(data);
    await mkdir(directory, { recursive: true });
    const temporary = path.join(directory, `archive-${randomUUID()}.json`);
    await writeFile(temporary, JSON.stringify(validated, null, 2), { mode: 0o600 });
    await rename(temporary, file);
  });
  writing = write.catch(() => undefined);
  await write;
}
