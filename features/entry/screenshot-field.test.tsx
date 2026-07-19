import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { screenshot } from "@/test/fixtures";

import { ScreenshotField } from "./screenshot-field";

/** Minimal 1×1 PNG */
const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x04, 0x00, 0x00, 0x00, 0xb5, 0x1c, 0x0c,
  0x02, 0x00, 0x00, 0x00, 0x0b, 0x49, 0x44, 0x41, 0x54, 0x78, 0xda, 0x63, 0x64, 0xf8, 0x0f, 0x00,
  0x01, 0x05, 0x01, 0x01, 0x27, 0x18, 0xe3, 0x66, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

function renderField(
  shots: ReturnType<typeof screenshot>[],
  props: Partial<Parameters<typeof ScreenshotField>[0]> = {},
) {
  return render(
    <ScreenshotField
      onAdd={vi.fn(async () => undefined)}
      onCaption={vi.fn()}
      onRemove={vi.fn()}
      onReorder={vi.fn()}
      onReplace={vi.fn(async () => undefined)}
      screenshots={shots}
      {...props}
    />,
  );
}

describe("ScreenshotField", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("defaults to a clean document view without edit-mode chrome", () => {
    renderField([
      screenshot({ caption: "Sidebar before" }),
      screenshot({ id: "screenshot-2", caption: "", sortOrder: 1 }),
    ]);

    expect(screen.getByLabelText("Caption for screenshot 1")).toHaveValue("Sidebar before");
    expect(screen.getByLabelText("Caption for screenshot 2")).toHaveValue("");
    expect(screen.getAllByLabelText("Add image").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Edit images" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Move screenshot/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove screenshot/ })).not.toBeInTheDocument();
  });

  test("edits captions inline and exposes replace/remove through the image menu", async () => {
    const user = userEvent.setup();
    const onCaption = vi.fn();
    const onRemove = vi.fn();

    renderField(
      [
        screenshot({ caption: "First" }),
        screenshot({ id: "screenshot-2", caption: "Second", sortOrder: 1 }),
      ],
      { onCaption, onRemove },
    );

    const caption = screen.getByLabelText("Caption for screenshot 1");
    await user.clear(caption);
    await user.type(caption, "Updated");
    expect(onCaption).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Image options for screenshot 1" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Replace image" })).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledWith("screenshot-1");
  });

  test("reorders a block when dropped onto another with an insertion gap", () => {
    const onReorder = vi.fn();

    renderField(
      [
        screenshot({ caption: "First" }),
        screenshot({ id: "screenshot-2", caption: "Second", sortOrder: 1 }),
      ],
      { onReorder },
    );

    const handle = screen.getByRole("button", { name: "Reorder screenshot 1" });
    expect(handle).toHaveAttribute("draggable", "true");
    expect(handle.closest(".screenshot-item")).toBeTruthy();

    const secondItem = screen.getByLabelText("Caption for screenshot 2").closest(".screenshot-item");
    expect(secondItem).toBeTruthy();

    // Drop onto the lower half of the second block → insert after it (gap 2 → index 1).
    fireEvent.drop(secondItem!, {
      clientY: 500,
      dataTransfer: {
        getData: () => "screenshot-1",
      },
    });

    expect(onReorder).toHaveBeenCalledWith("screenshot-1", 1);
  });

  test("aligns caption under the image content column", () => {
    renderField([screenshot({ caption: "First" })]);

    const handle = screen.getByRole("button", { name: "Reorder screenshot 1" });
    const item = handle.closest(".screenshot-item");
    const content = item?.querySelector(".screenshot-item__content");
    const caption = screen.getByLabelText("Caption for screenshot 1");
    const frame = content?.querySelector(".screenshot-item__frame");

    expect(content).toContainElement(caption);
    expect(content).toContainElement(frame as HTMLElement);
    expect(frame).toHaveAttribute("draggable", "true");
    expect(frame).toContainElement(screen.getByRole("img", { name: "First" }));
  });

  test("keeps object URL valid after StrictMode effect cleanup", async () => {
    const revoked = new Set<string>();
    const originalCreate = URL.createObjectURL.bind(URL);
    const originalRevoke = URL.revokeObjectURL.bind(URL);

    vi.spyOn(URL, "createObjectURL").mockImplementation((value) => {
      const url = originalCreate(value);
      revoked.delete(url);
      return url;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => {
      revoked.add(url);
      originalRevoke(url);
    });

    const blob = new Blob([PNG_BYTES], { type: "image/png" });

    render(
      <StrictMode>
        <ScreenshotField
          onAdd={vi.fn(async () => undefined)}
          onCaption={vi.fn()}
          onRemove={vi.fn()}
          onReorder={vi.fn()}
          onReplace={vi.fn(async () => undefined)}
          screenshots={[screenshot({ blob, caption: "" })]}
        />
      </StrictMode>,
    );

    const img = await screen.findByRole("img", { name: "Diary screenshot" });

    await waitFor(() => {
      const src = img.getAttribute("src");
      expect(src).toMatch(/^blob:/);
      expect(revoked.has(src!)).toBe(false);
    });
  });
});
