import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

from .adapters import ADAPTERS, Proposal
from .client import Client, MAX_BYTES


def run(args):
    root = Path(__file__).resolve().parent.parent
    directory = root / ".sonarium" / "ingestion"
    state_path = directory / "seen.json"
    existing = json.loads(state_path.read_text()) if state_path.exists() else {}
    snapshot = None
    if args.input:
        with Path(args.input).open("rb") as file:
            raw = file.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError("Snapshot exceeds the 2 MB limit.")
        snapshot = json.loads(raw)
    remote = snapshot is None and args.adapter not in {"artist-site", "label-site"}
    if remote and not args.contact and not (args.adapter == "youtube" and not os.environ.get("YOUTUBE_API_KEY")):
        raise ValueError("Set SONARIUM_INGEST_CONTACT or use --contact for API identification.")
    client = Client(directory / "cache", args.contact or "local snapshot", args.refresh, args.dry_run)
    output = Proposal()
    updated = {**existing}
    failures = 0
    logs = []
    for key in dict.fromkeys(args.ids):
        try:
            proposal = ADAPTERS[args.adapter](key, client, source_data=snapshot, youtube_key=os.environ.get("YOUTUBE_API_KEY"))
            # Access dates record research activity and do not make unchanged source data new.
            portable = [{**change, "row": {k: v for k, v in change["row"].items() if k != "accessed_on"}}
                        for change in proposal.changes]
            digest = sha256(json.dumps([proposal.evidence, portable], sort_keys=True).encode()).hexdigest()
            state_key = f"{args.adapter}:{key}"
            if not args.force and existing.get(state_key) == digest:
                logs.append({"key": key, "status": "unchanged"})
                continue
            updated[state_key] = digest
            output.evidence.extend(proposal.evidence)
            output.changes.extend(proposal.changes)
            logs.append({"key": key, "status": "proposed", "changes": len(proposal.changes)})
        except (ValueError, OSError, TypeError, AttributeError) as error:
            failures += 1
            logs.append({"key": key, "status": "error", "message": str(error)})
            print(f"{key}: {error}", file=sys.stderr)
    body = {"adapter": args.adapter, "payload": {"evidence": output.evidence, "changes": output.changes}}
    text = json.dumps(body, ensure_ascii=False, indent=2) + "\n"
    if args.output and not args.dry_run:
        output_path = Path(args.output).resolve()
        if not output_path.is_relative_to(root):
            raise ValueError("Use an output path inside the project.")
        output_path.write_text(text, encoding="utf-8")
        if args.adapter != "youtube":
            directory.mkdir(parents=True, exist_ok=True)
            state_path.write_text(json.dumps(updated), encoding="utf-8")
    else:
        print(text, end="")
    if not args.dry_run:
        directory.mkdir(parents=True, exist_ok=True)
        with (directory / "jobs.jsonl").open("a", encoding="utf-8") as log:
            log.write(json.dumps({"adapter": args.adapter, "at": datetime.now(timezone.utc).isoformat(), "results": logs}) + "\n")
    return 1 if failures else 0


def main():
    parser = argparse.ArgumentParser(description="Collect metadata proposals for manual Sonarium review.")
    parser.add_argument("adapter", choices=ADAPTERS)
    parser.add_argument("ids", nargs="+")
    parser.add_argument("--input", help="Use an authorized MusicBrainz JSON or Carnegie/official JSON-LD snapshot")
    parser.add_argument("--output", help="Write a review proposal inside the project")
    parser.add_argument("--contact", default=os.environ.get("SONARIUM_INGEST_CONTACT"))
    parser.add_argument("--dry-run", action="store_true", help="No output file, cache changes, or logs")
    parser.add_argument("--refresh", action="store_true", help="Revalidate cached metadata")
    parser.add_argument("--force", action="store_true", help="Include unchanged records")
    args = parser.parse_args()
    if len(args.ids) > 10 or (args.input and (len(args.ids) != 1 or args.adapter not in {"musicbrainz", "carnegie", "artist-site", "label-site"})):
        parser.error("Use at most 10 IDs or exactly one ID/URL with a supported snapshot.")
    try:
        return run(args)
    except (ValueError, OSError) as error:
        print(error, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
