const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const reader = import("../read-check.mjs");
const fixture = (file) => readFileSync(join(__dirname, "fixtures", file), "utf8");
const body = fixture("pr-28.md");
const head = "642bf41c8f3d3b4fb228fc64e98b01a3872f72d9";
const previous = "4916beef41f27247884de07ca96eebc7ad35baca";
const commentUrl = "https://github.com/garnet-labs/ghaw-garnet-reference/pull/28#issuecomment-6991181932";
const profileUrl = "https://app.garnet.ai/public/runs/41724401762?profile=01a1a35e-dafc-77da-9438-781a3c2f2a4b";
const summary = /^<!-- garnet:summary (.*) -->$/m;
const trusted = (body) => ({ user: { login: "garnet-runtime-review[bot]" }, body, html_url: commentUrl });
const modify = (fields) => trusted(body.replace(summary, (_, value) =>
  `<!-- garnet:summary ${JSON.stringify({ ...JSON.parse(value), ...fields })} -->`));

test("real App receipt retains head, comparison, counts and the exact decoded profile link", async () => {
  const { readRecord } = await reader;
  const record = readRecord(head, [trusted(body)]);
  assert.deepEqual(
    { head: record.head, previous: record.previous, outcome: record.outcome, verdict: record.verdict },
    { head, previous, outcome: "unchanged", verdict: "unknown" },
  );
  assert.equal(record.contract, "11.1.0");
  assert.equal(record.captureQuality, "best-effort");
  assert.equal(record.counts.jobs, 1);
  assert.equal(record.counts.backgroundRemoved, 5);
  assert.equal(record.commentUrl, commentUrl);
  assert.deepEqual(record.executionProfileUrls, [
    "https://app.garnet.ai/public/runs/46054794028?profile=01a21e6c-0f7d-7c46-8aac-a7d7c850091c&utm_source=github&utm_medium=pr_comment&utm_campaign=garnet-labs-ghaw-garnet-reference-pr28&utm_content=execution_profile&utm_term=no_change",
  ]);
  assert.match(record.captureLimit, /recorded jobs only/);
});

test("preserves first, complete unchanged, and changed even with zero changed jobs", async () => {
  const { readRecord } = await reader;
  assert.equal(readRecord(head, [modify({ outcome: "first", previous: null })]).verdict, "first record (no comparison)");
  assert.equal(readRecord(head, [modify({ capture_quality: "complete" })]).verdict, "unchanged");
  assert.equal(readRecord(head, [modify({ outcome: "changed", changed: 0 })]).verdict, "changed");
  assert.equal(readRecord(head, [modify({ contract: "10.0.0", outcome: "changed" })]).verdict, "changed");
});

test("fails closed on missing, spoofed, stale, pending, partial or malformed evidence", async () => {
  const { readRecord } = await reader;
  const pending = "<!-- garnet-control-plane-pending-pr-comment:v1:app.garnet.ai -->";
  for (const [comments, reason] of [
    [[], /missing/],
    [[{ ...trusted(body), user: { login: "lookalike[bot]" } }], /missing/],
    [[trusted(body.replaceAll(head, previous))], /stale/],
    [[modify({ commit: previous })], /both match/],
    [[trusted(pending)], /pending/],
    [[modify({ status: "recording" })], /pending/],
    [[modify({ capture_quality: "partial", outcome: "changed" })], /partial/],
    [[modify({ incomplete: 1, outcome: "changed" })], /partial/],
    [[modify({ outcome: "not-recorded" })], /not-recorded/],
    [[modify({ contract: "99.0.0" })], /unsupported/],
    [[trusted(body.replace(summary, "<!-- garnet:summary not-json -->"))], /both match/],
    [[modify({ changed: -1 })], /counts/],
  ]) {
    const record = readRecord(head, comments);
    assert.equal(record.verdict, "record unavailable");
    assert.match(record.reason, reason);
    assert.equal(record.executionProfileUrls, undefined);
    assert.match(record.captureLimit, /recorded jobs only/);
  }
});

test("public JSON keeps every association and separates only the exact recorded runner step", async () => {
  const { readProfile } = await reader;
  const response = JSON.parse(fixture("run-41724401762.json"));
  const recorded = readProfile(profileUrl, response);
  assert.deepEqual(recorded.associations, []);
  assert.equal(recorded.runnerAssociations.length, response.profile.associations.length);
  assert.deepEqual(recorded.runnerAssociations[0].names, ["registry.npmjs.org"]);
  assert.deepEqual(recorded.runnerAssociations[0].ports, ["443 (https)"]);
  assert.ok(recorded.runnerAssociations[0].ancestry.includes("Runner.Worker"));

  response.profile.associations[0].github_step = "Install dependencies";
  delete response.profile.associations[1].github_step;
  const mixed = readProfile(profileUrl, response);
  assert.deepEqual(mixed.associations.map((row) => row.step), ["Install dependencies", null]);
  assert.equal(mixed.runnerAssociations.length, response.profile.associations.length - 2);
  assert.throws(() => readProfile(profileUrl, { profile: null }), /no matching/);
  assert.throws(() => readProfile(profileUrl.replace("app.garnet.ai", "example.org"), response), /expected an https:/);
});

test("invalid CLI input still prints the capture limit", () => {
  const run = spawnSync(process.execPath, [join(__dirname, "../read-check.mjs"), "not-a-pr"], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Usage:/);
  assert.match(run.stderr, /Capture limit:/);
});
