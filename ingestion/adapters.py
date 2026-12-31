"""Bounded metadata adapters. A Collect callable returns decoded JSON."""
from dataclasses import dataclass, field
from datetime import date
from typing import Callable
from urllib.parse import urlsplit
import re


@dataclass
class Proposal:
    evidence: list[dict] = field(default_factory=list)
    changes: list[dict] = field(default_factory=list)

    def cite(self, key, url, title, notes=None):
        parsed = urlsplit(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("A public HTTP source URL is required.")
        self.evidence.append(dict(key=key, url=url, title=short_text(title), notes=notes[:12000] if notes else None))

    def row(self, table, **row):
        self.changes.append(dict(table=table, row=row))


def short_text(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("The source did not provide an expected text field.")
    return value.strip()[:500]


def validate_id(value, pattern):
    if not re.fullmatch(pattern, value):
        raise ValueError("Invalid source identifier.")


def musicbrainz(key, collect, source_data=None, **_):
    validate_id(key, r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
    url = f"https://musicbrainz.org/artist/{key}"
    body = source_data if source_data is not None else collect(f"https://musicbrainz.org/ws/2/artist/{key}?fmt=json&inc=aliases")
    if body.get("id") != key:
        raise ValueError("MusicBrainz returned a different artist ID.")
    name = short_text(body.get("name"))
    source = "mb-" + key
    proposal = Proposal()
    proposal.cite(key, url, name, "MusicBrainz artist lookup. Confirm identity before creating or linking an artist.")
    proposal.row("sources", id=source, url=url, title=name, publisher="MusicBrainz", accessed_on=date.today().isoformat())
    proposal.row("artists", id=source, name=name, featured=False, source_id=source)
    seen = {name}
    for alias in body.get("aliases", [])[:30]:
        alias_name = short_text(alias.get("name"))
        if alias_name not in seen:
            proposal.row("artist_aliases", id=f"{source}-{len(seen)}", artist_id=source,
                         name=alias_name, language=alias.get("locale"))
            seen.add(alias_name)
    return proposal


def wikidata(key, collect, **_):
    validate_id(key, r"Q[1-9][0-9]{0,12}")
    body = collect(f"https://www.wikidata.org/wiki/Special:EntityData/{key}.json")
    entity = body.get("entities", {}).get(key, {})
    title = entity.get("labels", {}).get("en", {}).get("value")
    description = entity.get("descriptions", {}).get("en", {}).get("value")
    aliases = [short_text(alias.get("value")) for alias in entity.get("aliases", {}).get("en", [])[:20]]
    proposal = Proposal()
    notes = "\n".join(filter(None, [description, ", ".join(aliases)]))
    proposal.cite(key, f"https://www.wikidata.org/wiki/{key}", title, notes)
    return proposal


def youtube(key, collect, youtube_key=None, **_):
    validate_id(key, r"[A-Za-z0-9_-]{11}")
    if not youtube_key:
        raise ValueError("YouTube Data API requires YOUTUBE_API_KEY. No anonymous adapter is enabled.")
    body = collect(f"https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id={key}",
                   headers={"X-Goog-Api-Key": youtube_key}, cache=False, api=True)
    item = next((item for item in body.get("items", []) if item.get("id") == key), None)
    if item is None:
        raise ValueError("No public video metadata found for that ID.")
    snippet = item.get("snippet", {})
    info = item.get("contentDetails", {})
    notes = "\n".join(short_text(value) for value in (snippet.get("channelTitle"), snippet.get("publishedAt"), info.get("duration")) if value)
    proposal = Proposal()
    proposal.cite(key, f"https://www.youtube.com/watch?v={key}", snippet.get("title"), notes)
    return proposal


def graph_nodes(data):
    if isinstance(data, list):
        for item in data:
            yield from graph_nodes(item)
    elif isinstance(data, dict):
        if "@graph" in data:
            yield from graph_nodes(data["@graph"])
        else:
            yield data


def rdf_text(node, *names):
    for name in names:
        value = node.get(name)
        if isinstance(value, list):
            value = next(iter(value), None)
        if isinstance(value, dict):
            value = value.get("@value") or value.get("@id")
        if isinstance(value, str):
            return value
    return None


def carnegie(key, collect, source_data=None, **_):
    validate_id(key, r"[0-9]{1,12}")
    base = f"https://data.carnegiehall.org/events/{key}"
    data = source_data if source_data is not None else collect(base + "/jsonld")
    def is_event(node):
        types = node.get("@type", [])
        types = [types] if isinstance(types, str) else types
        uri = node.get("@id", "")
        return (uri in (base, base.replace("https:", "http:")) or
                (not uri and any(isinstance(t, str) and t.endswith(("/Event", ":Event")) for t in types)))
    event = next((node for node in graph_nodes(data) if is_event(node)), None)
    if not event:
        raise ValueError("The JSON-LD does not identify the requested Carnegie Hall event.")
    title = short_text(rdf_text(event, "http://www.w3.org/2000/01/rdf-schema#label", "rdfs:label", "name", "label"))
    raw_date = rdf_text(event, "http://schema.org/startDate", "https://schema.org/startDate", "schema:startDate", "startDate")
    day = re.match(r"^\d{4}(?:-\d{2}(?:-\d{2})?)?", raw_date or "")
    event_date = day.group(0) if day else None
    source = f"carnegie-{key}"
    proposal = Proposal()
    proposal.cite(key, base + "/about", title, event_date)
    proposal.row("sources", id=source, url=base + "/about", title=title, publisher="Carnegie Hall Rose Archives", accessed_on=date.today().isoformat())
    proposal.row("concerts", id=source, title=title, event_date=event_date, source_id=source,
                 status="unverified", program_status="unknown")
    return proposal


def official_snapshot(key, _collect, source_data=None, **_):
    """Extract evidence from a supplied export. The file stays the operator's responsibility."""
    if source_data is None:
        raise ValueError("Supply a permitted JSON-LD export with --input. Website scraping is unavailable.")
    names = [title for node in graph_nodes(source_data)
             if (title := rdf_text(node, "name", "http://schema.org/name", "https://schema.org/name", "headline"))]
    if not names:
        raise ValueError("The JSON-LD snapshot has no name or headline.")
    proposal = Proposal()
    proposal.cite("official", key, names[0], "\n".join(names[1:20]) or None)
    return proposal


# Future adapters implement the same signature and return a Proposal.
ADAPTERS: dict[str, Callable[..., Proposal]] = {
    "musicbrainz": musicbrainz, "wikidata": wikidata, "youtube": youtube,
    "carnegie": carnegie, "artist-site": official_snapshot, "label-site": official_snapshot,
}
