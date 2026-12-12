"use client";

import { forwardRef, useState } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PasswordFieldProps = {
  id: string;
  name: string;
  label: string;
  autoComplete: string;
  // The field message, shown under the field. Absent when the field is valid.
  error?: string;
  errorId: string;
};

// A password input with a show/hide button. The button keeps the text label
// "Show password" and reports its state with aria-pressed (ui-standards.md
// section 7). The value is never echoed in the page or the URL.
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField({ id, name, label, autoComplete, error, errorId }, ref) {
    const [shown, setShown] = useState(false);

    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>
          {label}
          <span aria-hidden="true" className="text-destructive">
            {" *"}
          </span>
          <span className="sr-only"> (required)</span>
        </Label>
        <div className="flex items-center gap-2">
          <Input
            ref={ref}
            id={id}
            name={name}
            type={shown ? "text" : "password"}
            autoComplete={autoComplete}
            required
            aria-required="true"
            aria-invalid={error === undefined ? undefined : "true"}
            aria-describedby={error === undefined ? undefined : errorId}
            className="min-w-0 flex-1 aria-[invalid=true]:border-destructive"
          />
          <Button
            type="button"
            variant="outline"
            size="default"
            className="shrink-0"
            aria-pressed={shown}
            aria-controls={id}
            onClick={() => setShown((current) => !current)}
          >
            {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            <span>Show password</span>
          </Button>
        </div>
        {error === undefined ? null : (
          <p id={errorId} className="flex items-center gap-2 text-sm font-medium text-destructive">
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  },
);
