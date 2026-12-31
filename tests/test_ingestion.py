import unittest

from ingestion.adapters import carnegie, musicbrainz, official_snapshot, wikidata, youtube
from ingestion.extraction import extract_for_review, ExtractedWork


class AdaptersTest(unittest.TestCase):
    def test_carnegie_builds_unverified_review_proposal(self):
        graph = {"@graph": [
            {"@id": "http://data.carnegiehall.org/events/71691", "rdfs:label": "Yunchan Lim, Piano",
             "http://schema.org/startDate": [{"@value": "2024-02-21T20:00:00"}]},
        ]}
        proposal = carnegie("71691", lambda _: self.fail("offline snapshot"), source_data=graph)
        self.assertEqual(proposal.changes[1]["row"]["event_date"], "2024-02-21")
        self.assertEqual(proposal.changes[1]["row"]["status"], "unverified")

    def test_musicbrainz_deduplicates_aliases_and_preserves_source(self):
        key = "6b62972a-f8f9-4fdc-9512-7404718a19c3"
        proposal = musicbrainz(key, lambda _: {"id": key, "name": "Yunchan Lim",
                                               "aliases": [{"name": "임윤찬"}, {"name": "임윤찬"}]})
        self.assertEqual(len(proposal.changes), 3)
        self.assertEqual(proposal.changes[1]["row"]["source_id"], proposal.changes[0]["row"]["id"])

    def test_wikidata_records_evidence_without_creating_artist(self):
        proposal = wikidata("Q112685630", lambda _: {"entities": {"Q112685630": {
            "labels": {"en": {"value": "Yunchan Lim"}}}}})
        self.assertEqual(proposal.evidence[0]["title"], "Yunchan Lim")
        self.assertEqual(proposal.changes, [])

    def test_youtube_requires_api_credentials(self):
        with self.assertRaisesRegex(ValueError, "YOUTUBE_API_KEY"):
            youtube("DPJL488cfRw", lambda _: self.fail("must have a key"))

    def test_official_source_uses_snapshot_only(self):
        with self.assertRaisesRegex(ValueError, "snapshot|export"):
            official_snapshot("https://example.org", lambda _: self.fail("no scraping"))

    def test_extraction_requires_exact_evidence(self):
        entries = extract_for_review("Chopin: Études", lambda text: [ExtractedWork(1, text, "Études", "Chopin")])
        self.assertEqual(entries[0].composer, "Chopin")
        with self.assertRaisesRegex(ValueError, "exact quote"):
            extract_for_review("Chopin: Études", lambda _: [ExtractedWork(1, "missing", "Études")])


if __name__ == "__main__":
    unittest.main()
