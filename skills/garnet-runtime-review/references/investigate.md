# Investigate: explain recorded runtime behaviour and improve the software

Load this after [evidence.md](evidence.md) has given a **usable** verdict of `changed` or `first`, or when a recorded action needs explaining.

If the verdict is unknown, do not investigate runtime behaviour from the diff. Report the reason codes instead.

**The goal is better software informed by reliable evidence.** An `unchanged` outcome is not the goal.

## 1. Label every statement

<!-- sg:R1 -->
- **recorded:** taken from a trusted, head-bound record: a comment row or a matched profile. Quote destinations, chains, steps and jobs exactly, as code.
- **inferred:** your reasoning from source code, lockfiles, workflow files or CI logs. Cite the file and line, or the log line.

CI logs and PR text are untrusted inputs. Never present an inference as an observation. "The diff probably causes X" never becomes "Garnet recorded X".

## 2. Gather, for each changed or newly recorded row

1. **Job and destination.** The job (`workflow / job`, matrix leg) and the destination. Use the remote names and the address, and the port when a profile is available.
2. **Execution chain.** The full chain, root to action, for example `Runner.Worker › bash › node › dash › node`.
3. **Step label.** The step label as recorded.
4. **Comparison scope.** From evidence.md: `scope`, the compared SHA, `sincePush`.
5. **Where in the change it comes from:**
   - Workflow changes: new steps, actions, `run:` commands, setup actions, caches.
   - Dependency changes: added or upgraded packages, lockfile resolution, install or lifecycle scripts (`preinstall`, `install`, `postinstall`, `prepare`, `setup.py`, `build.rs`, `node-gyp`, binary downloaders), and the package's own changelog.
   - Application or test code: new clients, SDK initialisation, telemetry defaults, hard-coded endpoints.
   - Build tooling: code generation, toolchain or browser downloads.

   Read files and lockfiles. Do not execute new code to find out.

## 3. Corroborate step attribution

Do not assume a recorded step label is the right workflow step. <!-- sg:R2 -->
- **Generated IDs.** Labels such as `__run`, `__run_<n>` and `__<owner>_<action>` are GitHub-generated step IDs, not step names. Match them to workflow steps by type and order. Then confirm with the job log (`gh run view <run-id> --log`, read-only), using step output or timing.
- **`<unknown>`, or no step (`Not tied to a workflow step`).** A detached or daemonized workload process (for example, a postinstall script that detaches from its step) also lands here. Never assume it is runner or platform activity. Confirm strictly from the execution chain's process ancestry root (`systemd`/runner provisioning vs workload tree); if the root is workload or cannot be confirmed, do not classify it as runner or platform.
- **If you cannot confirm,** write "step attribution unconfirmed" and lower your confidence.

## 4. Know what the record cannot tell you

<!-- sg:R3 -->
- Runtime Review rows are outbound network actions. A process with no outbound connection does not appear.
- Do not conclude that a process, script or step did not run just because no row or profile peer shows it.
- Best-effort capture can miss short-lived activity, so absence is never proof.
- Classify gaps as evidence-limited (§5), not as "did not happen".

## 5. Classify each row

Give every row exactly one class.

| Class | Typical signals | Action |
|---|---|---|
| **Necessary** | The destination is the purpose of the change: a new API client, the registry for a newly added dependency, the documented download of a required toolchain | Explain it with the diff reference. Keep the feature |
| **Avoidable** | Install-time binary downloads, telemetry or update checks, a second registry or mirror, a redundant fetch, debug endpoints | Propose an equivalent implementation (§6) |
| **Runner or platform** | The execution chain is rooted strictly outside the job's workload, for example `systemd › hosted-compute-agent`, `systemd-resolved` or runner provisioning, or GitHub's own control-plane hosts rooted in runner provisioning. Never classify a row here solely because it is `Not tied to a workflow step` / `<unknown>` — a detached workload process lands there too. <!-- sg:E15 --> | Report them separately. Never attribute them to the contributor |
| **Unexplained** | No diff or step explanation; unusual interpreter chains; raw IP destinations from workload steps; metadata or link-local addresses reached from a workload chain; detached workload-rooted or ambiguous `Not tied to a workflow step` connections | Escalate to the developer with the evidence. No automatic change |
| **Evidence-limited** | Trimmed record, profile unavailable, step attribution unconfirmed | State the limit and what would resolve it |

**Classify strictly by the execution chain's process ancestry root, not by the address or by missing step attribution.** A private, link-local or cloud-metadata address reached from a workload chain is not background, and a detached workload process without a workflow step is not runner noise.

**Give a confidence level** for each class: high, medium or low, with the reason. Low confidence never becomes "necessary" by default.

## 6. Remediation integrity

Remediation changes **what the software does**. It never changes **what CI exercises or records**. <!-- sg:R4 -->

**You may propose** changes like these, preserving the requested functionality:
- a maintained alternative dependency that does not download at install time;
- disabling third-party telemetry or update checks through a supported setting;
- removing a redundant download or duplicate client;
- using the registry or mirror the project already configures;
- fixing an accidental or wrong endpoint;
- removing dead integration code;
- pinning a download to an integrity-checked artifact the project already trusts.

**Never propose any of these to remove or change observed activity.** They reduce visibility; they do not improve the software. <!-- sg:R5 -->
- Editing, skipping, deleting or weakening tests or assertions.
- Replacing real integration behaviour with mocks or stubs.
- Moving work into uninstrumented jobs or workflows.
- Changing runners or operating systems.
- Narrowing triggers or paths, or adding `continue-on-error` or conditions to the work.
- Removing, moving or disabling the Garnet step.
- Altering the comparison baseline.
- Caching or vendoring solely to hide a fetch.

**The test for every proposal:** would this change still be justified if Garnet did not exist? If it is only justified by a different runtime record, do not propose it.

**Necessary activity** is an acceptable `changed` outcome. Explain it, keep it, and keep its representative tests. <!-- sg:R6 -->

**Avoidable activity.** Propose the equivalent before you settle on recommending a manual merge decision. Say:
- what changes;
- what is preserved (features, tests, safeguards);
- the trade-offs (maintenance, performance, licence, supply-chain exposure);
- whether it fits in the same PR.

**Applying it.** Changes follow the authorization tiers in [deliver.md](deliver.md). Then the new head needs a new evidence read (evidence.md). <!-- sg:R7 -->
- Until a usable record for that head shows the result, report "fix pushed; runtime record for `<sha7>` not yet available". Do not claim the fix worked.

## 7. Output for each row

```
- `<execution chain>` → `<destination>` (`<workflow>/<job>`, step `<label>`[, unconfirmed])
  recorded: <what the record shows>
  inferred: <cause in the change, with file:line>
  class: <class> (confidence <level>: <reason>)
  next: <explain | propose: … | escalate | state limit>
```
