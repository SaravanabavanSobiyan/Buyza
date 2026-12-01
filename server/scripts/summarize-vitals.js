import { pathToFileURL } from "node:url";

export const THRESHOLDS = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};
const NAMES = Object.keys(THRESHOLDS);

export const percentile = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
};

export const parseLines = (text) => {
  const records = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const start = line.indexOf('{"level":"vitals"');
    if (start < 0) continue;
    const end = line.lastIndexOf("}");
    try {
      const record = JSON.parse(line.slice(start, end + 1));
      if (NAMES.includes(record.name) && Number.isFinite(record.value) && typeof record.path === "string") {
        records.push(record);
      }
    } catch {
      // Ignore unrelated or truncated host log lines.
    }
  }
  return records;
};

const status = (name, value) => {
  const [good, poor] = THRESHOLDS[name];
  return value <= good ? "good" : value <= poor ? "needs improvement" : "POOR";
};

export const summarize = (records) => {
  const groups = new Map();
  const add = (key, path, record) => {
    if (!groups.has(key)) groups.set(key, { path, name: record.name, values: [], good: 0 });
    const group = groups.get(key);
    group.values.push(record.value);
    if (record.rating === "good") group.good += 1;
  };
  for (const record of records) {
    add(`ALL|${record.name}`, "ALL PAGES", record);
    add(`${record.path}|${record.name}`, record.path, record);
  }
  return [...groups.values()]
    .map((group) => {
      const p75 = percentile(group.values, 75);
      return {
        path: group.path,
        name: group.name,
        count: group.values.length,
        p75,
        goodPct: Math.round((group.good / group.values.length) * 100),
        status: status(group.name, p75),
      };
    })
    .sort((a, b) =>
      (a.path === "ALL PAGES" ? -1 : b.path === "ALL PAGES" ? 1 : a.path.localeCompare(b.path)) ||
      NAMES.indexOf(a.name) - NAMES.indexOf(b.name),
    );
};

export const formatSummary = (rows) =>
  rows.length === 0
    ? "No measurements found."
    : [
        "page".padEnd(26) + "metric".padEnd(8) + "visits".padStart(7) + "p75".padStart(9) + "good%".padStart(8) + "  verdict",
        ...rows.map(
          (row) =>
            row.path.padEnd(26) +
            row.name.padEnd(8) +
            String(row.count).padStart(7) +
            String(row.p75).padStart(9) +
            `${row.goodPct}%`.padStart(8) +
            `  ${row.status}`,
        ),
        "",
        "Targets (75th percentile): LCP under 2500 ms, INP under 200 ms, CLS under 0.1. A page needs at least about 100 visits for the numbers to mean much.",
      ].join("\n");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", () => console.log(formatSummary(summarize(parseLines(input)))));
}
