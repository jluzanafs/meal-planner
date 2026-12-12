// Household lookup for the signed-in person (F1.R4, F1.R7, F1.AC12). The id
// always comes from the verified session (the guard's result), never from the
// URL or a form. The lookup takes that id and passes it to the store, which
// filters by it.

export type HouseholdRow = {
  id: string;
  name: string;
  createdAt: string;
};

// The query the household lookup makes. The store must filter by householdId.
export interface HouseholdStore {
  findHouseholdById(householdId: string): HouseholdRow | null;
}

// The part of a guard success the lookup needs. Only the session supplies it.
export type SignedInSession = {
  householdId: string;
};

// The pages a household may return to after login (R6). In F1 the only page
// is the home page.
export const HOUSEHOLD_PAGES: readonly string[] = ["/"];

// Returns the signed-in household, or null when no household row has that id.
// The only id passed to the store is the one from the session.
export function findSignedInHousehold(
  session: SignedInSession,
  store: HouseholdStore,
): HouseholdRow | null {
  return store.findHouseholdById(session.householdId);
}
