import Link from "next/link";
import { isKind, kinds, titles } from "@/lib/catalog";
import { search } from "@/lib/store";
import { Empty, ResultRows, SearchBox } from "../ui";

export const metadata = { title: "Search the archive" };
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; kind?: string }> }) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const kind = params.kind && isKind(params.kind) ? params.kind : undefined;
  const docs = query ? await search(query, kind) : [];
  const link = (type?: string) => `/search?${new URLSearchParams({ q: query, ...(type ? { kind: type } : {}) })}`;
  return <div className="wrap interior">
    <p className="eyebrow">Catalogue search</p><h1>Search the archive</h1>
    <SearchBox query={query} />
    {query ? <>
      <nav className="tabs" aria-label="Filter results">
        <Link aria-current={!kind ? "page" : undefined} href={link()}>All entries</Link>
        {kinds.map(type => <Link key={type} aria-current={kind === type ? "page" : undefined} href={link(type)}>{titles[type]}</Link>)}
      </nav>
      <p className="muted">{docs.length} {docs.length === 1 ? "result" : "results"} for “{query}”</p>
      {docs.length ? <ResultRows docs={docs} showKind /> : <Empty>No matching entries. Try a different spelling, a catalogue number, or fewer search terms.</Empty>}
    </> : <p className="muted">Search by artist, composer, work, venue, album or recording.</p>}
  </div>;
}
