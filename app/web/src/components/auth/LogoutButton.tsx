"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

export type LogoutAction = () => Promise<void>;

type LogoutButtonProps = {
  // The Server Action that ends the session. Tests pass a fake.
  action: LogoutAction;
};

// The Log out control in the app shell (F1.AC7). While the server call is
// pending the button is disabled and shows a spinner, and a second press is
// ignored. The failure path is not decided yet (see the feature plan's open
// questions): an error from the action is not caught here, so it reaches the
// error boundary of the protected pages.
export function LogoutButton({ action }: LogoutButtonProps) {
  const [, formAction, isPending] = useActionState(async (): Promise<null> => {
    await action();
    return null;
  }, null);

  // Set on submit and cleared when the pending state ends. A second press that
  // arrives before React renders the pending state is ignored here.
  const inFlight = useRef(false);

  useEffect(() => {
    if (!isPending) {
      inFlight.current = false;
    }
  }, [isPending]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // The form posts through the Server Action, never through the browser's own
    // submission.
    event.preventDefault();
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    startTransition(() => {
      formAction();
    });
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={isPending}>
      <Button type="submit" variant="ghost" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
        ) : (
          <LogOut aria-hidden="true" />
        )}
        Log out
      </Button>
    </form>
  );
}
