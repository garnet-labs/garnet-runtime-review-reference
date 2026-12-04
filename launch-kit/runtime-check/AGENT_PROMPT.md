# Add Garnet to my repository

Copy this prompt into your coding agent:

> Read https://docs.garnet.ai/agent-setup.md and add Garnet to this repository’s existing supported PR workflows. Follow the current pin and permission instructions. Complete the PR and current-head verification steps, handing the GitHub App installation to me if needed. Return the Runtime Review link, the recorded job scope, and the capture limit. Do not call missing or best-effort no-change evidence “safe” or “clean.”

**Before handoff on the second PR and later:** Give the agent the [author loop](../snippets/AGENTS.md) and the [live consume contract](https://docs.garnet.ai/consume.md). Read the trusted App record once for the current head, cite its scope and limits, and investigate unexpected step chains and destinations against the diff. If no usable record is available, say so and continue without waiting.
