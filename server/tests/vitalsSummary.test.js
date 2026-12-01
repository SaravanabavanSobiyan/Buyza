import { formatSummary, parseLines, percentile, summarize } from "../scripts/summarize-vitals.js";

const line = (record) => JSON.stringify({ level: "vitals", rating: "good", path: "/", ...record });

describe("vitals summary", () => {
  test("calculates nearest-rank percentiles without mutating input", () => {
    const values = [4, 1, 3, 2];
    expect(percentile(values, 75)).toBe(3);
    expect(values).toEqual([4, 1, 3, 2]);
    expect(percentile([], 75)).toBeNull();
  });

  test("parses host-prefixed lines and ignores malformed or unrelated logs", () => {
    const text = [
      `2026-01-01 ${line({ name: "LCP", value: 1000 })}`,
      "server started",
      '{"level":"vitals","name":"LCP","value":',
      line({ name: "FID", value: 10 }),
    ].join("\n");
    expect(parseLines(text).map((record) => record.name)).toEqual(["LCP"]);
  });

  test("groups by page, reports p75 and handles empty data", () => {
    const records = [1000, 1200, 1400, 3000].map((value) => ({ name: "LCP", value, rating: "good", path: "/" }));
    expect(summarize(records)).toContainEqual(expect.objectContaining({ path: "ALL PAGES", p75: 1400, status: "good" }));
    expect(summarize([])).toEqual([]);
    expect(formatSummary([])).toBe("No measurements found.");
  });
});
