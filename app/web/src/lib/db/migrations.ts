// Migration runner. It takes the database and the file source as parameters,
// so the unit tests run it against a fake and never open a real file.

export interface Migration {
  name: string;
  sql: string;
}

export interface MigrationStatement {
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

// The part of a better-sqlite3 database the runner uses.
export interface MigrationDatabase {
  exec(sql: string): unknown;
  prepare(sql: string): MigrationStatement;
  transaction(fn: () => void): () => void;
}

// The file source: lists file names in a folder and reads one of them.
export interface MigrationSource {
  listFiles(): string[];
  readFile(name: string): string;
}

const CREATE_TRACKING_TABLE =
  "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)";
const SELECT_APPLIED = "SELECT name FROM schema_migrations";
const INSERT_APPLIED = "INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)";

// Reads the *.sql files from the source, in sorted order.
export function loadMigrations(source: MigrationSource): Migration[] {
  return source
    .listFiles()
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: source.readFile(name) }));
}

// Applies each migration that is not yet recorded in schema_migrations, in
// sorted order. Each one runs in its own transaction together with its record,
// so a failed migration leaves nothing behind. Returns the names applied now.
export function applyMigrations(
  db: MigrationDatabase,
  migrations: readonly Migration[],
  clock: () => Date,
): string[] {
  db.exec(CREATE_TRACKING_TABLE);
  const applied = new Set(
    (db.prepare(SELECT_APPLIED).all() as Array<{ name: string }>).map((row) => row.name),
  );

  const newlyApplied: string[] = [];
  const ordered = [...migrations].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const migration of ordered) {
    if (applied.has(migration.name)) {
      continue;
    }
    db.transaction(() => {
      db.exec(migration.sql);
      db.prepare(INSERT_APPLIED).run(migration.name, clock().toISOString());
    })();
    newlyApplied.push(migration.name);
  }
  return newlyApplied;
}
