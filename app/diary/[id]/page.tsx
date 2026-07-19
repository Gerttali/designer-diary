import { EntryView } from "@/features/diary/entry-view";

export default async function DiaryEntryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EntryView entryId={id} />;
}
