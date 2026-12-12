import { describe, expect, it } from "vitest";
import {
  applyMigrations,
  loadMigrations,
  type Migration,
  type MigrationDatabase,
  type MigrationStatement,
} from "@/lib/db/migrations";

// A fake database. It keeps the executed SQL and the schema_migrations rows in
// memory, and a transaction that throws restores both. No file, no real engine.
class FakeDatabase implements MigrationDatabase {
  executed: string[] = [];
  rows: Array<{ name: string; applied_at: string }> = [];
  events: string[] = [];
  failOnSql: string | undefined;

  exec(sql: string): unknown {
    if (sql === this.failOnSql) {
      throw new Error("fake migration failed");
    }
    this.executed.push(sql);
    return this;
  }

  prepare(sql: string): MigrationStatement {
    return {
      all: () => (sql.startsWith("SELECT name") ? this.rows.map((row) => ({ name: row.name })) : []),
      run: (...params: unknown[]) => {
        if (sql.startsWith("INSERT INTO schema_migrations")) {
          this.rows.push({ name: String(params[0]), applied_at: String(params[1]) });
        }
        return { changes: 1 };
      },
    };
  }

  transaction(fn: () => void): () => void {
    return () => {
      const executedBefore = this.executed.length;
      const rowsBefore = this.rows.map((row) => ({ ...row }));
      this.events.push("begin");
      try {
        fn();
        this.events.push("commit");
      } catch (error) {
        this.executed.length = executedBefore;
        this.rows = rowsBefore;
        this.events.push("rollback");
        throw error;
      }
    };
  }
}

const FIXED_NOW = new Date("2026-12-13T09:30:00.000Z");
const clock = () => FIXED_NOW;

const FIRST: Migration = { name: "0001_first.sql", sql: "CREATE TABLE first (id TEXT);" };
const SECOND: Migration = { name: "0002_second.sql", sql: "CREATE TABLE second (id TEXT);" };

describe("migration runner", () => {
  it("F1.AC1 migration runner applies each migration once, in order", () => {
    const db = new FakeDatabase();

    // Given out of order on purpose: the runner must still apply 0001 before 0002.
    const applied = applyMigrations(db, [SECOND, FIRST], clock);

    expect(applied).toEqual(["0001_first.sql", "0002_second.sql"]);
    const migrationSql = db.executed.filter((sql) => sql === FIRST.sql || sql === SECOND.sql);
    expect(migrationSql).toEqual([FIRST.sql, SECOND.sql]);
    expect(db.rows.map((row) => row.name)).toEqual(["0001_first.sql", "0002_second.sql"]);
    expect(db.rows[0].applied_at).toBe("2026-12-13T09:30:00.000Z");
    expect(db.events).toEqual(["begin", "commit", "begin", "commit"]);

    // A second run finds both recorded and applies nothing.
    const secondRun = applyMigrations(db, [FIRST, SECOND], clock);
    expect(secondRun).toEqual([]);
    expect(db.executed.filter((sql) => sql === FIRST.sql)).toHaveLength(1);
    expect(db.executed.filter((sql) => sql === SECOND.sql)).toHaveLength(1);
    expect(db.rows).toHaveLength(2);
  });

  it("F1.AC1 a failing migration rolls back its own transaction and is not recorded", () => {
    const db = new FakeDatabase();
    db.failOnSql = SECOND.sql;

    expect(() => applyMigrations(db, [FIRST, SECOND], clock)).toThrow("fake migration failed");

    expect(db.rows.map((row) => row.name)).toEqual(["0001_first.sql"]);
    expect(db.executed).not.toContain(SECOND.sql);
    expect(db.events).toEqual(["begin", "commit", "begin", "rollback"]);
  });

  it("F1.AC1 loads only .sql files, in sorted order, from the source", () => {
    const files: Record<string, string> = {
      "0002_second.sql": SECOND.sql,
      "notes.txt": "not a migration",
      "0001_first.sql": FIRST.sql,
    };

    const loaded = loadMigrations({
      listFiles: () => Object.keys(files),
      readFile: (name) => files[name],
    });

    expect(loaded).toEqual([FIRST, SECOND]);
  });
});
