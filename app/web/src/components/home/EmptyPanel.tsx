import { Card, CardContent } from "@/components/ui/card";

// The home page's empty state (F1.R7, ui-standards.md section 3). There is no
// action yet: the "Add a recipe" link appears only once F2 exists.
export function EmptyPanel() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 pt-6">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          No meals planned yet
        </h2>
        <p className="text-sm text-muted-foreground">
          Your weekly plan will appear here.
        </p>
      </CardContent>
    </Card>
  );
}
