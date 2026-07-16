import type { Topic } from "./models";

export function hasSavableContent(topic: Topic): boolean {
  return [
    topic.title,
    topic.problem,
    topic.wentWrong,
    topic.learned,
    topic.nextStep,
  ].some((value) => value.trim().length > 0);
}
