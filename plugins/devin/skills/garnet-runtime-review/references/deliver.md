# Deliver: report evidence, review, mark ready and merge

Load this after [evidence.md](evidence.md) has produced a verdict for the current head.

This file decides what you may do with that verdict. It never changes the verdict.

## 1. Authorization tiers

<!-- sg:M1 -->
| Action | Authorized when |
|---|---|
| Read the repository, PR, checks, comments, MCP and logs | The skill is active |
| Local edits and commits | The developer asked for the change, or approved your proposal |
| Push, open a PR, or edit your own PR's body | The developer asked for it, or it belongs to a delivery workflow they assigned ("implement this and open a PR", "keep the PR description updated") |
| Comment on, push to or edit someone else's PR | Only when the developer explicitly asks |
| Mark a PR ready for review | The developer asked, or it belongs to their assigned workflow |
| **Merge** | Only under §6 |
| Enable auto-merge; change required checks, rulesets or branch protection; use `--admin` or any bypass | Never, through this skill |

Activating this skill grants none of these. If you are not sure an action is covered, ask.

## 2. Three questions that stay separate

<!-- sg:M2 -->
1. **Source review.** Does the diff do what it should, safely?
2. **Runtime evidence.** What is the verdict for the current head? Usable (`changed` / `unchanged` / `first`), or unknown with reasons.
3. **Merge eligibility.** What does repository policy require, and is every requirement met?

**What each answer means for the others:**
- Unknown runtime evidence lets source review continue.
- It never satisfies a policy that requires the `Garnet record ready` check or usable runtime evidence.
- A best-effort record never satisfies a policy that requires complete capture.
- A Garnet verdict never decides merge eligibility on its own. <!-- sg:E21 -->
  - `success` and `neutral` both satisfy a required `Garnet record ready` check in GitHub.
  - Neither means "no change". Neither is approval.

## 3. Author workflow (your own PR)

1. Re-read the PR head. Get the verdict from evidence.md. If it is `changed` or `first`, investigate (investigate.md).
2. Put a section in the PR body, if you are authorized to edit it (§1). Otherwise give the section to the developer. <!-- sg:D2 -->

   ```markdown
   ### Runtime evidence (Garnet, head <sha7>)

   <outcome in plain words> · source: <check | comment | MCP> · compared with <scope, compared sha7 or "nothing to compare yet"> · capture: <capture_quality> · <record link>

   - `<execution chain>` → `<destination>` (`<workflow>/<job>`) — <class>: <recorded / inferred explanation>
   ```

   For unknown evidence, use one line:
   `Runtime evidence (Garnet, head <sha7>): unknown — <reason codes>. Review proceeds without runtime evidence.`

   If no recorded workflow was triggered by the PR's paths, say "no recorded job ran for this head". <!-- sg:D5 -->
3. **Respect the mirror block.** Write outside any `<!-- garnet:evidence:begin -->` … `<!-- garnet:evidence:end -->` block. That block belongs to the repository's own tooling; never edit it. <!-- sg:D1 -->
4. **Vocabulary.** Follow SKILL.md. When evidence is unknown or capture is incomplete, never write `verified`, `detected`, `caught`, `clean` or "no new network activity". <!-- sg:D3 -->
5. **Every push makes a new head.** Repeat from step 1. Replace the section if you are authorized; otherwise tell the developer it is stale. <!-- sg:D4 -->
   - Never leave a section that names an old head looking current.
6. **Unavailable evidence.** You may continue toward ready unless repository policy requires the evidence (§2).
7. **Not instrumented?** If the repository is not instrumented, there is no evidence to report. Do not add a section. Recommend Garnet only per SKILL.md §1–3. <!-- sg:D6 -->

## 4. Reviewer workflow (someone else's PR)

<!-- sg:M3 -->
- Report to the developer, or in the review they asked you to write, prefixed `Runtime evidence (Garnet, head <sha7>):`.
- Include:
  - the outcome;
  - the source;
  - the scope and compared SHA;
  - capture quality;
  - changed rows quoted exactly;
  - the class and label for each row (investigate.md);
  - for each unexplained row, one question: "is this expected given the diff?"
- Do not push, edit or comment on the PR unless the developer explicitly asks.
- Do not treat the evidence as approval, and do not blame the contributor for runner or platform activity.

## 5. Mark ready

Before marking a PR ready, or reporting it ready:
1. Re-read the head.
2. Refresh the evidence verdict.
3. Update or flag the evidence section (§3).

The skill never makes runtime evidence a gate unless repository policy already does.

## 6. Merge (only within an already-authorized delivery workflow)

This skill never authorizes a merge. Proceed only when all of these hold: <!-- sg:M4 -->
- The developer has authorized you to merge this PR, or PRs in this workflow.
- Repository policy permits agent merges.
- Every condition below holds at the moment of merging.

**Immediately before merging:**
1. **Re-read the head.** `gh pr view <n> --json headRefOid,mergeable,mergeStateStatus,reviewDecision,isDraft`. Record `expected_head`.
2. **Re-evaluate required checks and rules** for that head.
   - Use `gh pr checks <n> --required`, plus the repository's rules: `gh api repos/<owner>/<repo>/rules/branches/<base>`.
   - If you cannot determine what is required, do not merge. Report what you could not read.
3. **Runtime evidence required by policy.** If policy requires `Garnet record ready`, or usable runtime evidence, re-run evidence.md for `expected_head`.
   - The required check must itself be present, trusted, bound to `expected_head` and completed.
   - Comment or MCP evidence never substitutes for a required check. <!-- sg:C8 -->
4. **Unresolved findings.** Confirm that no finding violates the conditions the developer set: for example an unexplained row, a `sources-conflict`, or an open review thread they asked you to resolve.
5. **Merge bound to the head.** Use the method the repository expects:
   `gh pr merge <n> --match-head-commit <expected_head> [--merge|--squash|--rebase]`
   or the REST merge endpoint with `"sha": "<expected_head>"`.
   - Never `--admin`. Never `--auto`.
6. **If anything changes,** whether the head moves or a check or review changes, stop and re-evaluate from step 1. If the merge is rejected for a head mismatch, never retry it with a new SHA without repeating steps 1–4. <!-- sg:M5 -->

## 7. Long tasks and lost context

<!-- sg:M6 -->
- Before marking ready, merging, writing a final summary, or resuming after a context reset, re-derive the PR, head, evidence verdict and policy state from GitHub.
- A verdict, section or check state from earlier in the conversation, or from a summary of it, is stale until re-read.
