"use client";

import { CircleAlert } from "lucide-react";
import { logoutAction } from "@/app/(app)/actions";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type HomeErrorProps = {
  // The thrown error is not shown: the page shows only the fixed message (F1.AC10).
  error: Error & { digest?: string };
  // Re-renders the protected layout and page, so the household lookup runs again.
  reset: () => void;
};

// Shown when the household cannot load (F1.AC10). The message and Retry are the
// only content; no raw error, status code or stack trace reaches the page.
export default function HomeError({ reset }: HomeErrorProps) {
  return (
    <AppShell
      variant="household"
      title="Home"
      logoutSlot={<LogoutButton action={logoutAction} />}
    >
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <p role="alert" className="flex items-center gap-2 text-sm font-medium text-destructive">
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            <span>Could not load your household. Try again.</span>
          </p>
          <div>
            <Button type="button" onClick={() => reset()}>
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
