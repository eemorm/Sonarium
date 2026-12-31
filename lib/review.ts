import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { z } from "zod";
import { tokens } from "./catalog";
import { isTable, tables, type Archive, type Row, type Table } from "./schema";

export type Job = Row<"import_jobs">;
export type Change = Job["payload"]["changes"][number];
export const titleOf = (row: Record<string, unknown>) => String(row.name ?? row.title ?? row.id);

export function tableRows(db: Archive, table: Table) {
  return db[table] as unknown as Record<string, unknown>[];
}
export const editable = (table: string): table is Exclude<Table, "import_jobs"> => isTable(table) && table !== "import_jobs";

export function candidates(db: Archive, change: Change) {
  if (!editable(change.table)) return [];
  const comparable = change.row.name ?? change.row.title ?? change.row.url;
  return tableRows(db, change.table).filter(row =>
    row.id === change.row.id || (!!comparable && tokens(String(comparable)).join(" ") === tokens(String(row.name ?? row.title ?? row.url ?? "")).join(" ")));
}
export function applyJob(db: Archive, id: string, decision: "approved" | "rejected", notes?: string) {
  const job = db.import_jobs.find(job => job.id === id);
  if (!job || job.state !== "pending") throw new Error("Only pending jobs can be reviewed.");
  if (decision === "approved") {
    for (const change of job.payload.changes) {
      if (!editable(change.table)) throw new Error("This import contains an unsupported table.");
      const row = tables[change.table].parse(change.row);
      if (tableRows(db, change.table).some(existing => existing.id === row.id)) {
        throw new Error(`Duplicate ID: ${change.table}/${row.id}. Revise the proposal or edit the existing record directly.`);
      }
      tableRows(db, change.table).push(row);
    }
  }
  job.state = decision;
  job.notes = notes || job.notes;
}

export function columns(table: Table) {
  return Object.entries(tables[table].shape).map(([name, field]) => {
    const optional = field instanceof z.ZodOptional;
    const base = optional ? field.unwrap() : field;
    const type = base instanceof z.ZodNullable ? base.unwrap() : base;
    return { name, optional, type };
  });
}

function convert(raw: string, type: z.ZodType, optional: boolean) {
  if (raw === "" && optional) return null;
  if (type instanceof z.ZodNumber) return raw.trim() === "" ? undefined : Number(raw);
  if (type instanceof z.ZodBoolean) return raw === "true" ? true : raw === "false" ? false : raw;
  if (type instanceof z.ZodObject) return JSON.parse(raw);
  return raw;
}
export function readForm(table: Table, fields: FormData) {
  return tables[table].parse(Object.fromEntries(columns(table).map(({ name, type, optional }) =>
    [name, convert(String(fields.get(`field-${name}`) ?? ""), type, optional)])));
}
export function fromCsv(table: Exclude<Table, "import_jobs">, csv: string): Change[] {
  const fields = columns(table);
  const input: Record<string, string>[] = parse(csv, {
    bom: true, skip_empty_lines: true, max_record_size: 25000,
    columns: (header: string[]) => {
      if (!header.includes("id") || new Set(header).size !== header.length || header.some(key => !fields.some(field => field.name === key))) throw new Error("CSV header must include id and may only use fields from the selected table.");
      return header;
    },
  });
  return input.map(row => ({
    table,
    row: tables[table].parse(Object.fromEntries(fields.filter(({ name }) => Object.hasOwn(row, name)).map(({ name, type, optional }) => {
      const value = row[name];
      return [name, convert(/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value, type, optional)];
    }))),
  }));
}
export function toCsv(table: Exclude<Table, "import_jobs">, db: Archive) {
  return stringify(tableRows(db, table), { header: true, columns: columns(table).map(field => field.name), escape_formulas: true, cast: { boolean: value => String(value) } });
}
