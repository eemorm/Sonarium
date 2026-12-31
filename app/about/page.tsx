import { archive } from "@/lib/store";
import { External, Section } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "About the archive" };
export default async function About() {
  const db = await archive();
  return <div className="wrap interior">
    <p className="eyebrow">The archive</p><h1>About Sonarium</h1>
    <p className="lede">Sonarium catalogs classical performances, the programs they appeared in, and the recordings and releases that preserve them.</p>
    <p>The initial collection centers on Yunchan Lim. Published metadata is traceable to original archives, publishers or other identified sources. Historical details may be partial, disputed or unavailable.</p>
    <Section title="Source register"><ul className="source-list">{db.sources.map(source => <li key={source.id}><External url={source.url}>{source.title}</External>{source.publisher && <small>{source.publisher}</small>}</li>)}</ul></Section>
  </div>;
}
