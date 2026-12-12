import { requireSignedInHousehold } from "@/app/(app)/session-context";
import { HomeContent, isAccountCreated, type HomeSearchParams } from "./home-content";

type HomePageProps = {
  searchParams: Promise<HomeSearchParams>;
};

// The home page (F1 Flow A, Flow C). The household comes from the guarded layout's
// lookup, which is cached for this request, so the page makes no second query.
export default async function HomePage({ searchParams }: HomePageProps) {
  const household = await requireSignedInHousehold();
  const params = await searchParams;

  return (
    <HomeContent
      householdName={household.name}
      showAccountCreated={isAccountCreated(params)}
    />
  );
}
