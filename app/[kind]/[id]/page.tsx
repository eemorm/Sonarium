import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { archive } from "@/lib/store";
import { byId, catalog, duration, formatDate, href, isKind, join, localSearch, singular, titles, today, unique, unknown, type Kind } from "@/lib/catalog";
import { portraits } from "@/lib/artwork";
import type { Archive, Row } from "@/lib/schema";
import { Empty, External, ResultRows, Section } from "../../ui";

type Filters = { q?: string; artist?: string; from?: string; to?: string; setting?: string };
type Props = { params: Promise<{ kind: string; id: string }>; searchParams: Promise<Filters> };

function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="facts">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? unknown}</dd></div>)}</dl>;
}
function EntryLink({ kind, id, children }: { kind: Kind; id?: string | null; children: ReactNode }) {
  return id ? <Link className="text-link" href={href(kind, id)}>{children}</Link> : <>{children}</>;
}
function Sources({ db, kind, id, source, extra = [] }: { db: Archive; kind: Kind; id: string; source?: string | null; extra?: (string | null | undefined)[] }) {
  const records = db.verification_records.filter(row => row.entity_table === kind && row.entity_id === id);
  const sources = unique([source, ...extra, ...records.map(row => row.source_id)]).flatMap(key => {
    const row = byId(db.sources, key);
    return row ? [row] : [];
  });
  return <Section title="Sources and verification">
    {sources.length ? <ul className="source-list">{sources.map(row => <li key={row.id}><External url={row.url}>{row.title}</External>
      <small>{join(row.publisher, row.accessed_on && `Consulted ${formatDate(row.accessed_on)}`)}</small>
    </li>)}</ul> : <Empty>No source has been attached.</Empty>}
    {records.map(row => <p key={row.id} className="muted">{join(row.status, row.notes)}</p>)}
  </Section>;
}

function Artist({ db, row, filters }: { db: Archive; row: Row<"artists">; filters: Filters }) {
  const model = catalog(db);
  const docs = model.documents();
  const query = typeof filters.q === "string" ? filters.q.slice(0, 160).trim() : "";
  const results = (kind: Kind, ids: string[]) => {
    const matches = localSearch(docs, query, kind);
    return ids.flatMap(id => matches.filter(doc => doc.id === id));
  };
  const concerts = db.concerts.filter(item => model.concertArtists(item.id).some(credit => credit.artist_id === row.id));
  const sort = (a: Row<"concerts">, b: Row<"concerts">) => (b.event_date ?? "").localeCompare(a.event_date ?? "");
  const upcoming = (item: Row<"concerts">) => item.status === "scheduled" && Boolean(item.event_date && item.event_date >= today());
  const performances = db.performances.filter(item => model.credits(item.id).some(credit => credit.artist_id === row.id));
  const recordings = unique(performances.flatMap(item => model.forPerformance(item.id))).filter(item => item.setting === "live");
  const albumIds = db.album_artists.filter(credit => credit.artist_id === row.id).map(credit => credit.album_id);
  const albums = db.albums.filter(album => albumIds.includes(album.id)).sort((a,b) => (b.released_on ?? "").localeCompare(a.released_on ?? ""));
  const repertoire = results("compositions", unique(performances.map(item => item.composition_id)));
  const aliases = db.artist_aliases.filter(alias => alias.artist_id === row.id);
  const photo = portraits[row.id];
  const photoPath = row.photo_url ?? photo?.path;
  return <>
    <div className={photoPath ? "profile-grid" : undefined}>
      <div>
        <h1>{row.name}</h1><p className="lede">{join(row.nationality, row.instrument)}</p>
        {row.biography && <p className="bio">{row.biography}</p>}
        {!!aliases.length && <p className="muted">Also catalogued as {aliases.map(alias => <span key={alias.id} lang={alias.language ?? undefined}>{alias.name} </span>)}</p>}
        <div className="actions"><External url={row.website}>Official website</External><External url={row.streaming_url}>Streaming profile</External></div>
      </div>
      {photoPath && <figure className="profile-photo"><Image src={photoPath} width={300} height={250} alt={row.name} unoptimized={Boolean(row.photo_url)} />
        <figcaption>{row.photo_url ? row.photo_credit : <External url={photo?.url}>{photo?.supplier}</External>}</figcaption>
      </figure>}
    </div>
    <form className="filters"><label>Search this artist’s archive<input name="q" defaultValue={query} type="search" maxLength={160} /></label><button>Filter</button>
      {query && <Link className="text-link" href={href("artists", row.id)}>Clear</Link>}</form>
    <nav className="tabs" aria-label="Artist archive sections">
      <a href="#concert-history">Concert history</a><a href="#upcoming">Upcoming</a><a href="#discography">Discography</a><a href="#live-recordings">Live recordings</a><a href="#repertoire">Repertoire</a>
    </nav>
    <Section title="Concert history" id="concert-history"><ResultRows docs={results("concerts", concerts.filter(item => !upcoming(item)).sort(sort).map(item => item.id))} /></Section>
    <Section title="Upcoming concerts" id="upcoming"><ResultRows docs={results("concerts", concerts.filter(upcoming).sort((a,b) => sort(b,a)).map(item => item.id))} /></Section>
    <Section title="Published discography" id="discography"><ResultRows docs={results("albums", albums.map(item => item.id))} /></Section>
    <Section title="Live recordings" id="live-recordings"><ResultRows docs={results("recordings", recordings.map(item => item.id))} /></Section>
    <Section title="Repertoire" id="repertoire">{repertoire.length ? db.composers.filter(composer =>
      repertoire.some(doc => byId(db.compositions, doc.id)?.composer_id === composer.id)).map(composer =>
      <div className="repertoire-group" key={composer.id}><h3><EntryLink kind="composers" id={composer.id}>{composer.name}</EntryLink></h3>
        <ResultRows docs={repertoire.filter(doc => byId(db.compositions, doc.id)?.composer_id === composer.id)} /></div>) : <Empty />}
    </Section>
    <Sources db={db} kind="artists" id={row.id} source={row.source_id} />
  </>;
}

