import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BOT = "garnet-runtime-review[bot]";
const MARKER = "<!-- garnet-runtime-review -->";
const PENDING = "<!-- garnet-control-plane-pending-pr-comment:v1:app.garnet.ai -->";
const SHA = /^[0-9a-f]{40}$/;
const CONTRACTS = new Set(["10.0.0", "11.1.0"]);
const COUNTS = [
  "jobs", "changed", "unchanged", "noOutbound", "added", "removed",
  "backgroundAdded", "backgroundRemoved", "vanished", "vanishedDestinations",
  "incomplete", "chains", "destinations", "unattributed",
];
const RUNNER_STEP = "99. Runner Processes";
const LIMIT = "Capture limit: best effort, recorded jobs only; processes without recorded egress are not shown.";
const USAGE = "Usage: node read-check.mjs OWNER/REPO#PR [--json] [--profile PUBLIC_PROFILE_URL]";

/** @param {string} value */
function profileSelector(value) {
  const url = new URL(value);
  const run = url.pathname.match(/^\/public\/runs\/(\d+)\/?$/)?.[1];
  const profiles = url.searchParams.getAll("profile");
  if (url.origin !== "https://app.garnet.ai" || url.username !== "" || url.password !== "" ||
      run === undefined || profiles.length !== 1 || !/^[a-zA-Z0-9_-]+$/.test(profiles[0])) {
    throw new Error("expected an https://app.garnet.ai/public/runs/<run>?profile=<id> URL");
  }
  return { run, id: profiles[0] };
}

/** @param {string} body */
function profileLinks(body) {
  const links = new Set();
  const pattern = /href="(https:\/\/app\.garnet\.ai\/public\/runs\/[^"<>\s]+)"|\]\((https:\/\/app\.garnet\.ai\/public\/runs\/[^)<>\s]+)\)/g;
  for (const match of body.matchAll(pattern)) {
    const link = (match[1] ?? match[2]).replaceAll("&amp;", "&");
    try {
      profileSelector(link);
      links.add(link);
    } catch {
      // Not an exact public Execution Profile link.
    }
  }
  return [...links];
}

/** @param {string} body */
function markers(body) {
  const commits = [...body.matchAll(/^<!-- garnet:commit ([0-9a-f]{40}) -->\r?$/gm)];
  const summaries = [...body.matchAll(/^<!-- garnet:summary (.*) -->\r?$/gm)];
  let summary;
  if (summaries.length === 1) {
    try {
      summary = JSON.parse(summaries[0][1]);
    } catch {
      // Evaluated as unreadable.
    }
  }
  return { commit: commits.length === 1 ? commits[0][1] : undefined, summary };
}

/**
 * @param {string} head Current GitHub PR head.
 * @param {{user?: {login?: string}, body?: string, html_url?: string}[]} comments API order, oldest first.
 */
export function readRecord(head, comments) {
  const candidates = comments.filter(({ user, body }) => user?.login === BOT &&
    typeof body === "string" && body.split(/\r?\n/).some((line) => line === MARKER || line === PENDING))
    .reverse().map((comment) => ({ ...comment, ...markers(comment.body) }));
  const current = candidates.find(({ commit, summary }) => commit === head || summary?.commit === head);
  const unavailable = (reason) => ({ head, verdict: "record unavailable", reason, captureLimit: LIMIT });
  if (candidates.length === 0) return unavailable("missing trusted App comment");
  if (current === undefined) {
    if (candidates[0].commit !== undefined || SHA.test(candidates[0].summary?.commit)) {
      return unavailable("stale App comment");
    }
    return unavailable(candidates[0].body.includes(PENDING) ? "pending" : "unreadable App comment");
  }

  const { body, commit, summary, html_url: commentUrl } = current;
  const lines = body.split(/\r?\n/);
  if (lines.includes(PENDING)) return unavailable("pending");
  if (!lines.includes(MARKER) || commit !== head || summary?.commit !== head) {
    return unavailable("commit marker and summary must both match the current PR head");
  }
  const { contract, outcome, status, capture_quality: captureQuality, previous, scope } = summary;
  if (!CONTRACTS.has(contract)) return unavailable("unsupported comment contract");
  if (outcome === "not-recorded") return unavailable("not-recorded");
  if (status === "pending" || status === "recording") return unavailable("pending");
  if (status !== "finalized") return unavailable("record is not finalized");
  if (outcome === "incomplete" || summary.incomplete > 0 ||
      captureQuality === "partial" || captureQuality === "incomplete") {
    return unavailable("partial capture");
  }
  if (captureQuality !== "best-effort" && captureQuality !== "complete") {
    return unavailable("undeclared or unusable capture quality");
  }
  if (!["first", "changed", "unchanged"].includes(outcome) ||
      (outcome === "first" ? previous !== null : typeof previous !== "string" || !SHA.test(previous))) {
    return unavailable("unreadable comparison");
  }

  const counts = {};
  for (const field of COUNTS) {
    const count = summary[field];
    if (count === null || count === undefined) continue;
    if (!Number.isSafeInteger(count) || count < 0) return unavailable("unreadable counts");
    counts[field] = count;
  }
  const verdict = outcome === "first" ? "first record (no comparison)" :
    outcome === "unchanged" && captureQuality !== "complete" ? "unknown" : outcome;
  return {
    head, verdict, contract, outcome, captureQuality, previous, scope, counts,
    commentUrl, executionProfileUrls: profileLinks(body), captureLimit: LIMIT,
    ...(verdict === "unknown" ? { reason: "no-change result without complete capture" } : {}),
  };
}

