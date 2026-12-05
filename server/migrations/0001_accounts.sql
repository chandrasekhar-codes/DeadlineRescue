CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  google_subject TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE workspaces (
  google_subject TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL
);
