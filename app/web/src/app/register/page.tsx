import Link from "next/link";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { registerAction } from "@/app/register/actions";

// The register page (F1 Flow A). Nobody is signed in here, so the shell shows
// the product name only. The form posts to the registerAction Server Action.
export default function RegisterPage() {
  return (
    <AppShell variant="public" title="Create a household account">
      <Card>
        <CardContent className="pt-6">
          <RegisterForm action={registerAction} />
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Log in
        </Link>
      </p>
    </AppShell>
  );
}
