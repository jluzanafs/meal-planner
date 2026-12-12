import { CircleCheck } from "lucide-react";
import { EmptyPanel } from "@/components/home/EmptyPanel";
import { firstParam, type LoginPageParams } from "@/app/login/status";
import { ACCOUNT_CREATED } from "@/lib/messages";

// The query parameters the home page reads. The register redirect sends
// status=account-created (F1.AC1).
export type HomeSearchParams = LoginPageParams;

export function isAccountCreated(params: HomeSearchParams): boolean {
  return firstParam(params.status) === "account-created";
}

type HomeContentProps = {
  householdName: string;
  showAccountCreated: boolean;
};

// The home page's content (F1.R7, F1.AC1): the household name as the lead line,
// the "Account created." message after registering, and the empty-state panel.
export function HomeContent({ householdName, showAccountCreated }: HomeContentProps) {
  return (
    <>
      {showAccountCreated ? (
        <p role="status" className="flex items-center gap-2 text-sm text-foreground">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span>{ACCOUNT_CREATED}</span>
        </p>
      ) : null}
      <p className="text-lg font-medium text-foreground">{householdName}</p>
      <EmptyPanel />
    </>
  );
}
