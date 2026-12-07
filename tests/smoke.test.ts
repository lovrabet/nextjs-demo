import { describe, expect, it } from "vitest";

describe("project", () => {
  it("runs server-side tests", () => {
    expect(process.versions.node).toBeTruthy();
  });
});
