"""Limited requests with persistent cache, conditional revalidation and safe logs."""
from hashlib import sha256
import json
from pathlib import Path
from time import monotonic, sleep, time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser

MAX_BYTES = 2_000_000


class Client:
    def __init__(self, directory: Path, contact: str, refresh: bool, dry_run: bool):
        self.directory = directory
        self.agent = f"Sonarium/0.1 ({contact})"
        self.refresh = refresh
        self.dry_run = dry_run
        self.last_request: dict[str, float] = {}
        self.robots: dict[str, RobotFileParser] = {}

    def request(self, url, headers=None):
        host = urlsplit(url).netloc
        old = self.last_request.get(host, 0)
        sleep(max(0, 1.2 - (monotonic() - old)))
        self.last_request[host] = monotonic()
        return urlopen(Request(url, headers={"User-Agent": self.agent, **(headers or {})}), timeout=12)

    def permitted(self, url):
        parts = urlsplit(url)
        home = f"{parts.scheme}://{parts.netloc}"
        if home not in self.robots:
            policy = RobotFileParser(home + "/robots.txt")
            try:
                with self.request(policy.url) as response:
                    content = response.read(256_001)
                    if len(content) > 256_000:
                        raise ValueError("Robots policy exceeded the size limit.")
                    policy.parse(content.decode("utf-8", errors="replace").splitlines())
            except HTTPError as error:
                if error.code not in (404, 410):
                    raise ValueError(f"Robots policy unavailable (HTTP {error.code}).") from None
                policy.parse([])
            self.robots[home] = policy
        if not self.robots[home].can_fetch("Sonarium", url):
            raise ValueError("The source robots policy disallows this request.")

    def __call__(self, url, headers=None, cache=True, api=False):
        cache_path = self.directory / (sha256(url.encode()).hexdigest() + ".json")
        previous = json.loads(cache_path.read_text()) if cache and cache_path.exists() else {}
        if previous and not self.refresh and time() - previous["at"] < 86400:
            return previous["body"]
        if not api:
            self.permitted(url)
        request_headers = {"Accept": "application/json, application/ld+json", **(headers or {})}
        if previous.get("etag"):
            request_headers["If-None-Match"] = previous["etag"]
        if previous.get("modified"):
            request_headers["If-Modified-Since"] = previous["modified"]
        try:
            with self.request(url, request_headers) as response:
                raw = response.read(MAX_BYTES + 1)
                if len(raw) > MAX_BYTES:
                    raise ValueError("Source exceeded the metadata response limit.")
                value = {"at": time(), "body": json.loads(raw), "etag": response.headers.get("ETag"),
                         "modified": response.headers.get("Last-Modified")}
        except HTTPError as error:
            if error.code != 304 or not previous:
                raise ValueError(f"{urlsplit(url).netloc} returned HTTP {error.code}.") from None
            value = {**previous, "at": time()}
        if cache and not self.dry_run:
            self.directory.mkdir(parents=True, exist_ok=True)
            temporary = cache_path.with_suffix(".tmp")
            temporary.write_text(json.dumps(value))
            temporary.replace(cache_path)
        return value["body"]
