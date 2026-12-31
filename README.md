# Sonarium

Sonarium is a classical performance archive centered on piano. Browse artists, composers and works, dated concert programs and encores, recordings, and commercial releases. A concert, a performance of a work, an audio or video capture, and an album are distinct records. Sonarium stores metadata, citations, and external links.

## Run locally on macOS

Install Node.js 22 or newer with npm. Python 3.10 or newer is optional and only needed for ingestion.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The local catalogue reads the included, sourced data. It needs no credentials, database, or network access after dependency installation. Try **Yunchan Lim Rachmaninoff 3**, **임윤찬 Rachmaninov 30**, or **Carnegie Chopin encores**.

To enable administration, copy `.env.example` to `.env.local`, set a private `ADMIN_PASSWORD` of at least 16 characters, and restart the server. Open `/admin` with username `archivist` or the configured `ADMIN_USERNAME`. Local edits persist in `.sonarium/archive.json`. The seed file remains a reproducible source for new demos. Run a single application process when editing in local file mode.

### PostgreSQL and Supabase

Set `DATABASE_URL` in `.env.local` to an existing PostgreSQL 15+ database. For Supabase, use its direct or session pooler PostgreSQL URL with validated TLS and the provider CA as needed. Use a database role with schema creation privileges for initialization. Keep the URL server-side.

```sh
npm run db:init
npm run dev
```

The initializer applies migration 001 and loads the seed on a fresh database. For a fresh empty database, use `npm run db:init -- --empty`. Re-running initialization does not replace an existing catalogue. The app uses the private `sonarium` schema via the PostgreSQL driver. The public catalogue does not require Supabase Auth or the Supabase Data API. PostgreSQL search uses a GIN-indexed array of normalized terms. The app refreshes the index in the same transaction as admin edits, using the same normalization as the file-backed demo. Perform routine edits through the app to maintain application-level relationship checks and search indexing.

For Vercel, configure the same server-only environment variables, use the default Next.js build, and run database initialization separately before connecting the app. Set `SONARIUM_ORIGIN` to the HTTPS origin if a proxy changes the origin seen by Next.js. Hosted editing requires PostgreSQL. Admin access uses HTTP Basic authentication with server-side checks, same-origin writes, and a single shared admin account. Use HTTPS for hosted administration. The app has no user registration or contributor roles.

