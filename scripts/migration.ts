import { writeFileSync } from "node:fs";
import { z } from "zod";
import { constraints, references, tableNames, tables } from "../lib/schema";

const sql = ["CREATE SCHEMA IF NOT EXISTS sonarium;", "REVOKE ALL ON SCHEMA sonarium FROM PUBLIC;"];
for (const table of tableNames) {
  const refs = references(table);
  const cols = Object.entries(tables[table].shape).map(([key, field]) => {
    const isNullable = field instanceof z.ZodOptional;
    const base = isNullable ? field.unwrap() : field;
    const kind = base instanceof z.ZodNullable ? base.unwrap() : base;
    const type = kind instanceof z.ZodNumber ? "integer" : kind instanceof z.ZodBoolean ? "boolean" : kind instanceof z.ZodObject ? "jsonb" : "text";
    const target = refs[key];
    const enumeration = kind instanceof z.ZodEnum ? ` CHECK ("${key}" IN (${kind.options.map(value => `'${value}'`).join(", ")}))` : "";
    return `  "${key}" ${type}${key === "id" ? " PRIMARY KEY" : isNullable ? "" : " NOT NULL"}${target ? ` REFERENCES sonarium.${target}(id) DEFERRABLE INITIALLY DEFERRED` : ""}${enumeration}`;
  });
  cols.push("  _added bigint GENERATED ALWAYS AS IDENTITY");
  for (const columns of constraints[table]?.unique ?? []) {
    const nulls = table === "performances" ? "" : " NULLS NOT DISTINCT";
    cols.push(`  UNIQUE${nulls} (${columns.join(", ")})`);
  }
  if (table === "concert_participants") cols.push("  CHECK ((artist_id IS NULL) <> (orchestra_id IS NULL))");
  sql.push(`CREATE TABLE sonarium.${table} (\n${cols.join(",\n")}\n);`);
  for (const key of Object.keys(refs)) sql.push(`CREATE INDEX ON sonarium.${table} (${key});`);
}
sql.push(`CREATE TABLE sonarium.search_documents (
  kind text NOT NULL, id text NOT NULL, title text NOT NULL, subtitle text NOT NULL,
  terms text[] NOT NULL, primary_terms text[] NOT NULL, PRIMARY KEY (kind, id)
);
CREATE INDEX ON sonarium.search_documents USING gin (terms);
CREATE INDEX ON sonarium.concerts (event_date);
CREATE INDEX ON sonarium.recordings (published_on);
CREATE INDEX ON sonarium.verification_records (entity_table, entity_id);`);
writeFileSync("migrations/001_archive.sql", sql.join("\n\n") + "\n");
