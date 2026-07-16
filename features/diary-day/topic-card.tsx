"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { DiaryScreenshot, Topic } from "@/domain/models";

import { ScreenshotInput } from "./screenshot-input";

type UpdateTopic = <K extends keyof Topic>(field: K, value: Topic[K]) => void;

export function TopicCard({
  index,
  onAddScreenshot,
  onCaptionScreenshot,
  onMove,
  onMoveScreenshot,
  onRemove,
  onRemoveScreenshot,
  onUpdate,
  screenshots,
  topic,
  topicCount,
}: {
  index: number;
  onAddScreenshot(file: File): Promise<void>;
  onCaptionScreenshot(id: string, caption: string): void;
  onMove(direction: "up" | "down"): void;
  onMoveScreenshot(id: string, direction: "up" | "down"): void;
  onRemove(): void;
  onRemoveScreenshot(id: string): void;
  onUpdate: UpdateTopic;
  screenshots: DiaryScreenshot[];
  topic: Topic;
  topicCount: number;
}) {
  function removeTopic() {
    if (
      screenshots.length > 0 &&
      !window.confirm(
        "Delete this topic and its screenshots? This cannot be undone.",
      )
    ) {
      return;
    }
    onRemove();
  }

  return (
    <article className="topic-card">
      <div className="topic-card__header">
        <Field id={`topic-title-${topic.id}`} label={`Topic ${index + 1} title`}>
          <input
            id={`topic-title-${topic.id}`}
            onChange={(event) => onUpdate("title", event.target.value)}
            placeholder="What were you working on?"
            value={topic.title}
          />
        </Field>
        <div className="button-row">
          <Button
            aria-label="Move topic up"
            disabled={index === 0}
            onClick={() => onMove("up")}
            type="button"
            variant="secondary"
          >
            ↑
          </Button>
          <Button
            aria-label="Move topic down"
            disabled={index === topicCount - 1}
            onClick={() => onMove("down")}
            type="button"
            variant="secondary"
          >
            ↓
          </Button>
          <Button
            aria-label={`Remove topic ${index + 1}`}
            onClick={removeTopic}
            type="button"
            variant="danger"
          >
            Remove
          </Button>
        </div>
      </div>
      <Field id={`topic-problem-${topic.id}`} label="What problem was I solving?" optional>
        <textarea
          id={`topic-problem-${topic.id}`}
          onChange={(event) => onUpdate("problem", event.target.value)}
          value={topic.problem}
        />
      </Field>
      <Field id={`topic-went-wrong-${topic.id}`} label="What went wrong / feels off?" optional>
        <textarea
          id={`topic-went-wrong-${topic.id}`}
          onChange={(event) => onUpdate("wentWrong", event.target.value)}
          value={topic.wentWrong}
        />
      </Field>
      <Field id={`topic-learned-${topic.id}`} label="What I learned" optional>
        <textarea
          id={`topic-learned-${topic.id}`}
          onChange={(event) => onUpdate("learned", event.target.value)}
          value={topic.learned}
        />
      </Field>
      <Field id={`topic-next-step-${topic.id}`} label="Next step" optional>
        <textarea
          id={`topic-next-step-${topic.id}`}
          onChange={(event) => onUpdate("nextStep", event.target.value)}
          value={topic.nextStep}
        />
      </Field>
      <ScreenshotInput
        idPrefix={`topic-${topic.id}`}
        onAdd={onAddScreenshot}
        onCaption={onCaptionScreenshot}
        onMove={onMoveScreenshot}
        onRemove={onRemoveScreenshot}
        screenshots={screenshots}
      />
    </article>
  );
}
