import { TodayRitual } from "@/features/ritual/today-ritual";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  const { entry } = await searchParams;
  return <TodayRitual entryId={entry} />;
}
