# Can your AI reviewer explain this green PR?

**Demo receipt: PENDING.** Fill these fields only from the first recorded demo run and its verified comparison; never use illustrative results. A first record alone cannot establish anything new.

| Dependency change | What CI recorded |
| --- | --- |
| Diff: `<manifest change>` | Verdict: `<recorded outcome>` |
| Head: `<head sha>` | Job and step: `<job and step>` |
| Compared with: `<recorded base>` | Chain → destination: `<ancestry chain>` → `<destination>` |
| Runtime Review: `<exact comment URL>` | Execution Profile: `<exact profile URL>` |

Capture: `<declared capture quality>` · recorded job only.

Garnet Runtime Check is an open client/example kit powered by Garnet; Garnet's recorder stays closed.

## Run the example

1. Copy the **contents** of [`example/`](example/) (including `.github/`) into an operator-owned public repository. Use Node.js 20 locally.
2. Install the [Garnet Runtime Review App](https://github.com/apps/garnet-runtime-review) on that repository. Push the unchanged example to `main` and verify that its CI job recorded a baseline.
3. Create two branches from that same base. On each branch, run the matching command from this kit, substituting your example repository's path for `/demo`. Commit the change and open a PR.

   ```sh
   bash cases/apply.sh quiet /demo
   bash cases/apply.sh side-effect \
     /demo
   ```

   Quiet bumps a local package with no scripts. The side-effect fixture makes one bounded, bodyless HTTPS GET to `https://example.org/` and ignores failures. If you set `RUNTIME_CHECK_DESTINATION` in the install step, use an approved, operator-controlled HTTPS endpoint without credentials or query parameters.

4. Read each PR once after CI. `--json` prints machine-readable output. To inspect a job's associations, add `--profile` with the exact public link from the comment; inspect the step and ancestry before attributing a destination to the install.

   ```sh
   node read-check.mjs 'ORG/REPO#1'
   ```

## Add this to my repository

[Copy the agent setup prompt](AGENT_PROMPT.md) to use Garnet in your existing CI.

## Limits

- Linux x86_64 GitHub-hosted runners only. Capture is best effort and scoped to the recorded job. The public profile is egress-centric: processes without recorded egress do not appear.
- A connection does not establish data exfiltration. A first record is not a new behavior claim. Missing or incomplete evidence is not evidence of no change.
- In a 14-day mirror measurement, 43 of 115 usable comparisons (37.4%) had a noise-only changed outcome: runner/platform traffic 34/115 (29.6%), CDN alias naming 9/115 (7.8%). The quiet PR can itself show `changed`. Read the recorded step and chain before attributing the change to a dependency.

[Setup](https://docs.garnet.ai/agent-setup.md) · [Consume the record](https://docs.garnet.ai/consume.md) · [Packaging decision](SCOPE.md)