See [Supabase PostgreSQL connections](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Supabase TLS verification](https://supabase.com/docs/guides/platform/ssl-enforcement).

## Data and scope

The seed contains 7 artists and conductors, 7 composers, 12 works, 5 concerts, 7 recordings, and 2 releases. It centers on Yunchan Lim’s Cliburn rounds, Carnegie Hall debut, and Decca releases. Martha Argerich, Glenn Gould, and Aristo Sham have sourced introductory profiles. Their performance histories and discographies are outside the seed. The other priority pianists and the rest of Lim’s discography remain future research.

- The Cliburn’s archive supplies competition programs, performer credits, and official video listings. The medici.tv listing identifies the concerto timestamp for its webcast. [Cliburn competition schedule](https://cliburn.org/competitions/relive-past-competitions/2022-cliburn-competition/2022-competition-schedule)
- Carnegie Hall’s Rose Archives and Bachtrack document the debut program and encores. Their first encore titles differ. Sonarium follows Carnegie Hall and records that discrepancy. [Carnegie Hall event](https://data.carnegiehall.org/events/71691/about) · [Bachtrack review](https://bachtrack.com/review-yunchan-lim-chopin-carnegie-hall-new-york-february-2024)
- Decca and Presto document the published Rachmaninoff release, its three CD tracks, and the 2024 Chopin studio album. The digital and physical editions can differ. [Decca catalogue](https://www.deccaclassics.com/en/catalogue/products/rachmaninoff-concerto-no-3-yunchan-lim-13981) · [Presto CD edition](https://www.prestomusic.com/classical/products/9776330--rachmaninoff-piano-concerto-no-3) · [Chopin Études CD](https://store.deccaclassics.com/collections/yunchan-lim/products/chopin-etudes-cd)
- The March 2027 recital is a scheduled listing from the artist’s tour calendar. [Official tour dates](https://www.yunchanlimofficial.com/tour/)

The homepage photograph is generated editorial artwork. Portraits are sourced separately. Yunchan Lim’s portrait is by Parisgirl562 under CC0, Martha Argerich’s is by Casa Rosada under CC BY-SA 2.0, and Glenn Gould’s is a public-domain CBC photograph. [Lim portrait](https://commons.wikimedia.org/wiki/File:Yunchan_Lim.jpg) · [Argerich portrait](https://commons.wikimedia.org/wiki/File:Martha_argerich_photo.jpg) · [Gould portrait](https://commons.wikimedia.org/wiki/File:Glenn_Gould_playing_on_CBC-TV_concert.jpg)

Unknown fields remain empty. Dates can be recorded to year, month, or day precision. Availability describes the source listing as checked on the indicated date. Access can depend on region, account, or subscription. The archive does not host audio or video.

## Ingestion and review

Run the Python commands from the repository root. They limit batches to ten explicit identifiers and use only the standard library.

```sh
export SONARIUM_INGEST_CONTACT='your-real-contact@example.org'
python3 -m ingestion wikidata Q112685630 --dry-run
python3 -m ingestion wikidata Q112685630 --output .sonarium/lim-proposal.json
python3 -m ingestion musicbrainz 6b62972a-f8f9-4fdc-9512-7404718a19c3 --dry-run
python3 -m ingestion carnegie 71691 --input path/to/authorized-event.jsonld --dry-run
```

Create `.sonarium/` before writing a proposal there, or use a different path inside the project. Paste proposal JSON into **Stage an import** in the dashboard. A proposal contains `adapter`, `payload.evidence`, and `payload.changes`. Changes name a target table and a row. The dashboard displays original source URLs and possible duplicates, supports revising relationships and removing duplicate proposals, and applies an approved batch atomically. Existing IDs are never overwritten by import approval. Edit the existing entry directly when merging corrections. For CSV, export a table to see the supported headers. A JSON archive export can be staged for insertion into an empty catalogue, subject to the import batch limit. Review history is included in JSON exports and remains separate from record insertion.

| Adapter | Behavior and verification |
| --- | --- |
| Wikidata | Live-tested on Q112685630. Produces source evidence for review. |
| MusicBrainz | Artist lookup by MBID with aliases, or a permitted API JSON snapshot. Parser tested. The live request was blocked in this environment under the checked source policy. |
| Carnegie Hall | Event JSON-LD by Rose Archives ID, or a permitted JSON-LD snapshot. Snapshot mapping tested. Live JSON-LD access was blocked here. Event proposals require manual program and performer matching. |
| YouTube Data API | Reads metadata for explicit public IDs and requires `YOUTUBE_API_KEY`. The missing-key path was tested. The authenticated endpoint was untested. Review API-derived proposal retention against Google’s terms before enabling. |
| Official artist and label websites | Extracts source evidence from operator-supplied JSON-LD snapshots. Runs without scraping. |

Public lookups honor the configured source access policy. The client spaces requests to a host by at least 1.2 seconds, caps response size and timeout, caches eligible metadata, and revalidates with ETag or Last-Modified when available. `--refresh` revalidates cached lookups. `--force` includes unchanged proposals. Dry runs avoid writing cache, proposal files, and logs. Normal runs append import results to `.sonarium/ingestion/jobs.jsonl`. YouTube responses bypass the persistent HTTP cache. The CLI accepts new adapter functions through the registry in `ingestion/adapters.py`.

The optional extraction interface in `ingestion/extraction.py` accepts an injected callable and requires an exact source quote for each proposal. The project ships without an AI provider or automatic program publication.

API references. [Wikidata data access](https://www.wikidata.org/wiki/Wikidata:Data_access/en) · [MusicBrainz API and limits](https://musicbrainz.org/doc/MusicBrainz_API) · [Carnegie Hall Linked Data](https://github.com/CarnegieHall/linked-data) · [YouTube videos.list](https://developers.google.com/youtube/v3/docs/videos/list)

## Project layout and checks

| Path | Purpose |
| --- | --- |
| `app/` | Next.js catalogue, detail pages, search, and admin routes |
| `lib/` | Validation, archive relationships, storage, search, and review |
| `data/archive.json` | Sourced, normalized demo catalogue |
| `migrations/` | PostgreSQL schema and indexes |
| `scripts/` | Migration generation and database initialization |
| `ingestion/` | Metadata adapters, CLI, and optional extraction contract |
| `public/` | Editorial image and licensed portraits |
| `tests/` | Catalogue and Python ingestion tests |

```sh
npm run test
python3 -m unittest discover -s tests
npm run typecheck
npm run lint
npm run build
```

The next collection milestone is to expand the sourced Lim discography and add complete artist collections for other priority pianists. Before opening catalogue editing to a broader team, add individual accounts and reviewer permissions.
