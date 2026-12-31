import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { archive } from "@/lib/store";
import { catalog, href, join, titles, type Kind } from "@/lib/catalog";
import { portraits } from "@/lib/artwork";
import { DownLink, Empty, icons, ResultRows, SearchBox, Section } from "./ui";

export const dynamic = "force-dynamic";
const browse: Kind[] = ["artists", "composers", "compositions", "concerts", "recordings", "albums"];

export default async function Home() {
  const db = await archive();
  const documents = catalog(db).documents();
  const featured = db.artists.filter(artist => artist.featured).slice(0, 3);
  const recent = (kind: Kind, ids: string[]) => ids.slice().reverse().slice(0, 4).flatMap(id => documents.filter(doc => doc.kind === kind && doc.id === id));

  return <>
    <section className="hero">
      <Image src="/piano.jpg" alt="" fill preload sizes="100vw" className="hero-photo" />
      <div className="wrap hero-copy">
        <p className="eyebrow"><span /> The Classical Performance Archive</p>
        <h1>A record of<br /> <em>performances.</em></h1>
        <p className="hero-intro">Explore classical concerts, repertoire and recordings, from the recital hall to the record label.</p>
        <SearchBox hero />
        <div className="hero-bottom"><DownLink /><Link href="/search?q=Yunchan+Lim+Rachmaninoff+3">Try “Yunchan Lim Rachmaninoff 3”</Link></div>
      </div>
    </section>

    <div className="wrap home-content">
      <Section title="Browse the archive" id="browse">
        <div className="browse-grid">{browse.map(kind => {
          const Icon = icons[kind];
          return <Link key={kind} href={`/${kind}`} className="browse-tile">
            <Icon size={23} aria-hidden strokeWidth={1.4} />
            <span><strong>{titles[kind]}</strong><small>{db[kind].length.toLocaleString()} entries</small></span>
            <ArrowUpRight size={14} aria-hidden className="tile-arrow" />
          </Link>;
        })}</div>
      </Section>
      <Section title="Featured pianists" link={{ href: "/artists", label: "All artists" }}>
        {featured.length ? <div className="portrait-grid">{featured.map(artist => {
          const photo = portraits[artist.id];
          return <article className="portrait-card" key={artist.id}>
            <Link href={href("artists", artist.id)}>
              <div className="portrait">{photo ? <Image src={photo.path} alt="" fill sizes="(max-width: 620px) 100vw, 33vw" /> :
                artist.photo_url ? <Image src={artist.photo_url} alt="" fill unoptimized sizes="33vw" /> : <span>{artist.name.slice(0, 1)}</span>}</div>
              <div className="portrait-caption"><div><h3>{artist.name}</h3><p>{join(artist.nationality, artist.instrument)}</p></div><ArrowUpRight size={20} aria-hidden /></div>
            </Link>
          </article>;
        })}</div> : <Empty />}
      </Section>
      <div className="home-columns">
        <Section title="Recently added recordings" link={{ href: "/recordings", label: "All recordings" }}>
          <ResultRows docs={recent("recordings", db.recordings.map(row => row.id))} />
        </Section>
        <Section title="Recently documented concerts" link={{ href: "/concerts", label: "All concerts" }}>
          <ResultRows docs={recent("concerts", db.concerts.filter(row => row.status === "documented").map(row => row.id))} />
        </Section>
      </div>
    </div>
  </>;
}
