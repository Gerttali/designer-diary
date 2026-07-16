import { DayPage } from "@/features/diary-day/day-page";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  const { entry } = await searchParams;
  return <DayPage entryId={entry} />;
}
