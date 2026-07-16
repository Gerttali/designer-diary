import type { DiaryScreenshot, Entry, Project } from "@/domain/models";

import { Field } from "@/components/ui/field";
import { ScreenshotInput } from "./screenshot-input";

type UpdateEntry = <K extends keyof Entry>(field: K, value: Entry[K]) => void;

export function CaptureStep({
  entry,
  onAddScreenshot,
  onCaptionScreenshot,
  onMoveScreenshot,
  onRemoveScreenshot,
  onUpdate,
  projects,
  screenshots,
}: {
  entry: Entry;
  onAddScreenshot(file: File): Promise<void>;
  onCaptionScreenshot(id: string, caption: string): void;
  onMoveScreenshot(id: string, direction: "up" | "down"): void;
  onRemoveScreenshot(id: string): void;
  onUpdate: UpdateEntry;
  projects: Project[];
  screenshots: DiaryScreenshot[];
}) {
  return (
    <div className="ritual-fields">
      <Field id="entry-project" label="Project">
        <select
          id="entry-project"
          onChange={(event) => onUpdate("projectId", event.target.value)}
          value={entry.projectId}
        >
          <option value="">Choose a project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>{project.name}</option>
          ))}
        </select>
      </Field>
      <Field id="rough-notes" label="What moved forward?">
        <textarea
          id="rough-notes"
          onChange={(event) => onUpdate("roughNotes", event.target.value)}
          placeholder="Rough notes are welcome. Capture what changed before polishing it."
          value={entry.roughNotes}
        />
      </Field>
      <Field id="git-summary" label="Git summary" optional>
        <textarea
          id="git-summary"
          onChange={(event) => onUpdate("gitSummary", event.target.value)}
          placeholder="Paste commits or a short change summary."
          value={entry.gitSummary}
        />
      </Field>
      <ScreenshotInput
        onAdd={onAddScreenshot}
        onCaption={onCaptionScreenshot}
        onMove={onMoveScreenshot}
        onRemove={onRemoveScreenshot}
        screenshots={screenshots}
      />
      {screenshots.length > 0 ? (
        <p className="evidence-count">{screenshots.length} screenshot{screenshots.length === 1 ? "" : "s"} attached</p>
      ) : null}
      <div className="field-grid">
        <Field id="mood" label="Mood" optional>
          <select
            id="mood"
            onChange={(event) =>
              onUpdate("mood", (event.target.value || null) as Entry["mood"])
            }
            value={entry.mood ?? ""}
          >
            <option value="">Not set</option>
            <option value="frustrated">Frustrated</option>
            <option value="flat">Flat</option>
            <option value="steady">Steady</option>
            <option value="good">Good</option>
            <option value="energized">Energized</option>
          </select>
        </Field>
        <Field id="energy" label="Energy" optional>
          <select
            id="energy"
            onChange={(event) =>
              onUpdate(
                "energy",
                event.target.value ? (Number(event.target.value) as Entry["energy"]) : null,
              )
            }
            value={entry.energy ?? ""}
          >
            <option value="">Not set</option>
            {[1, 2, 3, 4, 5].map((value) => (
              <option key={value} value={value}>{value}/5</option>
            ))}
          </select>
        </Field>
      </div>
    </div>
  );
}
