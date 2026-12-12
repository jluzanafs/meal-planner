"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useRef,
  type FormEvent,
} from "react";
import { CircleAlert, Info, LoaderCircle } from "lucide-react";
import { PasswordField } from "@/components/auth/PasswordField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { INITIAL_LOGIN_STATE, type LoginFormState } from "@/app/login/form-state";
import { SERVER_ERROR } from "@/lib/messages";

export type LoginAction = (
  previous: LoginFormState,
  formData: FormData,
) => Promise<LoginFormState>;

type LoginFormProps = {
  // The Server Action that logs the person in. Tests pass a fake.
  action: LoginAction;
  // The page the person was sent from, carried in a hidden field. The server
  // checks it against the allowed pages before using it.
  next?: string;
  // The status line above the form ("You are logged out." or "Log in to continue.").
  statusMessage?: string;
};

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

// When the request never reaches the server (a network failure), the action
// promise rejects. Show the form-level message instead of an unhandled error.
function withFailureMessage(action: LoginAction): LoginAction {
  return async (previous, formData) => {
    try {
      return await action(previous, formData);
    } catch (error) {
      if (isRedirectSignal(error)) {
        throw error;
      }
      return { status: "error", message: SERVER_ERROR };
    }
  };
}

function FieldMessage({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex items-center gap-2 text-sm font-medium text-destructive">
      <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

// The log-in form (F1.AC6, AC7, AC11). A failed login shows its form-level
// message above the fields, keeps the email and clears the password. A blank
// field shows its message under the field and gets focus. The submit button is
// pending, and cannot be pressed twice, while the Server Action runs.
export function LoginForm({ action, next, statusMessage }: LoginFormProps) {
  const submitAction = useMemo(() => withFailureMessage(action), [action]);
  const [state, formAction, isPending] = useActionState(
    submitAction,
    INITIAL_LOGIN_STATE,
  );
  const current: LoginFormState = state ?? INITIAL_LOGIN_STATE;

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // Set on submit and cleared when the pending state ends. A second press that
  // arrives before React renders the pending state is ignored here.
  const inFlight = useRef(false);

  useEffect(() => {
    if (!isPending) {
      inFlight.current = false;
    }
  }, [isPending]);

  useEffect(() => {
    if (current.status !== "error") {
      return;
    }
    // The password is cleared after any failed log-in; the email is kept.
    if (passwordRef.current !== null) {
      passwordRef.current.value = "";
    }
    // Focus the field the error belongs to. A form-level error has no field.
    if (current.field === "email") {
      emailRef.current?.focus();
    } else if (current.field === "password") {
      passwordRef.current?.focus();
    }
  }, [current]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // The form posts through the Server Action, never through the browser's own
    // submission, so the password is not put in the URL.
    event.preventDefault();
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  }

  const emailError = current.field === "email" ? current.message : undefined;
  const passwordError = current.field === "password" ? current.message : undefined;
  const formError = current.status === "error" && current.field === undefined ? current.message : undefined;

  return (
    <div className="flex flex-col gap-6">
      {statusMessage === undefined ? null : (
        <p role="status" className="flex items-center gap-2 text-sm text-foreground">
          <Info aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span>{statusMessage}</span>
        </p>
      )}
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit}
        aria-busy={isPending}
        className="flex flex-col gap-6"
      >
        <div aria-live="polite">
          {formError === undefined ? null : (
            <Alert variant="destructive">
              <CircleAlert aria-hidden="true" />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="login-email">
            Email
            <span aria-hidden="true" className="text-destructive">
              {" *"}
            </span>
            <span className="sr-only"> (required)</span>
          </Label>
          <Input
            ref={emailRef}
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-required="true"
            aria-invalid={emailError === undefined ? undefined : "true"}
            aria-describedby={emailError === undefined ? undefined : "login-email-error"}
            className="aria-[invalid=true]:border-destructive"
          />
          {emailError === undefined ? null : (
            <FieldMessage id="login-email-error" message={emailError} />
          )}
        </div>

        <PasswordField
          ref={passwordRef}
          id="login-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          error={passwordError}
          errorId="login-password-error"
        />

        {next === undefined ? null : <input type="hidden" name="next" value={next} />}

        <Button type="submit" disabled={isPending} className="w-full sm:w-auto sm:self-end">
          {isPending ? (
            <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
          ) : null}
          {isPending ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </div>
  );
}