function Concert({ db, row }: { db: Archive; row: Row<"concerts"> }) {
  const model = catalog(db);
  const entries = model.program(row.id);
  const docs = model.documents();
  const eventRecordings = db.recordings.filter(recording => recording.concert_id === row.id || model.recordingPerformances(recording.id).some(performance => model.performanceConcert(performance)?.id === row.id));
  const venue = model.venue(row.venue_id);
  const program = (encore: boolean) => {
    const filtered = entries.filter(entry => entry.encore === encore);
    if (!filtered.length) return <Empty>{encore ? "No encores are documented." : "The program is undocumented."}</Empty>;
    return <ol className="ordered">{filtered.map(entry => {
      const composition = byId(db.compositions, entry.composition_id);
      const composer = byId(db.composers, composition?.composer_id);
      const performance = db.performances.find(item => item.program_entry_id === entry.id);
      const credits = performance ? model.credits(performance.id) : [];
      const segments = performance ? db.recording_segments.filter(item => item.performance_id === performance.id && item.start_seconds != null) : [];
      return <li key={entry.id}>
        <span className="position">{entry.position}</span>
        <div><EntryLink kind="compositions" id={composition?.id}>{byId(db.movements, entry.movement_id)?.title ?? composition?.title ?? entry.as_listed ?? unknown}</EntryLink>
          <small>{join(composer?.name, model.visibleArtists(credits.filter(credit => credit.role !== "Conductor").map(credit => credit.artist_id)))}</small>
          {!!segments.length && <div className="timestamps">{segments.map(segment => <Link key={segment.id} href={`${href("recordings", segment.recording_id)}#${segment.id}`}>{byId(db.recordings, segment.recording_id)?.title} · {duration(segment.start_seconds)}</Link>)}</div>}
        </div>
      </li>;
    })}</ol>;
  };
  return <>
    <h1>{row.title}</h1><p className="lede">{join(formatDate(row.event_date), venue?.name)}</p>
    <Facts items={[["City", venue?.city], ["Country", venue?.country], ["Concert status", row.status], ["Program status", row.program_status]]} />
    {row.notes && <p className="note">{row.notes}</p>}
    <Section title="Participants">
      {model.concertArtists(row.id).length ? <ul className="source-list">{model.concertArtists(row.id).map(credit =>
        <li key={credit.id}><EntryLink kind="artists" id={credit.artist_id}>{byId(db.artists, credit.artist_id)?.name ?? byId(db.orchestras, credit.orchestra_id)?.name ?? unknown}</EntryLink><small>{credit.role}</small></li>)}</ul> : <Empty />}
    </Section>
    <Section title="Concert program">{program(false)}</Section>
    <Section title="Encores">{program(true)}</Section>
    <Section title="Recordings"><ResultRows docs={docs.filter(doc => doc.kind === "recordings" && eventRecordings.some(row => row.id === doc.id))} /></Section>
    <Sources db={db} kind="concerts" id={row.id} source={row.source_id} extra={entries.map(entry => entry.source_id)} />
  </>;
}

