import { z } from "zod";

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/);
const label = z.string().trim().min(1).max(500);
const prose = z.string().trim().min(1).max(12000);
const url = z.url({ protocol: /^https?$/ }).max(2000);
const nullable = <T extends z.ZodType>(type: T) => type.nullish();
const positive = z.number().int().positive().max(2147483647);
const seconds = z.number().int().nonnegative().max(2147483647);
const status = z.enum(["verified", "unverified", "disputed"]);
export const date = z.string().regex(/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/).refine(value => {
  const full = (value + "-01-01").slice(0, 10);
  const parsed = new Date(full + "T00:00:00Z");
  return !value.startsWith("0000") && !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === full;
}, "Enter a valid year, year-month, or calendar date");
const sourced = { source_id: nullable(id) };

export const tables = {
  sources: z.strictObject({ id, title: label, url, publisher: nullable(label), accessed_on: nullable(date) }),
  artists: z.strictObject({ id, name: label, nationality: nullable(label), instrument: nullable(label), biography: nullable(prose), photo_url: nullable(url), photo_credit: nullable(label), website: nullable(url), streaming_url: nullable(url), featured: z.boolean(), ...sourced }),
  artist_aliases: z.strictObject({ id, artist_id: id, name: label, language: nullable(label) }),
  composers: z.strictObject({ id, name: label, aliases: nullable(label), ...sourced }),
  compositions: z.strictObject({ id, composer_id: id, title: label, catalog: nullable(label), musical_key: nullable(label), aliases: nullable(label), ...sourced }),
  composition_titles: z.strictObject({ id, composition_id: id, title: label, language: label }),
  movements: z.strictObject({ id, composition_id: id, position: positive, title: label }),
  venues: z.strictObject({ id, name: label, city: nullable(label), country: nullable(label), ...sourced }),
  orchestras: z.strictObject({ id, name: label, ...sourced }),
  concerts: z.strictObject({ id, title: label, event_date: nullable(date), venue_id: nullable(id), status: z.enum(["documented", "scheduled", "cancelled", "unverified"]), program_status: z.enum(["complete", "partial", "unknown"]), notes: nullable(prose), ...sourced }),
  concert_participants: z.strictObject({ id, concert_id: id, artist_id: nullable(id), orchestra_id: nullable(id), role: label }),
  concert_program_entries: z.strictObject({ id, concert_id: id, composition_id: nullable(id), movement_id: nullable(id), position: positive, encore: z.boolean(), as_listed: nullable(label), ...sourced }),
  performances: z.strictObject({ id, composition_id: id, program_entry_id: nullable(id), performed_on: nullable(date), verification: status, ...sourced }),
  performance_artists: z.strictObject({ id, performance_id: id, artist_id: id, role: label }),
  recordings: z.strictObject({ id, title: label, concert_id: nullable(id), recorded_on: nullable(date), published_on: nullable(date), setting: z.enum(["live", "studio", "unknown"]), medium: z.enum(["audio", "video", "unknown"]), coverage: z.enum(["complete", "partial", "unknown"]), duration_seconds: nullable(seconds), original_platform: nullable(label), verification: status, notes: nullable(prose), ...sourced }),
  recording_links: z.strictObject({ id, recording_id: id, title: label, url, availability: z.enum(["listed", "unavailable", "unknown"]), checked_on: nullable(date), ...sourced }),
  recording_segments: z.strictObject({ id, recording_id: id, performance_id: id, movement_id: nullable(id), start_seconds: nullable(seconds), end_seconds: nullable(seconds), ...sourced }),
  record_labels: z.strictObject({ id, name: label, website: nullable(url), ...sourced }),
  albums: z.strictObject({ id, title: label, label_id: nullable(id), released_on: nullable(date), cover_url: nullable(url), cover_credit: nullable(label), purchase_url: nullable(url), streaming_url: nullable(url), ...sourced }),
  album_artists: z.strictObject({ id, album_id: id, artist_id: id, role: label }),
  album_tracks: z.strictObject({ id, album_id: id, disc: positive, position: positive, title: label, recording_id: nullable(id), composition_id: nullable(id), movement_id: nullable(id), duration_seconds: nullable(seconds) }),
  verification_records: z.strictObject({ id, entity_table: label, entity_id: id, source_id: id, status, notes: nullable(prose), checked_on: date }),
  import_jobs: z.strictObject({ id, adapter: label, created_on: date, state: z.enum(["pending", "approved", "rejected"]), payload: z.strictObject({ changes: z.array(z.strictObject({ table: label, row: z.record(z.string(), z.unknown()) })).max(2000), evidence: z.array(z.strictObject({ key: label, url, title: label, notes: nullable(prose) })).max(2000) }), notes: nullable(prose) }),
};
export type Table = keyof typeof tables;
export type Row<T extends Table> = z.infer<(typeof tables)[T]>;
export type Archive = { [T in Table]: Row<T>[] };

export const tableNames = Object.keys(tables) as Table[];
export const isTable = (name: string): name is Table => Object.hasOwn(tables, name);

