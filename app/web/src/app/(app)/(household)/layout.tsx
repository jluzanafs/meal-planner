import type { ReactNode } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AppShell } from "@/components/layout/AppShell";
import { logoutAction } from "@/app/(app)/actions";
import { requireSignedInHousehold } from "@/app/(app)/session-context";

// The protected layout (F1.R4, F1.R7, F1.AC7). It runs the guard, so a logged-out
// visit is redirected to /login, and renders the household app shell with the
// household name and the Log out control. It sits in its own route group under
// (app) so that the (app) error.tsx catches a failed household lookup: an error
// boundary does not wrap the layout of its own segment.
export default async function HouseholdLayout({ children }: { children: ReactNode }) {
  const household = await requireSignedInHousehold();

  return (
    <AppShell
      variant="household"
      title="Home"
      householdName={household.name}
      logoutSlot={<LogoutButton action={logoutAction} />}
    >
      {children}
    </AppShell>
  );
}
