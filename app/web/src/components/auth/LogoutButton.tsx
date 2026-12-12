"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { CircleAlert, LoaderCircle, LogOut } from "lucide-react";
import type { LogoutFailure } from "@/lib/auth/logout";
import { Button } from "@/components/ui/button";
import { SERVER_ERROR } from "@/lib/messages";

// The Server Action resolves to a failure when the session could not be ended, and
// to nothing (or null) otherwise. On success the action redirects, so the page is
// left and no result comes back.
export type LogoutAction = () => Promise<LogoutFailure | null | void>;

// Next.js signals a redirect from a Server Action by throwing an error whose
// digest starts with NEXT_REDIRECT. That must pass through unchanged.
function isRedirectSignal(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}

type LogoutButtonProps = {
  // The Server Action that ends the session. Tests pass a fake.
  action: LogoutAction;
};

// The Log out control in the app shell (F1.AC7, F1.AC14). While the server call is
// pending the button is disabled and shows a spinner, and a second press is ignored.
// When the server cannot end the session, the form-level message is shown above the
// button in an aria-live region (F1.AC14). The person stays on the page and the
// button is enabled again, so they can press Log out again.
export function LogoutButton({ action }: LogoutButtonProps) {
  const [failure, formAction, isPending] = useActionState(
    async (): Promise<LogoutFailure | null> => {
      try {
        const result = await action();
        return result === undefined || result === null ? null : result;
      } catch (error) {
        // A successful logout redirects by throwing; that must pass through.
        if (isRedirectSignal(error)) {
          throw error;
        }
        // The request never reached the server (a network failure).
        return { message: SERVER_ERROR };
      }
    },
    null,
  );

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
    <form onSubmit={handleSubmit} aria-busy={isPending} className="flex flex-col items-end gap-2">
      {/* The region is always in the page so that a message added later is announced. */}
      <div aria-live="polite" className="empty:hidden">
        {failure !== null ? (
          <p className="flex items-center gap-2 text-sm font-medium text-destructive">
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            <span>{failure.message}</span>
          </p>
        ) : null}
      </div>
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