function Recording({ db, row }: { db: Archive; row: Row<"recordings"> }) {
  const model = catalog(db);
  const links = db.recording_links.filter(link => link.recording_id === row.id);
  const creditIds = unique(model.recordingPerformances(row.id).flatMap(performance => model.credits(performance.id).map(credit => credit.artist_id)));
  const concert = byId(db.concerts, row.concert_id);
  const segments = model.segments(row.id).sort((a,b) => (a.start_seconds ?? Infinity) - (b.start_seconds ?? Infinity));
  const timestampLink = links.find(link => link.source_id === row.source_id && new URL(link.url).hostname === "www.youtube.com" && link.availability !== "unavailable");
  return <>
    <h1>{row.title}</h1><p className="lede">{join(row.setting, row.medium, row.original_platform)}</p>
    <Facts items={[["Recorded", formatDate(row.recorded_on)], ["Published", formatDate(row.published_on)], ["Duration", duration(row.duration_seconds)],
      ["Coverage", row.coverage], ["Verification", row.verification], ["Concert", concert && <EntryLink kind="concerts" id={concert.id}>{concert.title}</EntryLink>]]} />
    {row.notes && <p className="note">{row.notes}</p>}
    <Section title="Artists"><ResultRows docs={model.documents().filter(doc => doc.kind === "artists" && creditIds.includes(doc.id))} /></Section>
    <Section title="External recording links">
      {links.length ? <ul className="source-list">{links.map(link => <li key={link.id}><External url={link.url}>{link.title}</External>
        <small>{join(link.availability === "listed" ? "Listing verified" : link.availability, link.checked_on && formatDate(link.checked_on))}</small></li>)}</ul> : <Empty>No external recording links have been documented.</Empty>}
    </Section>
    <Section title="Works and timestamps">{segments.length ? <ol className="ordered">{segments.map(segment => {
      const work = byId(db.compositions, byId(db.performances, segment.performance_id)?.composition_id);
      const movement = byId(db.movements, segment.movement_id);
      const composer = byId(db.composers, work?.composer_id);
      const stamp = duration(segment.start_seconds);
      const offsetUrl = timestampLink && segment.start_seconds != null ? new URL(timestampLink.url) : undefined;
      if (offsetUrl && segment.start_seconds != null) offsetUrl.searchParams.set("t", `${segment.start_seconds}s`);
      return <li key={segment.id} id={segment.id}><span className="position">{offsetUrl ? <External url={offsetUrl.href}>{stamp}</External> : segment.start_seconds != null ? stamp : "—"}</span>
        <div><EntryLink kind="compositions" id={work?.id}>{movement?.title ?? work?.title ?? unknown}</EntryLink>
          <small>{join(composer?.name, movement && work?.title)}</small>
        </div></li>;
    })}</ol> : <Empty />}
    </Section>
    <Section title="Album releases"><ResultRows docs={model.documents().filter(doc => doc.kind === "albums" && model.releases(row.id).some(album => album.id === doc.id))} /></Section>
    <Sources db={db} kind="recordings" id={row.id} source={row.source_id} extra={[...segments.map(segment => segment.source_id), ...links.map(link => link.source_id)]} />
  </>;
}

