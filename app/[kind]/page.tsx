import Link from "next/link";
import { notFound } from "next/navigation";
import { isKind, kinds, titles } from "@/lib/catalog";
import { search } from "@/lib/store";
import { ResultRows } from "../ui";

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  return isKind(kind) ? { title: titles[kind] } : {};
}
export default async function Browse({ params, searchParams }: {
  params: Promise<{ kind: string }>; searchParams: Promise<{ q?: string }>;
}) {
  const { kind } = await params;
  if (!isKind(kind)) notFound();
  const q = (await searchParams).q;
  const query = typeof q === "string" ? q.trim().slice(0, 160) : "";
  const docs = await search(query, kind);
  return <div className="wrap interior">
    <p className="eyebrow">Browse the archive</p><h1>{titles[kind]}</h1>
    <nav className="tabs" aria-label="Browse categories">{kinds.map(type =>
      <Link href={`/${type}`} key={type} aria-current={type === kind ? "page" : undefined}>{titles[type]}</Link>)}</nav>
    <form className="filters"><label>Filter {titles[kind].toLowerCase()}<input name="q" type="search" defaultValue={query} maxLength={160} /></label><button>Filter</button></form>
    <p className="muted">{docs.length} {docs.length === 1 ? "entry" : "entries"}</p>
    <ResultRows docs={docs} />
  </div>;
}
