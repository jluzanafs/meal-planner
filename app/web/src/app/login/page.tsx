import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { loginAction } from "@/app/login/actions";
import { firstParam, statusMessageFor, type LoginPageParams } from "@/app/login/status";

type LoginPageProps = {
  searchParams: Promise<LoginPageParams>;
};

// The log-in page (F1 Flow B). Nobody is signed in here, so the shell shows the
// product name only. The status line shows messages carried from another page
// (after Log out, or a redirect from a protected page). The form posts to the
// loginAction Server Action, which keeps the remembered page in a hidden field.
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  return (
    <AppShell variant="public" title="Log in">
      <Card>
        <CardContent className="pt-6">
          <LoginForm
            action={loginAction}
            next={firstParam(params.next)}
            statusMessage={statusMessageFor(params)}
          />
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        No account yet?{" "}
        <Link
          href="/register"
          className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Create one
        </Link>
      </p>
    </AppShell>
  );
}
