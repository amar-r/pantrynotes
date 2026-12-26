CREATE TABLE deliveries (
  sent INTEGER PRIMARY KEY,
  account TEXT NOT NULL,
  network TEXT NOT NULL,
  proof TEXT,
  tries INTEGER DEFAULT 0,
  pause_until INTEGER DEFAULT 0
);
CREATE INDEX by_account ON deliveries(account, sent);
CREATE INDEX by_network ON deliveries(network, sent);
CREATE INDEX by_pause ON deliveries(pause_until);
CREATE TABLE sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX by_expiry ON sessions(expires);
CREATE TABLE reviews (
  account TEXT NOT NULL,
  recipe INTEGER NOT NULL CHECK(recipe IN (2,3,4,5,6,8,10,11)),
  stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
  nickname TEXT NOT NULL,
  comment TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY(account, recipe)
);
