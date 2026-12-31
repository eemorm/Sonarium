CREATE SCHEMA IF NOT EXISTS sonarium;

REVOKE ALL ON SCHEMA sonarium FROM PUBLIC;

CREATE TABLE sonarium.sources (
  "id" text PRIMARY KEY,
  "title" text NOT NULL,
  "url" text NOT NULL,
  "publisher" text,
  "accessed_on" text,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (url)
);

CREATE TABLE sonarium.artists (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "nationality" text,
  "instrument" text,
  "biography" text,
  "photo_url" text,
  "photo_credit" text,
  "website" text,
  "streaming_url" text,
  "featured" boolean NOT NULL,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.artists (source_id);

CREATE TABLE sonarium.artist_aliases (
  "id" text PRIMARY KEY,
  "artist_id" text NOT NULL REFERENCES sonarium.artists(id) DEFERRABLE INITIALLY DEFERRED,
  "name" text NOT NULL,
  "language" text,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (artist_id, name)
);

CREATE INDEX ON sonarium.artist_aliases (artist_id);

CREATE TABLE sonarium.composers (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "aliases" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.composers (source_id);

CREATE TABLE sonarium.compositions (
  "id" text PRIMARY KEY,
  "composer_id" text NOT NULL REFERENCES sonarium.composers(id) DEFERRABLE INITIALLY DEFERRED,
  "title" text NOT NULL,
  "catalog" text,
  "musical_key" text,
  "aliases" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (composer_id, title, catalog)
);

CREATE INDEX ON sonarium.compositions (source_id);

CREATE INDEX ON sonarium.compositions (composer_id);

CREATE TABLE sonarium.composition_titles (
  "id" text PRIMARY KEY,
  "composition_id" text NOT NULL REFERENCES sonarium.compositions(id) DEFERRABLE INITIALLY DEFERRED,
  "title" text NOT NULL,
  "language" text NOT NULL,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (composition_id, language, title)
);

CREATE INDEX ON sonarium.composition_titles (composition_id);

CREATE TABLE sonarium.movements (
  "id" text PRIMARY KEY,
  "composition_id" text NOT NULL REFERENCES sonarium.compositions(id) DEFERRABLE INITIALLY DEFERRED,
  "position" integer NOT NULL,
  "title" text NOT NULL,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (composition_id, position)
);

CREATE INDEX ON sonarium.movements (composition_id);

CREATE TABLE sonarium.venues (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "city" text,
  "country" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.venues (source_id);

CREATE TABLE sonarium.orchestras (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.orchestras (source_id);

CREATE TABLE sonarium.concerts (
  "id" text PRIMARY KEY,
  "title" text NOT NULL,
  "event_date" text,
  "venue_id" text REFERENCES sonarium.venues(id) DEFERRABLE INITIALLY DEFERRED,
  "status" text NOT NULL CHECK ("status" IN ('documented', 'scheduled', 'cancelled', 'unverified')),
  "program_status" text NOT NULL CHECK ("program_status" IN ('complete', 'partial', 'unknown')),
  "notes" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.concerts (source_id);

CREATE INDEX ON sonarium.concerts (venue_id);

CREATE TABLE sonarium.concert_participants (
  "id" text PRIMARY KEY,
  "concert_id" text NOT NULL REFERENCES sonarium.concerts(id) DEFERRABLE INITIALLY DEFERRED,
  "artist_id" text REFERENCES sonarium.artists(id) DEFERRABLE INITIALLY DEFERRED,
  "orchestra_id" text REFERENCES sonarium.orchestras(id) DEFERRABLE INITIALLY DEFERRED,
  "role" text NOT NULL,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (concert_id, artist_id, orchestra_id, role),
  CHECK ((artist_id IS NULL) <> (orchestra_id IS NULL))
);

CREATE INDEX ON sonarium.concert_participants (concert_id);

CREATE INDEX ON sonarium.concert_participants (artist_id);

CREATE INDEX ON sonarium.concert_participants (orchestra_id);

CREATE TABLE sonarium.concert_program_entries (
  "id" text PRIMARY KEY,
  "concert_id" text NOT NULL REFERENCES sonarium.concerts(id) DEFERRABLE INITIALLY DEFERRED,
  "composition_id" text REFERENCES sonarium.compositions(id) DEFERRABLE INITIALLY DEFERRED,
  "movement_id" text REFERENCES sonarium.movements(id) DEFERRABLE INITIALLY DEFERRED,
  "position" integer NOT NULL,
  "encore" boolean NOT NULL,
  "as_listed" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (concert_id, position)
);

CREATE INDEX ON sonarium.concert_program_entries (source_id);

CREATE INDEX ON sonarium.concert_program_entries (concert_id);

CREATE INDEX ON sonarium.concert_program_entries (composition_id);

CREATE INDEX ON sonarium.concert_program_entries (movement_id);

CREATE TABLE sonarium.performances (
  "id" text PRIMARY KEY,
  "composition_id" text NOT NULL REFERENCES sonarium.compositions(id) DEFERRABLE INITIALLY DEFERRED,
  "program_entry_id" text REFERENCES sonarium.concert_program_entries(id) DEFERRABLE INITIALLY DEFERRED,
  "performed_on" text,
  "verification" text NOT NULL CHECK ("verification" IN ('verified', 'unverified', 'disputed')),
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE (program_entry_id)
);

CREATE INDEX ON sonarium.performances (source_id);

CREATE INDEX ON sonarium.performances (composition_id);

CREATE INDEX ON sonarium.performances (program_entry_id);

CREATE TABLE sonarium.performance_artists (
  "id" text PRIMARY KEY,
  "performance_id" text NOT NULL REFERENCES sonarium.performances(id) DEFERRABLE INITIALLY DEFERRED,
  "artist_id" text NOT NULL REFERENCES sonarium.artists(id) DEFERRABLE INITIALLY DEFERRED,
  "role" text NOT NULL,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (performance_id, artist_id, role)
);

CREATE INDEX ON sonarium.performance_artists (performance_id);

CREATE INDEX ON sonarium.performance_artists (artist_id);

CREATE TABLE sonarium.recordings (
  "id" text PRIMARY KEY,
  "title" text NOT NULL,
  "concert_id" text REFERENCES sonarium.concerts(id) DEFERRABLE INITIALLY DEFERRED,
  "recorded_on" text,
  "published_on" text,
  "setting" text NOT NULL CHECK ("setting" IN ('live', 'studio', 'unknown')),
  "medium" text NOT NULL CHECK ("medium" IN ('audio', 'video', 'unknown')),
  "coverage" text NOT NULL CHECK ("coverage" IN ('complete', 'partial', 'unknown')),
  "duration_seconds" integer,
  "original_platform" text,
  "verification" text NOT NULL CHECK ("verification" IN ('verified', 'unverified', 'disputed')),
  "notes" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.recordings (source_id);

CREATE INDEX ON sonarium.recordings (concert_id);

CREATE TABLE sonarium.recording_links (
  "id" text PRIMARY KEY,
  "recording_id" text NOT NULL REFERENCES sonarium.recordings(id) DEFERRABLE INITIALLY DEFERRED,
  "title" text NOT NULL,
  "url" text NOT NULL,
  "availability" text NOT NULL CHECK ("availability" IN ('listed', 'unavailable', 'unknown')),
  "checked_on" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (recording_id, url)
);

CREATE INDEX ON sonarium.recording_links (source_id);

CREATE INDEX ON sonarium.recording_links (recording_id);

CREATE TABLE sonarium.recording_segments (
  "id" text PRIMARY KEY,
  "recording_id" text NOT NULL REFERENCES sonarium.recordings(id) DEFERRABLE INITIALLY DEFERRED,
  "performance_id" text NOT NULL REFERENCES sonarium.performances(id) DEFERRABLE INITIALLY DEFERRED,
  "movement_id" text REFERENCES sonarium.movements(id) DEFERRABLE INITIALLY DEFERRED,
  "start_seconds" integer,
  "end_seconds" integer,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.recording_segments (source_id);

CREATE INDEX ON sonarium.recording_segments (recording_id);

CREATE INDEX ON sonarium.recording_segments (performance_id);

CREATE INDEX ON sonarium.recording_segments (movement_id);

CREATE TABLE sonarium.record_labels (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "website" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.record_labels (source_id);

CREATE TABLE sonarium.albums (
  "id" text PRIMARY KEY,
  "title" text NOT NULL,
  "label_id" text REFERENCES sonarium.record_labels(id) DEFERRABLE INITIALLY DEFERRED,
  "released_on" text,
  "cover_url" text,
  "cover_credit" text,
  "purchase_url" text,
  "streaming_url" text,
  "source_id" text REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.albums (source_id);

CREATE INDEX ON sonarium.albums (label_id);

CREATE TABLE sonarium.album_artists (
  "id" text PRIMARY KEY,
  "album_id" text NOT NULL REFERENCES sonarium.albums(id) DEFERRABLE INITIALLY DEFERRED,
  "artist_id" text NOT NULL REFERENCES sonarium.artists(id) DEFERRABLE INITIALLY DEFERRED,
  "role" text NOT NULL,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (album_id, artist_id, role)
);

CREATE INDEX ON sonarium.album_artists (album_id);

CREATE INDEX ON sonarium.album_artists (artist_id);

CREATE TABLE sonarium.album_tracks (
  "id" text PRIMARY KEY,
  "album_id" text NOT NULL REFERENCES sonarium.albums(id) DEFERRABLE INITIALLY DEFERRED,
  "disc" integer NOT NULL,
  "position" integer NOT NULL,
  "title" text NOT NULL,
  "recording_id" text REFERENCES sonarium.recordings(id) DEFERRABLE INITIALLY DEFERRED,
  "composition_id" text REFERENCES sonarium.compositions(id) DEFERRABLE INITIALLY DEFERRED,
  "movement_id" text REFERENCES sonarium.movements(id) DEFERRABLE INITIALLY DEFERRED,
  "duration_seconds" integer,
  _added bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE NULLS NOT DISTINCT (album_id, disc, position)
);

CREATE INDEX ON sonarium.album_tracks (album_id);

CREATE INDEX ON sonarium.album_tracks (recording_id);

CREATE INDEX ON sonarium.album_tracks (composition_id);

CREATE INDEX ON sonarium.album_tracks (movement_id);

CREATE TABLE sonarium.verification_records (
  "id" text PRIMARY KEY,
  "entity_table" text NOT NULL,
  "entity_id" text NOT NULL,
  "source_id" text NOT NULL REFERENCES sonarium.sources(id) DEFERRABLE INITIALLY DEFERRED,
  "status" text NOT NULL CHECK ("status" IN ('verified', 'unverified', 'disputed')),
  "notes" text,
  "checked_on" text NOT NULL,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE INDEX ON sonarium.verification_records (source_id);

CREATE TABLE sonarium.import_jobs (
  "id" text PRIMARY KEY,
  "adapter" text NOT NULL,
  "created_on" text NOT NULL,
  "state" text NOT NULL CHECK ("state" IN ('pending', 'approved', 'rejected')),
  "payload" jsonb NOT NULL,
  "notes" text,
  _added bigint GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE sonarium.search_documents (
  kind text NOT NULL, id text NOT NULL, title text NOT NULL, subtitle text NOT NULL,
  terms text[] NOT NULL, primary_terms text[] NOT NULL, PRIMARY KEY (kind, id)
);
CREATE INDEX ON sonarium.search_documents USING gin (terms);
CREATE INDEX ON sonarium.concerts (event_date);
CREATE INDEX ON sonarium.recordings (published_on);
CREATE INDEX ON sonarium.verification_records (entity_table, entity_id);
