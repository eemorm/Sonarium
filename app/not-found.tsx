import Link from "next/link";
export default function NotFound() {
  return <div className="wrap interior"><h1>Entry not found</h1><p>This address does not match a catalog entry.</p><Link className="external" href="/search">Search Sonarium</Link></div>;
}
