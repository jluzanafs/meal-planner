"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useRef,
  type FormEvent,
} from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { PasswordField } from "@/components/auth/PasswordField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  INITIAL_REGISTER_STATE,
  type RegisterFormState,
} from "@/app/register/form-state";
import { SERVER_ERROR } from "@/lib/messages";

export type RegisterAction = (
  previous: RegisterFormState,
  formData: FormData,
) => Promise<RegisterFormState>;

type RegisterFormProps = {
  // The Server Action that registers the household. Tests pass a fake.
  action: RegisterAction;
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
function withFailureMessage(action: RegisterAction): RegisterAction {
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

// The register form (F1.AC2, AC3, AC4, AC11). Field errors sit under their
// fields, the first invalid field gets focus, a form-level message is announced
// politely, and the submit button is pending (and cannot be pressed twice)
// while the Server Action runs. Typed values stay after an error, except the
// password, which is cleared.
export function RegisterForm({ action }: RegisterFormProps) {
  const submitAction = useMemo(() => withFailureMessage(action), [action]);
  const [state, formAction, isPending] = useActionState(
    submitAction,
    INITIAL_REGISTER_STATE,
  );
  const current: RegisterFormState = state ?? INITIAL_REGISTER_STATE;

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const householdRef = useRef<HTMLInputElement>(null);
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
    // The password is never kept after an error.
    if (passwordRef.current !== null) {
      passwordRef.current.value = "";
    }
    // Focus the field the error belongs to (the first invalid field in form order).
    if (current.field === "email") {
      emailRef.current?.focus();
    } else if (current.field === "password") {
      passwordRef.current?.focus();
    } else if (current.field === "householdName") {
      householdRef.current?.focus();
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
  const householdError = current.field === "householdName" ? current.message : undefined;
  const formError = current.status === "error" && current.field === undefined ? current.message : undefined;

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit}
      aria-busy={isPending}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="register-email">
          Email
          <span aria-hidden="true" className="text-destructive">
            {" *"}
          </span>
          <span className="sr-only"> (required)</span>
        </Label>
        <Input
          ref={emailRef}
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-required="true"
          aria-invalid={emailError === undefined ? undefined : "true"}
          aria-describedby={emailError === undefined ? undefined : "register-email-error"}
          className="aria-[invalid=true]:border-destructive"
        />
        {emailError === undefined ? null : (
          <FieldMessage id="register-email-error" message={emailError} />
        )}
      </div>

      <PasswordField
        ref={passwordRef}
        id="register-password"
        name="password"
        label="Password"
        autoComplete="new-password"
        error={passwordError}
        errorId="register-password-error"
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-household">
          Household name
          <span aria-hidden="true" className="text-destructive">
            {" *"}
          </span>
          <span className="sr-only"> (required)</span>
        </Label>
        <Input
          ref={householdRef}
          id="register-household"
          name="householdName"
          type="text"
          autoComplete="organization"
          required
          aria-required="true"
          aria-invalid={householdError === undefined ? undefined : "true"}
          aria-describedby={householdError === undefined ? undefined : "register-household-error"}
          className="aria-[invalid=true]:border-destructive"
        />
        {householdError === undefined ? null : (
          <FieldMessage id="register-household-error" message={householdError} />
        )}
      </div>

      <div aria-live="polite">
        {formError === undefined ? null : (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
      </div>

      <Button type="submit" disabled={isPending} className="w-full sm:w-auto sm:self-end">
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
        ) : null}
        {isPending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
