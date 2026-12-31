import assert from "node:assert/strict";
import test from "node:test";
import { catalog, duration, formatDate, localSearch } from "../lib/catalog";
import { applyJob, fromCsv, toCsv } from "../lib/review";
import { date, validateArchive } from "../lib/schema";
import { seedArchive } from "../lib/store";

test("seed links performances to separate audio, video, webcast, and album tracks", () => {
  const db = seedArchive();
  const model = catalog(db);
  assert.equal(model.program("carnegie-debut-2024").filter(item => item.encore).length, 4);
  assert.equal(model.program("cliburn-final-2022").length, 3);
  assert.equal(model.forPerformance("final-3").length, 3);
  assert.equal(model.releases("lim-rach-3-audio")[0].id, "rach-3-decca");
  assert.equal(model.tracks("chopin-etudes-decca").length, 24);
  assert.equal(duration(model.segments("cliburn-final-webcast").find(item => item.performance_id === "final-3")?.start_seconds), "1:41:11");
});

test("search joins artist aliases, work and venue metadata", () => {
  const docs = catalog(seedArchive()).documents();
  for (const query of ["Yunchan Lim Rachmaninoff 3", "임윤찬 Rachmaninov 30", "Lim Yun-chan Rach 3 live"]) {
    assert(localSearch(docs, query, "recordings").some(doc => doc.id === "lim-rach-3-audio"));
  }
  assert.deepEqual(localSearch(docs, "Carnegie Chopin encores", "concerts").map(doc => doc.id), ["carnegie-debut-2024"]);
  assert.equal(localSearch(docs, "chopin etudes", "albums")[0].id, "chopin-etudes-decca");
  assert.deepEqual(localSearch(docs, "no such record xyz"), []);
});

test("historical precision is preserved and invalid dates are rejected", () => {
  assert.equal(formatDate(date.parse("1955")), "1955");
  assert.equal(formatDate(date.parse("2022-06")), "Jun 2022");
  assert(!date.safeParse("2022-02-29").success);
  assert(date.safeParse("2000-02-29").success);
});

test("archive validation rejects orphans, duplicate program positions and invalid movement associations", () => {
  const db = seedArchive();
  db.artists = db.artists.filter(artist => artist.id !== "yunchan-lim");
  assert.throws(() => validateArchive(db), /missing artists/);
  const other = seedArchive();
  other.concert_program_entries[1].position = 1;
  assert.throws(() => validateArchive(other), /Duplicate concert_program_entries/);
  const mismatched = seedArchive();
  mismatched.album_tracks[0].movement_id = "op10-1";
  assert.throws(() => validateArchive(mismatched), /Movement must belong/);
});

test("CSV round trips typed artist entries and review inserts only new records", () => {
  const db = seedArchive();
  const changes = fromCsv("artists", toCsv("artists", db));
  assert.equal(changes.length, db.artists.length);
  assert.equal(changes[0].row.featured, true);
  assert.throws(() => fromCsv("artists", "id,name,unknown\nnew,New,Field"), /CSV header/);
  db.import_jobs.push({ id: "review", adapter: "csv", created_on: "2026", state: "pending",
    payload: { changes: [{ table: "artists", row: { id: "test-artist", name: "Test Artist", featured: false } }], evidence: [] } });
  assert(!db.artists.some(row => row.id === "test-artist"));
  applyJob(db, "review", "approved");
  assert.equal(validateArchive(db).artists.at(-1)?.id, "test-artist");
  assert.throws(() => applyJob(db, "review", "approved"), /pending/);
  db.import_jobs.push({ id: "duplicate", adapter: "csv", created_on: "2026", state: "pending", payload: { changes, evidence: [] } });
  assert.throws(() => applyJob(db, "duplicate", "approved"), /Duplicate ID/);
  applyJob(db, "duplicate", "rejected");
  assert.equal(db.import_jobs.at(-1)?.state, "rejected");
});
