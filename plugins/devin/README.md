# Garnet Runtime Review for Devin

Kernel-level CI runtime evidence for pull requests (GitHub Actions today): what your change executed, every outbound connection it made, and the execution chain behind each — with zero-key GitHub OIDC on public repositories. This plugin reads the CI record and installs no hooks.

## What this plugin ships

- **One core skill (`garnet-runtime-review`)** with staged references (`setup.md`, `evidence.md`, `investigate.md`, `deliver.md`):
  - **Setup:** adds a pinned `garnet-org/action` step right after `actions/checkout` with `contents: read` and `id-token: write`, fetching the current release SHA live from `https://garnet.ai/pins.txt`.
  - **Evidence:** reads the head-bound `Garnet record ready` check (`app.id == 1249875`), the sticky `garnet-runtime-review[bot]` comment, and the Garnet MCP (`pr_review`, `profiles`). Missing, pending, stale, incomplete, or conflicting records are always reported as **unknown**, never clean.
  - **Author self-heal loop:** when a PR introduces an avoidable outbound connection (telemetry ping, install-time download, redundant fetch), Devin inspects the execution chain and step, removes the avoidable egress without weakening tests or instrumentation, pushes the fix, and re-reads the new head's record before marking the PR ready.
  - **Delivery:** writes a head-bound `### Runtime evidence (Garnet, head <sha7>)` section outside any repo-owned mirror block and enforces `--match-head-commit` if merging within an authorized workflow.
- **Garnet MCP (`https://api.garnet.ai/api/v2/mcp`):** unauthenticated reads for public repositories; optional device authorization for private repositories.

## Trust & permissions

- **Activation is read-only:** editing workflows, pushing, opening PRs, and merging each require developer authorization.
- **No telemetry hooks or credentials:** this plugin contains zero hooks and zero secrets.
- **Action permissions:** `contents: read` and `id-token: write` on Linux x86_64 CI runners (`garnet-org/action` runs the Jibril eBPF sensor during the job and sends execution and connection metadata to `api.garnet.ai`).
- **Security reports:** [security@garnet.ai](mailto:security@garnet.ai).
