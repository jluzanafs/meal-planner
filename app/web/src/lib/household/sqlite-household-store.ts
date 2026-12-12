// SQLite adapter for the household lookup (F1). The query passes its value as a
// parameter; no value is joined into the SQL text. It is checked by code review,
// not by unit tests.

import type { SqliteQueryDatabase } from "@/lib/auth/sqlite-store";
import type { HouseholdRow, HouseholdStore } from "@/lib/household/household-store";

const SELECT_HOUSEHOLD_BY_ID = "SELECT id, name, created_at FROM household WHERE id = ?";

type HouseholdDbRow = { id: string; name: string; created_at: string };

export function createSqliteHouseholdStore(db: SqliteQueryDatabase): HouseholdStore {
  const selectHousehold = db.prepare(SELECT_HOUSEHOLD_BY_ID);

  return {
    findHouseholdById(householdId: string): HouseholdRow | null {
      const row = selectHousehold.get(householdId) as HouseholdDbRow | undefined;
      if (row === undefined) {
        return null;
      }
      return { id: row.id, name: row.name, createdAt: row.created_at };
    },
  };
}
