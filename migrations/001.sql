CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY,
  name varchar(22) NOT NULL,
  xp integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  games integer NOT NULL DEFAULT 0,
  outfit jsonb,
  settings jsonb
);
CREATE TABLE IF NOT EXISTS matches (
  id uuid PRIMARY KEY,
  code varchar(6) NOT NULL,
  round integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS results (
  match_id uuid REFERENCES matches(id),
  profile_id uuid REFERENCES profiles(id),
  role text NOT NULL CHECK (role IN ('seeker','hider')),
  won boolean NOT NULL,
  xp integer NOT NULL,
  PRIMARY KEY (match_id, profile_id)
);
CREATE INDEX IF NOT EXISTS results_profile_idx ON results(profile_id);