type Constraint = { refs?: Record<string, Table>; unique?: string[][] };
export const constraints: Partial<Record<Table, Constraint>> = {
  sources: { unique: [["url"]] },
  artist_aliases: { refs: { artist_id: "artists" }, unique: [["artist_id", "name"]] },
  compositions: { refs: { composer_id: "composers" }, unique: [["composer_id", "title", "catalog"]] },
  composition_titles: { refs: { composition_id: "compositions" }, unique: [["composition_id", "language", "title"]] },
  movements: { refs: { composition_id: "compositions" }, unique: [["composition_id", "position"]] },
  concerts: { refs: { venue_id: "venues" } },
  concert_participants: { refs: { concert_id: "concerts", artist_id: "artists", orchestra_id: "orchestras" }, unique: [["concert_id", "artist_id", "orchestra_id", "role"]] },
  concert_program_entries: { refs: { concert_id: "concerts", composition_id: "compositions", movement_id: "movements" }, unique: [["concert_id", "position"]] },
  performances: { refs: { composition_id: "compositions", program_entry_id: "concert_program_entries" }, unique: [["program_entry_id"]] },
  performance_artists: { refs: { performance_id: "performances", artist_id: "artists" }, unique: [["performance_id", "artist_id", "role"]] },
  recordings: { refs: { concert_id: "concerts" } },
  recording_links: { refs: { recording_id: "recordings" }, unique: [["recording_id", "url"]] },
  recording_segments: { refs: { recording_id: "recordings", performance_id: "performances", movement_id: "movements" } },
  albums: { refs: { label_id: "record_labels" } },
  album_artists: { refs: { album_id: "albums", artist_id: "artists" }, unique: [["album_id", "artist_id", "role"]] },
  album_tracks: { refs: { album_id: "albums", recording_id: "recordings", composition_id: "compositions", movement_id: "movements" }, unique: [["album_id", "disc", "position"]] },
  verification_records: { refs: { source_id: "sources" } },
};

export function references(table: Table): Partial<Record<string, Table>> {
  return { ...("source_id" in tables[table].shape ? { source_id: "sources" as const } : {}), ...constraints[table]?.refs };
}

export function validateArchive(input: unknown): Archive {
  const schema = z.strictObject(Object.fromEntries(tableNames.map(table => [table, z.array(tables[table])])) as { [T in Table]: z.ZodArray<(typeof tables)[T]> });
  const archive = schema.parse(input);
  const ids = Object.fromEntries(tableNames.map(table => [table, new Set(archive[table].map(row => row.id))]));
  for (const table of tableNames) {
    const rows = archive[table] as unknown as Record<string, unknown>[];
    for (const columns of [["id"], ...constraints[table]?.unique ?? []]) {
      const keys = new Set<string>();
      for (const row of rows) {
        const values = columns.map(column => row[column] ?? null);
        if (table === "performances" && columns[0] === "program_entry_id" && !values[0]) continue;
        const key = JSON.stringify(values);
        if (keys.has(key)) throw new Error(`Duplicate ${table} (${columns.join(", ")}) for ${row.id}`);
        keys.add(key);
      }
    }
    for (const row of rows) {
      for (const [field, target] of Object.entries(references(table))) {
        const value = row[field];
        if (target && typeof value === "string" && !ids[target].has(value)) throw new Error(`${table}/${row.id} refers to missing ${target}/${value}`);
      }
    }
  }
  for (const row of archive.concert_participants) {
    if (Boolean(row.artist_id) === Boolean(row.orchestra_id)) throw new Error(`Select one artist or orchestra for ${row.id}`);
  }
  for (const row of [...archive.concert_program_entries, ...archive.album_tracks]) {
    if (row.movement_id && archive.movements.find(movement => movement.id === row.movement_id)?.composition_id !== row.composition_id) throw new Error(`Movement must belong to the composition for ${row.id}`);
  }
  for (const row of archive.performances) {
    if (row.program_entry_id && archive.concert_program_entries.find(entry => entry.id === row.program_entry_id)?.composition_id !== row.composition_id) throw new Error(`Performance must match the listed composition for ${row.id}`);
  }
  for (const row of archive.recording_segments) {
    const recording = archive.recordings.find(item => item.id === row.recording_id);
    const performance = archive.performances.find(item => item.id === row.performance_id);
    if (row.movement_id && archive.movements.find(item => item.id === row.movement_id)?.composition_id !== performance?.composition_id) throw new Error(`Segment movement must match performance for ${row.id}`);
    if (row.end_seconds != null && (row.start_seconds == null || row.start_seconds >= row.end_seconds)) throw new Error(`Invalid segment interval for ${row.id}`);
    if (recording?.duration_seconds != null && (row.end_seconds ?? row.start_seconds ?? 0) > recording.duration_seconds) throw new Error(`Segment exceeds recording duration for ${row.id}`);
  }
  for (const row of archive.verification_records) {
    if (!isTable(row.entity_table) || !ids[row.entity_table].has(row.entity_id)) throw new Error(`Verification target is missing for ${row.id}`);
  }
  return archive;
}
