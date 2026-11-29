import { describe, expect, it } from "vitest";

import { findSimilarApplied, normalizeTitle } from "./similar-jobs";

const applied = [
  { title: "Senior Frontend React Engineer", company: "Acme", appliedAt: "2026-11-27T10:00:00Z" },
  { title: "Senior Frontend React Engineer", company: null, appliedAt: "2026-11-28T10:00:00Z" },
  { title: "Product Engineer", company: "Globex", appliedAt: "2026-11-26T10:00:00Z" },
];

describe("normalizeTitle", () => {
  it("ignores case, punctuation and spacing", () => {
    expect(normalizeTitle("  Senior  Frontend/React-Engineer! ")).toBe(
      "senior frontend react engineer",
    );
  });
});

describe("findSimilarApplied", () => {
  it("matches the same title when the company is unknown (Gmail imports), newest first", () => {
    expect(
      findSimilarApplied({ title: "senior frontend react engineer", company: null }, applied)
        ?.appliedAt,
    ).toBe("2026-11-28T10:00:00Z");
  });

  it("doesn't match the same title at a different known company", () => {
    expect(
      findSimilarApplied({ title: "Product Engineer", company: "Initech" }, applied),
    ).toBeNull();
  });

  it("matches the same title at the same company", () => {
    expect(
      findSimilarApplied({ title: "Product Engineer", company: "globex" }, applied)?.company,
    ).toBe("Globex");
  });

  it("ignores different titles and jobs without a title", () => {
    expect(findSimilarApplied({ title: "Backend Engineer", company: null }, applied)).toBeNull();
    expect(findSimilarApplied({ title: null, company: null }, applied)).toBeNull();
  });
});
