import { compressImage, validateImage } from "./image-processing";

test("accepts JPEG, PNG, and WebP evidence up to 15 MB", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    expect(() => validateImage(new File(["image"], "evidence", { type }))).not.toThrow();
  }
});

test("rejects unsupported evidence types with a useful message", () => {
  expect(() =>
    validateImage(new File(["image"], "evidence.gif", { type: "image/gif" })),
  ).toThrow("Choose a JPEG, PNG, or WebP image.");
});

test("rejects images larger than 15 MB", () => {
  const file = new File([new Uint8Array(15 * 1024 * 1024 + 1)], "large.png", {
    type: "image/png",
  });

  expect(() => validateImage(file)).toThrow("Choose an image smaller than 15 MB.");
});

test("keeps already-small evidence unchanged", async () => {
  const file = new File(["image"], "small.png", { type: "image/png" });

  await expect(compressImage(file)).resolves.toBe(file);
});
