CREATE TABLE genres (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(80) NOT NULL UNIQUE
);
CREATE TABLE books (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title varchar(200) NOT NULL CHECK (length(trim(title)) > 0),
  author varchar(150) NOT NULL CHECK (length(trim(author)) > 0),
  genre_id integer NOT NULL REFERENCES genres(id) ON DELETE RESTRICT,
  status varchar(12) NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'reading', 'finished')),
  pages integer NOT NULL CHECK (pages BETWEEN 1 AND 100000),
  pages_read integer NOT NULL DEFAULT 0 CHECK (pages_read BETWEEN 0 AND pages),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'planned' AND pages_read = 0) OR
         (status = 'reading' AND pages_read < pages) OR
         (status = 'finished' AND pages_read = pages))
);
CREATE INDEX books_genre_idx ON books(genre_id);
