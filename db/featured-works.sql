CREATE TABLE IF NOT EXISTS featured_works(
 item TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
 rank INTEGER NOT NULL CHECK(rank BETWEEN 1 AND 20),
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS featured_rank ON featured_works(rank,expires_at);
