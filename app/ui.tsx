import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, AudioLines, BookOpen, CalendarDays, Disc3, Music2, Search, UsersRound, Feather } from "lucide-react";
import { href, join, singular, type Document } from "@/lib/catalog";
import type { ReactNode } from "react";

export const icons = { artists: UsersRound, composers: Feather, compositions: Music2, concerts: CalendarDays, albums: Disc3, recordings: AudioLines };

export function Mark() {
  return <BookOpen aria-hidden size={23} strokeWidth={1.45} />;
}
export function SearchBox({ query = "", hero = false }: { query?: string; hero?: boolean }) {
  return <form className={`searchbox ${hero ? "hero-search" : ""}`} action="/search">
    <Search aria-hidden size={20} strokeWidth={1.6} />
    <input type="search" name="q" aria-label="Search the archive" placeholder="Search artists, works, concerts, recordings…" defaultValue={query} maxLength={160} />
    <button type="submit">Search <ArrowRight aria-hidden size={16} /></button>
  </form>;
}
export function BrowseLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="browse-link" href={to}>{children}<ArrowRight aria-hidden size={17} /></Link>;
}
export function Section({ title, link, children, id }: { title: string; link?: { href: string; label: string }; children: ReactNode; id?: string }) {
  return <section id={id} className="archive-section">
    <div className="section-head"><h2>{title}</h2>{link && <BrowseLink to={link.href}>{link.label}</BrowseLink>}</div>
    {children}
  </section>;
}
export function Empty({ children = "No records are documented in this section yet." }: { children?: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function External({ url, children }: { url?: string | null; children: ReactNode }) {
  return url ? <a className="external" href={url} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight aria-hidden size={14} /></a> : null;
}
export function ResultRows({ docs, showKind = false }: { docs: Document[]; showKind?: boolean }) {
  if (!docs.length) return <Empty />;
  return <ul className="results">{docs.map(doc => {
    const Icon = icons[doc.kind];
    return <li key={join(doc.kind, doc.id)}>
      <Link href={href(doc.kind, doc.id)} className="result">
        <span className="result-icon"><Icon size={19} aria-hidden strokeWidth={1.55} /></span>
        <span className="result-copy"><strong>{doc.title}</strong>{doc.subtitle && <small>{doc.subtitle}</small>}</span>
        {showKind && <span className="result-type">{singular[doc.kind]}</span>}
        <ArrowUpRight aria-hidden size={17} className="result-arrow" />
      </Link>
    </li>;
  })}</ul>;
}
export function DownLink() {
  return <a className="down-link" href="#browse">Browse the archive <ArrowDownRight aria-hidden size={17} /></a>;
}
