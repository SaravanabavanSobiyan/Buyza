import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const LABELS = [
  { name: "bug", color: "D73A4A", description: "A reproducible product defect" },
  { name: "P0", color: "B60205", description: "Launch blocker: order, data, money, stock, or security risk" },
  { name: "P1", color: "D93F0B", description: "Serious core feature failure without a reasonable workaround" },
  { name: "P2", color: "FBCA04", description: "Minor issue with a workaround" },
  { name: "P3", color: "C5DEF5", description: "Cosmetic or low-impact issue" },
  { name: "area: checkout", color: "0052CC", description: "Checkout and cart" },
  { name: "area: admin", color: "5319E7", description: "Staff, manager, and admin workflows" },
  { name: "area: auth", color: "1D76DB", description: "Registration and authentication" },
  { name: "area: emails", color: "0E8A16", description: "Transactional email delivery and content" },
  { name: "area: ui", color: "C2E0C6", description: "Storefront presentation and usability" },
];

const MILESTONE_TITLE = "Launch";
const MILESTONE_DESCRIPTION =
  "Staging UAT release gate. Close only after P0/P1 issues are resolved and the UAT exit criteria are signed off.";

function runGh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8", windowsHide: true });
  if (result.error) {
    throw new Error("GitHub CLI (gh) is required. Install it, run gh auth login, then retry.");
  }
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || `gh ${args[0]} failed`);
  }
  return result.stdout.trim();
}

function printDryRun() {
  console.log("Would create or update these GitHub labels:");
  for (const label of LABELS) console.log(`- ${label.name}`);
  console.log(`Would create or reopen milestone: ${MILESTONE_TITLE}`);
}

function setupRepository() {
  const repository = runGh([
    "repo",
    "view",
    "--json",
    "nameWithOwner",
    "--jq",
    ".nameWithOwner",
  ]);
  if (!/^[^/\s]+\/[^/\s]+$/.test(repository)) {
    throw new Error("Could not determine the current GitHub repository");
  }

  const existingLabels = new Set(
    runGh([
      "api",
      "--paginate",
      `repos/${repository}/labels?per_page=100`,
      "--jq",
      ".[].name",
    ])
      .split(/\r?\n/)
      .filter(Boolean)
  );

  for (const label of LABELS) {
    if (existingLabels.has(label.name)) {
      runGh([
        "api",
        "--method",
        "PATCH",
        `repos/${repository}/labels/${encodeURIComponent(label.name)}`,
        "-f",
        `color=${label.color}`,
        "-f",
        `description=${label.description}`,
      ]);
    } else {
      runGh([
        "api",
        "--method",
        "POST",
        `repos/${repository}/labels`,
        "-f",
        `name=${label.name}`,
        "-f",
        `color=${label.color}`,
        "-f",
        `description=${label.description}`,
      ]);
    }
  }

  const milestoneRows = runGh([
    "api",
    "--paginate",
    `repos/${repository}/milestones?state=all&per_page=100`,
    "--jq",
    '.[] | select(.title == "Launch") | [.number, .state] | @tsv',
  ]);
  const [milestoneNumber, milestoneState] = milestoneRows.split(/\r?\n/)[0]?.split("\t") || [];
  if (milestoneNumber) {
    runGh([
      "api",
      "--method",
      "PATCH",
      `repos/${repository}/milestones/${milestoneNumber}`,
      "-f",
      "state=open",
      "-f",
      `description=${MILESTONE_DESCRIPTION}`,
    ]);
  } else {
    runGh([
      "api",
      "--method",
      "POST",
      `repos/${repository}/milestones`,
      "-f",
      `title=${MILESTONE_TITLE}`,
      "-f",
      "state=open",
      "-f",
      `description=${MILESTONE_DESCRIPTION}`,
    ]);
  }

  console.log(
    `Configured ${LABELS.length} labels and the open ${MILESTONE_TITLE} milestone in ${repository}${milestoneState ? ` (previous state: ${milestoneState})` : ""}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.includes("--help")) {
      console.log("Run node scripts/uat/setup-github.mjs after gh auth login.");
      console.log("Pass --dry-run to list the labels and milestone without contacting GitHub.");
    } else if (process.argv.includes("--dry-run")) {
      printDryRun();
    } else {
      setupRepository();
    }
  } catch (error) {
    console.error("[uat-github] setup failed:", error.message);
    process.exitCode = 1;
  }
}
