import type { Archive, Row } from "./schema";

export const kinds = ["artists", "composers", "compositions", "concerts", "recordings", "albums"] as const;
export type Kind = (typeof kinds)[number];
export const titles: Record<Kind, string> = { artists: "Artists", composers: "Composers", compositions: "Compositions", concerts: "Concerts", recordings: "Recordings", albums: "Albums" };
export const singular: Record<Kind, string> = { artists: "Artist", composers: "Composer", compositions: "Composition", concerts: "Concert", recordings: "Recording", albums: "Album" };
export const isKind = (value: string): value is Kind => kinds.some(kind => kind === value);
export const href = (kind: Kind, id: string) => `/${kind}/${id}`;
export const join = (...values: (string | null | undefined)[]) => values.filter(Boolean).join(" · ");
export const unique = <T,>(items: T[]) => [...new Set(items)];
export const byId = <T extends {id: string}>(rows: T[], id?: string | null) => rows.find(row => row.id === id);
export const unknown = "Undocumented";
export const today = () => new Date().toISOString().slice(0, 10);

export function formatDate(date?: string | null) {
  if (!date) return unknown;
  const options: Intl.DateTimeFormatOptions = { year: "numeric", timeZone: "UTC" };
  if (date.length >= 7) options.month = "short";
  if (date.length === 10) options.day = "numeric";
  return new Intl.DateTimeFormat("en", options).format(new Date(date + (date.length === 4 ? "-01-01" : date.length === 7 ? "-01" : "")));
}

export function duration(value?: number | null) {
  if (value == null) return unknown;
  const parts = [Math.floor(value / 3600), Math.floor(value / 60) % 60, value % 60];
  return (parts[0] ? parts : parts.slice(1)).map((part, index) => index ? String(part).padStart(2, "0") : part).join(":");
}

export function tokens(value: string) {
  return unique(value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)?.filter(word => !["no", "op", "the", "in", "and"].includes(word)) ?? []);
}

export type Document = { kind: Kind; id: string; title: string; subtitle: string; terms: string[]; primary: string[] };

export function catalog(db: Archive) {
  const { artists, composers, compositions, concerts, performances, recordings, albums } = db;
  const program = (concert: string) => db.concert_program_entries.filter(row => row.concert_id === concert).sort((a, b) => a.position - b.position);
  const concertArtists = (concert: string) => db.concert_participants.filter(row => row.concert_id === concert);
  const credits = (performance: string) => db.performance_artists.filter(row => row.performance_id === performance);
  const segments = (recording: string) => db.recording_segments.filter(row => row.recording_id === recording);
  const tracks = (album: string) => db.album_tracks.filter(row => row.album_id === album).sort((a, b) => a.disc - b.disc || a.position - b.position);
  const releases = (recording: string) => albums.filter(album => tracks(album.id).some(track => track.recording_id === recording));
  const forPerformance = (performance: string) => recordings.filter(recording => segments(recording.id).some(segment => segment.performance_id === performance));
  const performanceConcert = (row: Row<"performances">) => byId(concerts, byId(db.concert_program_entries, row.program_entry_id)?.concert_id);
  const artistNames = (ids: (string | null | undefined)[]) => unique(ids.flatMap(id => {
    const artist = byId(artists, id);
    return artist ? [artist.name, ...db.artist_aliases.filter(alias => alias.artist_id === id).map(alias => alias.name)] : [];
  })).join(" ");
  const visibleArtists = (ids: (string | null | undefined)[]) => unique(ids.map(id => byId(artists, id)?.name).filter(Boolean)).join(", ");
  const workTerms = (id?: string | null) => {
    const work = byId(compositions, id);
    if (!work) return "";
    const composer = byId(composers, work.composer_id);
    return join(work.title, work.catalog, work.aliases, work.musical_key, composer?.name, composer?.aliases,
      ...db.composition_titles.filter(title => title.composition_id === id).map(title => title.title));
  };
  const recordingPerformances = (recording: string) => performances.filter(row => segments(recording).some(segment => segment.performance_id === row.id));
  const venue = (id?: string | null) => byId(db.venues, id);
  const place = (id?: string | null) => join(venue(id)?.name, venue(id)?.city, venue(id)?.country);
  const label = (id?: string | null) => byId(db.record_labels, id)?.name;
  const document = (kind: Kind, id: string, title: string, subtitle: string, ...terms: (string | null | undefined)[]): Document =>
    ({ kind, id, title, subtitle, terms: tokens(join(title, subtitle, ...terms)), primary: tokens(title) });

  const documents = (): Document[] => [
    ...artists.map(row => document("artists", row.id, row.name, join(row.instrument, row.nationality), artistNames([row.id]))),
    ...composers.map(row => document("composers", row.id, row.name, "Composer", row.aliases)),
    ...compositions.map(row => document("compositions", row.id, row.title, join(byId(composers, row.composer_id)?.name, row.catalog),
      workTerms(row.id), ...performances.filter(item => item.composition_id === row.id).map(item => artistNames(credits(item.id).map(credit => credit.artist_id))))),
    ...concerts.map(row => document("concerts", row.id, row.title, join(venue(row.venue_id)?.name, formatDate(row.event_date)),
      place(row.venue_id), row.event_date, artistNames(concertArtists(row.id).map(credit => credit.artist_id)), ...program(row.id).map(entry => join(workTerms(entry.composition_id), entry.as_listed, entry.encore ? "encore encores" : "")))),
    ...recordings.map(row => {
      const works = recordingPerformances(row.id);
      const concert = byId(concerts, row.concert_id);
      const ids = works.flatMap(work => credits(work.id).map(credit => credit.artist_id));
      return document("recordings", row.id, row.title, join(visibleArtists(ids), row.setting, row.medium),
        row.original_platform, row.recorded_on, row.published_on, concert?.title, place(concert?.venue_id), artistNames(ids), ...works.map(work => workTerms(work.composition_id)));
    }),
    ...albums.map(row => {
      const ids = db.album_artists.filter(credit => credit.album_id === row.id).map(credit => credit.artist_id);
      return document("albums", row.id, row.title, join(visibleArtists(ids), label(row.label_id), row.released_on?.slice(0, 4)), artistNames(ids),
        ...tracks(row.id).map(track => join(track.title, workTerms(track.composition_id), byId(recordings, track.recording_id)?.setting)));
    }),
  ];
  return { program, concertArtists, credits, segments, tracks, releases, forPerformance, performanceConcert, artistNames, visibleArtists, workTerms, recordingPerformances, venue, place, label, documents };
}

export function localSearch(documents: Document[], query: string, kind?: Kind) {
  const words = tokens(query);
  const score = (doc: Document) => words.filter(word => doc.primary.includes(word)).length;
  return documents.filter(doc => (!kind || doc.kind === kind) && words.every(word => doc.terms.includes(word)))
    .sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title));
}
