import { redirect } from "next/navigation";

export default async function EditDiaryEntryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/diary/${id}`);
}