function Album({ db, row }: { db: Archive; row: Row<"albums"> }) {
  const model = catalog(db);
  const tracks = model.tracks(row.id);
  const credits = db.album_artists.filter(credit => credit.album_id === row.id);
  const relatedOrchestras = unique(tracks.flatMap(track => {
    const concert = byId(db.recordings, track.recording_id)?.concert_id;
    return concert ? model.concertArtists(concert).map(credit => byId(db.orchestras, credit.orchestra_id)?.name).filter((name): name is string => Boolean(name)) : [];
  }));
  return <>
    <div className={row.cover_url ? "profile-grid" : undefined}><div><h1>{row.title}</h1>
      <p className="lede">{join(model.label(row.label_id), formatDate(row.released_on))}</p>
      <div className="actions"><External url={row.streaming_url}>Streaming listing</External><External url={row.purchase_url}>Official purchase</External></div>
    </div>{row.cover_url && <figure className="profile-photo"><Image src={row.cover_url} alt={`${row.title} cover`} width={260} height={260} unoptimized /><figcaption>{row.cover_credit}</figcaption></figure>}</div>
    <Section title="Credits">{credits.length || relatedOrchestras.length ? <ul className="source-list">
      {credits.map(credit => <li key={credit.id}><EntryLink kind="artists" id={credit.artist_id}>{byId(db.artists, credit.artist_id)?.name}</EntryLink><small>{credit.role}</small></li>)}
      {relatedOrchestras.map(name => <li key={name}>{name}<small>Orchestra</small></li>)}
    </ul> : <Empty />}</Section>
    <Section title="Track listing">{tracks.length ? <ol className="ordered">{tracks.map(track => <li key={track.id}>
      <span className="position">{track.disc > 1 ? `${track.disc}.` : ""}{track.position}</span>
      <div><EntryLink kind="compositions" id={track.composition_id}>{track.title}</EntryLink>
        {track.recording_id && <small><EntryLink kind="recordings" id={track.recording_id}>Recording details</EntryLink></small>}
      </div>{track.duration_seconds != null && <span className="muted">{duration(track.duration_seconds)}</span>}
    </li>)}</ol> : <Empty />}</Section>
    <Sources db={db} kind="albums" id={row.id} source={row.source_id} />
  </>;
}