/**
 * @param {string} url Public Execution Profile link.
 * @param {object} response Public JSON twin.
 */
export function readProfile(url, response) {
  const { run, id } = profileSelector(url);
  const profile = response?.profile;
  if (profile?.run?.run_id !== run || profile.run.profile_id !== id || !Array.isArray(profile.associations)) {
    throw new Error("public JSON has no matching Execution Profile");
  }
  const associations = [];
  const runnerAssociations = [];
  for (const row of profile.associations) {
    if (row === null || typeof row !== "object") throw new Error("unreadable profile association");
    const { github_step: step, ancestry, remote_names: names, remote_ports: ports, remote_address: address } = row;
    if ([ancestry, names, ports].some((field) => field != null && !Array.isArray(field))) {
      throw new Error("unreadable profile association");
    }
    const association = { step: step ?? null, ancestry, names, ports, address };
    (step === RUNNER_STEP ? runnerAssociations : associations).push(association);
  }
  return { url, run: profile.run, associations, runnerAssociations };
}

/** @param {string | URL} url @param {Record<string, string>} [headers] */
async function getJson(url, headers) {
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  return response.json();
}

/** @param {string} repo @param {string} pr */
async function fetchRecord(repo, pr) {
  const base = `https://api.github.com/repos/${repo}`;
  const headers = { accept: "application/vnd.github+json" };
  if (typeof process.env.GITHUB_TOKEN === "string" && process.env.GITHUB_TOKEN !== "") {
    headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const pull = await getJson(`${base}/pulls/${pr}`, headers);
  if (pull.base?.repo?.private !== false) throw new Error("expected a public repository");
  const head = pull.head?.sha;
  if (typeof head !== "string" || !SHA.test(head)) throw new Error("GitHub did not return a valid PR head");
  const comments = [];
  for (let page = 1; ; page++) {
    const batch = await getJson(`${base}/issues/${pr}/comments?per_page=100&page=${page}`, headers);
    if (!Array.isArray(batch)) throw new Error("GitHub did not return a list of PR comments");
    comments.push(...batch);
    if (batch.length < 100) break;
  }
  return readRecord(head, comments);
}

/** @param {string} url */
async function fetchProfile(url) {
  const { run, id } = profileSelector(url);
  return readProfile(url, await getJson(`https://app.garnet.ai/api/public/runs/${run}?profile=${id}`));
}

/** @param {string[]} args */
function parseArgs(args) {
  let target;
  let profile;
  let json = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--json" && !json) {
      json = true;
    } else if (arg === "--profile" && profile === undefined && args[i + 1] !== undefined) {
      profile = args[++i];
    } else if (target === undefined) {
      target = arg.match(/^([a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+)#([1-9][0-9]*)$/);
      if (target === null || /\/\.{1,2}$/.test(target[1])) throw new Error(USAGE);
    } else {
      throw new Error(USAGE);
    }
  }
  if (target === undefined && profile === undefined) throw new Error(USAGE);
  return { target, profile, json };
}

/** @param {unknown} value */
function printable(value) {
  return String(value ?? "—").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");
}

/** @param {ReturnType<typeof readRecord>} record */
function printRecord(record) {
  if (record.head !== undefined) console.log(`Head: ${record.head}`);
  console.log(record.reason === undefined ? record.verdict : `${record.verdict}: ${record.reason}`);
  if (record.contract === undefined) return;
  console.log(`Contract: ${record.contract} · App outcome: ${record.outcome} · Capture quality: ${record.captureQuality}`);
  console.log(`Previous: ${record.previous ?? "none"} · Scope: ${printable(record.scope)}`);
  console.log(`App counts: ${JSON.stringify(record.counts)}`);
  if (record.commentUrl !== undefined) console.log(`Runtime Review: ${printable(record.commentUrl)}`);
  for (const url of record.executionProfileUrls) console.log(`Execution Profile: ${url}`);
}

/** @param {ReturnType<typeof readProfile>} profile */
function printProfile(profile) {
  console.log(`\nRequested public Execution Profile (shown separately from the PR verdict): ${profile.url}`);
  console.log(`Recorded repository: ${printable(profile.run.repository)} · Head: ${printable(profile.run.head_sha)}`);
  console.log("step | ancestry chain | names | ports");
  printRows(profile.associations);
  console.log("runner and GitHub's own traffic (as recorded)");
  printRows(profile.runnerAssociations);
}

/** @param {ReturnType<typeof readProfile>["associations"]} rows */
function printRows(rows) {
  if (rows.length === 0) console.log("(no recorded associations in this section)");
  for (const { step, ancestry, names, ports, address } of rows) {
    console.log([step, ancestry?.join(" › "), names?.length ? names.join(", ") : address, ports?.join(", ")]
      .map(printable).join(" | "));
  }
}

/** @param {string[]} args */
async function main(args) {
  const { target, profile: url, json } = parseArgs(args);
  const result = { captureLimit: LIMIT };
  if (target !== undefined) {
    try {
      result.record = await fetchRecord(target[1], target[2]);
    } catch (error) {
      result.record = { verdict: "record unavailable", reason: error.message };
      process.exitCode = 1;
    }
  }
  if (url !== undefined) {
    try {
      result.profile = await fetchProfile(url);
    } catch (error) {
      result.profileError = error.message;
      process.exitCode = 1;
    }
  }
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  if (result.record !== undefined) printRecord(result.record);
  if (result.profile !== undefined) printProfile(result.profile);
  if (result.profileError !== undefined) console.log(`Profile unavailable: ${result.profileError}`);
  console.log(LIMIT);
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    console.error(LIMIT);
    process.exitCode = 1;
  });
}
