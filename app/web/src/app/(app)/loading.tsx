import { logoutAction } from "@/app/(app)/actions";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Shown while the household loads (F1.AC9). The skeleton stands in for the
// household name and the empty-state panel, so the page never shows a blank screen.
export default function HomeLoading() {
  return (
    <AppShell
      variant="household"
      title="Home"
      logoutSlot={<LogoutButton action={logoutAction} />}
    >
      <div aria-busy="true" className="flex flex-col gap-6">
        <Skeleton className="h-6 w-48" />
        <Card>
          <CardContent className="flex flex-col gap-3 pt-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-64" />
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