function Composition({ db, row, filters }: { db: Archive; row: Row<"compositions">; filters: Filters }) {
  const model = catalog(db);
  const composer = byId(db.composers, row.composer_id);
  const docs = model.documents();
  const all = db.performances.filter(performance => performance.composition_id === row.id);
  const settings = ["live", "studio", "unknown"];
  const setting = filters.setting && settings.includes(filters.setting) ? filters.setting : undefined;
  const artists = unique(all.flatMap(performance => model.credits(performance.id).map(credit => credit.artist_id))).flatMap(id => {
    const artist = byId(db.artists, id);
    return artist?.instrument?.toLowerCase() === "piano" ? [artist] : [];
  });
  const from = typeof filters.from === "string" && /^\d{4}$/.test(filters.from) ? filters.from : undefined;
  const to = typeof filters.to === "string" && /^\d{4}$/.test(filters.to) ? filters.to : undefined;
  const year = (item: Row<"performances">) => (item.performed_on ?? model.performanceConcert(item)?.event_date)?.slice(0,4);
  const performances = all.filter(performance => {
    const date = year(performance);
    return (!filters.artist || model.credits(performance.id).some(credit => credit.artist_id === filters.artist))
      && (!from || !!date && date >= from) && (!to || !!date && date <= to)
      && (!setting || model.forPerformance(performance.id).some(recording => recording.setting === setting));
  });
  const recordings = unique(performances.flatMap(performance => model.forPerformance(performance.id))).filter(recording => !setting || recording.setting === setting);
  const albums = db.albums.filter(album => model.tracks(album.id).some(track => {
    if (track.composition_id !== row.id) return false;
    if (!filters.artist && !from && !to && !setting) return true;
    return recordings.some(recording => recording.id === track.recording_id);
  }));
  const movements = db.movements.filter(movement => movement.composition_id === row.id).sort((a,b) => a.position - b.position);
  return <>
    <h1>{row.title}</h1><p className="lede"><EntryLink kind="composers" id={composer?.id}>{composer?.name}</EntryLink></p>
    <Facts items={[["Catalogue", row.catalog], ["Key", row.musical_key], ["Alternative titles", join(row.aliases, ...db.composition_titles.filter(title => title.composition_id === row.id).map(title => title.title)) || undefined]]} />
    <Section title="Movements & sections">{movements.length ? <ol className="ordered">{movements.map(movement => <li key={movement.id}><span className="position">{movement.position}</span>{movement.title}</li>)}</ol> : <Empty>No separate movements are indexed.</Empty>}</Section>
    <form className="filters">
      <label>Pianist<select name="artist" defaultValue={filters.artist ?? ""}><option value="">All pianists</option>{artists.map(artist => <option value={artist.id} key={artist.id}>{artist.name}</option>)}</select></label>
      <label>From year<input name="from" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={from} /></label>
      <label>Through year<input name="to" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={to} /></label>
      <label>Recording type<select name="setting" defaultValue={setting ?? ""}><option value="">All types</option>{settings.map(value => <option value={value} key={value}>{value}</option>)}</select></label>
      <button>Filter</button><Link href={href("compositions", row.id)} className="text-link">Clear</Link>
    </form>
    <Section title="Documented performances">{performances.length ? <ul className="source-list">{performances.map(performance => {
      const event = model.performanceConcert(performance);
      const date = performance.performed_on ?? event?.event_date;
      return <li key={performance.id}><EntryLink kind="concerts" id={event?.id}>{event?.title ?? model.visibleArtists(model.credits(performance.id).map(credit => credit.artist_id))}</EntryLink>
        <small>{join(formatDate(date), event ? model.visibleArtists(model.credits(performance.id).map(credit => credit.artist_id)) : undefined, performance.verification)}</small></li>;
    })}</ul> : <Empty />}</Section>
    <Section title="Recordings"><ResultRows docs={docs.filter(doc => doc.kind === "recordings" && recordings.some(recording => recording.id === doc.id))} /></Section>
    <Section title="Album releases"><ResultRows docs={docs.filter(doc => doc.kind === "albums" && albums.some(album => album.id === doc.id))} /></Section>
    <Sources db={db} kind="compositions" id={row.id} source={row.source_id} />
  </>;
}

export async function generateMetadata({ params }: Props) {
  const { kind, id } = await params;
  if (!isKind(kind)) return {};
  const doc = catalog(await archive()).documents().find(item => item.kind === kind && item.id === id);
  return doc ? { title: doc.title, description: doc.subtitle } : {};
}

export default async function Detail({ params, searchParams }: Props) {
  const { kind, id } = await params;
  if (!isKind(kind)) notFound();
  const db = await archive();
  const filters = await searchParams;
  const row = byId(db[kind] as { id: string; source_id?: string | null }[], id);
  if (!row) notFound();
  const content = {
    artists: () => <Artist db={db} row={row as Row<"artists">} filters={filters} />,
    composers: () => <><h1>{(row as Row<"composers">).name}</h1><Section title="Compositions">
      <ResultRows docs={catalog(db).documents().filter(doc => doc.kind === "compositions" && byId(db.compositions, doc.id)?.composer_id === id)} />
    </Section><Sources db={db} kind={kind} id={id} source={row.source_id} /></>,
    compositions: () => <Composition db={db} row={row as Row<"compositions">} filters={filters} />,
    concerts: () => <Concert db={db} row={row as Row<"concerts">} />,
    recordings: () => <Recording db={db} row={row as Row<"recordings">} />,
    albums: () => <Album db={db} row={row as Row<"albums">} />,
  };
  return <article className="wrap interior detail">
    <div className="crumb"><Link href={`/${kind}`}>{titles[kind]}</Link><span aria-hidden>/</span>{singular[kind]} record</div>
    {content[kind]()}
  </article>;
}
