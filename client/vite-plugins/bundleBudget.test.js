import { describe, expect, test } from "vitest";
import { analyzeBundle, DEFAULT_BUDGET, formatReport, packageOf } from "./bundleBudget.js";

const kb = (size) => "x".repeat(size * 1024);
const chunk = (fileName, { code = "", entry = false, imports = [], dynamic = [], modules = {} } = {}) => ({
  type: "chunk", fileName, isEntry: entry, imports, dynamicImports: dynamic, code, modules,
});
const asset = (fileName, source) => ({ type: "asset", fileName, source });
const bundle = (...items) => Object.fromEntries(items.map((item) => [item.fileName, item]));
const run = (items, mode = "warn", budget = DEFAULT_BUDGET) =>
  analyzeBundle(items, { mode, budget, gzip: (value) => value.length });

describe("packageOf", () => {
  test.each([
    ["/app/node_modules/react/index.js", "react"],
    ["/app/node_modules/@reduxjs/toolkit/dist/index.js", "@reduxjs/toolkit"],
    ["/app/node_modules/a/node_modules/b/index.js", "b"],
    ["C:\\app\\node_modules\\react-dom\\index.js", "react-dom"],
    ["\0/app/node_modules/recharts/index.js?commonjs", "recharts"],
    ["/app/src/App.jsx", null],
    ["", null],
  ])("%s maps to %s", (id, expected) => expect(packageOf(id)).toBe(expected));
});

describe("initial-load graph and size limits", () => {
  test("counts recursively imported chunks but excludes dynamic imports", () => {
    const result = run(bundle(
      chunk("entry.js", { entry: true, code: kb(40), imports: ["vendor.js"], dynamic: ["admin.js"] }),
      chunk("vendor.js", { code: kb(60), imports: ["shared.js"] }),
      chunk("shared.js", { code: kb(10) }),
      chunk("admin.js", { code: kb(90) }),
    ));
    expect(result.report.initialFiles).toEqual(["entry.js", "shared.js", "vendor.js"]);
    expect(result.report.initialGzipKb).toBe(110);
    expect(result.report.totalJsGzipKb).toBe(200);
  });

  test("rejects chart libraries in the first load but permits them in lazy chunks", () => {
    const moduleId = "/app/node_modules/recharts/es/Chart.js";
    const initial = run(bundle(chunk("entry.js", { entry: true, modules: { [moduleId]: { renderedLength: 10 } } })));
    expect(initial.errors.join(" ")).toContain('"recharts" is in the code every visitor downloads');

    const lazy = run(bundle(
      chunk("entry.js", { entry: true, dynamic: ["admin.js"] }),
      chunk("admin.js", { modules: { [moduleId]: { renderedLength: 10 } } }),
    ));
    expect(lazy.errors).toEqual([]);
  });

  test("uses a warning for the target, an error for the hard limit, and reports lazy chunks", () => {
    const entry = bundle(chunk("entry.js", { entry: true, code: kb(240) }));
    expect(run(entry, "warn").errors).toEqual([]);
    expect(run(entry, "warn").warnings.join(" ")).toContain("230 KB limit");
    expect(run(entry, "error").errors.join(" ")).toContain("230 KB limit");

    const justOver = bundle(chunk("entry.js", { entry: true, code: kb(230) + "x" }));
    expect(run(justOver, "error").errors.join(" ")).toContain("230 KB limit");

    const lazy = run(bundle(chunk("entry.js", { entry: true }), chunk("large.js", { code: kb(240) })), "error");
    expect(lazy.errors.join(" ")).toContain("large.js");
  });

  test("checks CSS and prints a report without exposing bundled source", () => {
    const files = bundle(
      chunk("entry.js", { entry: true, code: "PRIVATE_MARKER", modules: { "/app/src/App.jsx": { renderedLength: 2048 } } }),
      asset("one.css", kb(20)),
      asset("two.css", kb(15)),
      asset("logo.svg", kb(500)),
    );
    const result = run(files, "error");
    expect(result.report.cssGzipKb).toBe(35);
    expect(result.warnings.join(" ")).toContain("CSS is 35 KB");
    expect(formatReport(result).join("\n")).not.toContain("PRIVATE_MARKER");
  });
});
