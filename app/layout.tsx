import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { Mark } from "./ui";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/instrument-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sonarium · The Classical Performance Archive", template: "%s · Sonarium" },
  description: "An archive of classical performers, concert programs, recordings and published releases.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>
    <a className="skip" href="#main">Skip to content</a>
    <header className="site-head"><div className="wrap nav">
      <Link href="/" className="brand"><Mark /><span>Sonarium</span></Link>
      <nav aria-label="Main navigation">
        <Link href="/artists">Artists</Link><Link href="/compositions">Works</Link><Link href="/concerts">Concerts</Link>
        <Link href="/recordings">Recordings</Link><Link href="/albums">Albums</Link>
      </nav>
      <Link className="nav-search" href="/search" aria-label="Search the archive"><Search aria-hidden size={21} strokeWidth={1.65} /></Link>
    </div></header>
    <main id="main">{children}</main>
    <footer className="site-foot"><div className="wrap footer-inner">
      <Link href="/" className="brand"><Mark /><span>Sonarium</span></Link>
      <p>The classical performance archive</p>
      <nav aria-label="Footer"><Link href="/about">About the archive</Link><Link href="/admin">Administration</Link></nav>
    </div></footer>
  </body></html>;
}
