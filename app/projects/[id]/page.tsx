import { ProjectTimeline } from "@/features/projects/project-timeline";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProjectTimeline projectId={id} />;
}
