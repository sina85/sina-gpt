# Spec: Model Delegation Architecture — standing, project-wide worker roster

| Metadata | Details |
|---|---|
| Status | **Authoritative infrastructure spec.** Standing project-wide reference for delegated (subagent-based) content-generation work. |
| Captured from | Sina, 2026-07-18 — source of record: [`.atomic-context/model-delegation-architecture-source.md`](../.atomic-context/model-delegation-architecture-source.md) |
| Implements | Four custom project-scope agents under [`.atomic/agents/`](../.atomic/agents/): `so-orchestrator.md`, `terra-worker.md`, `sonnet5-worker.md`, `opus-worker.md` |
| Mechanism reference | `docs/subagents.md`, bundled with the installed `@bastani/atomic` package — Atomic's native subagent recursion support. (Deliberately not an absolute path here: the install location is machine-specific. See the References section.) |
| Scope | **Standing, project-wide infrastructure — not scoped to any single stage.** See §6. |
| Explicitly out of scope | Does **not** change `workflow/src/workflows/sina-gpt-loop/{codex.ts,helpers.ts}` model-routing constants. See §6. |

---

## 1. Decision context

This is a follow-up to `specs/j-space-reasoning-objective.md` Stage 0 (the
512-item probe battery construction described in
`research/j-space-curriculum-landscape.md` §8.1). While scoping how Stage 0
probe generation/evaluation should be routed across models, Sina asked for a
**standing, project-wide, reusable delegation architecture** rather than a
one-off routing decision scoped only to the probe battery. This document is
that architecture. It is infrastructure and documentation only — no probe
generation is executed by this document (see §6).

---

## 2. Roster (4 models, 2 families)

- **OpenAI**, via the `openai-codex` provider: `gpt-5.6-sol`, `gpt-5.6-terra`
- **Anthropic**: `claude-sonnet-5`, `claude-opus-4-8`

### 2.1 Pricing table — reference context only

The table below is the real bundled-catalog pricing (per Mtok, input/output)
for these four models. **It is included here purely as neutral reference
context.** It is not used to derive, adjust, or contradict the capability
ranking in §3 — see §3's explicit note on this.

| Model | Input | Output |
|---|---|---|
| gpt-5.6-sol | $5 | $30 |
| claude-opus-4-8 | $5 | $25 |
| gpt-5.6-terra | $2.5 | $15 |
| claude-sonnet-5 | $2 | $10 |

---

## 3. Sina's explicit capability ranking — AUTHORITATIVE, do not re-derive

> **GPT-5.6 Sol > Claude Opus 4.8 > {Claude Sonnet 5 ≈ GPT-5.6 Terra}**

This is **Sina's own judgment**, not a claim derived from the pricing table
in §2.1 or from any benchmark data. Sina was shown the pricing table above —
which prices Sol and Opus 4.8 as near-peers ($5 input / $30 vs $25 output) —
and explicitly overrode any peer reading of that: *"sol and opus are not
peers, sol is better than opus."*

**Preserve this ranking verbatim wherever it is referenced in this project.**
Do not "correct" it against pricing or benchmark data, and do not treat the
pricing table as evidence against it. The pricing table in §2.1 is neutral
reference context only — it never functions as a contradiction of this
ranking, in this document or in any agent built on top of it.

This ranking is also why the four custom agents in §4 do not simply mirror
pricing tiers: `opus-worker` runs at `:high` thinking rather than `:max`
(reserved for `so-orchestrator`'s Sol), which mirrors the Sol > Opus ordering
in *reasoning-effort budget*, not just in narrative description.

---

## 4. Roles

### 4.1 GPT-5.6 Sol = "SO", the orchestrator

Top of the hierarchy. **Never mutates a file itself** (see §4.5's honesty
note on what "never generates content" actually means and does not mean).
Two jobs only:

1. **Assess incoming task/sub-task complexity and delegate** to the
   right-sized inner-loop worker (§4.2–§4.4).
2. **Perform the final adversarial evaluation/judgment pass** over
   everything workers produce, regardless of which worker produced it, and
   gate every promotion of a draft to a final/frozen path (§4.5).

This is consistent with Sol's existing role in the `sina-gpt-loop` workflow
(`diagnose_gap`/`judge`/`decide_next` — reasoning/evaluation stages, per
`specs/sina-loop-workflow.md` and `STRICT_REASONING_MODEL` in
`workflow/src/workflows/sina-gpt-loop/helpers.ts`). **That existing pin is
unchanged by this document.** This architecture is additive/standing
infrastructure available to future stages and to Stage 0 probe-battery
construction (§7) — it does not replace the loop's current fixed per-stage
model routing.

Implemented as `.atomic/agents/so-orchestrator.md`:

- Model: `openai-codex/gpt-5.6-sol:max`
- `fallbackModels: anthropic/claude-opus-4-8:max` — an intentional,
  in-roster fallback ahead of Atomic's unavoidable final fallback to
  whatever model is running the invoking session (§4.6 explains why this
  cannot be fully closed off).
- Tools: `read, search, find, subagent` — deliberately **no** `write`/`edit`
  so SO can never mutate a file itself. This is a real, architecturally
  enforced guarantee about *filesystem mutation* — see §4.5 for what it does
  and does not guarantee about SO's conversational output.
- `maxSubagentDepth: 3` — see §5 for why this is 3, not the smaller "2" an
  earlier draft of this document used, and why 3 is the number that actually
  lets the delegation chain described in §4.6 run at all.

### 4.2 Three inner-loop workers, ground-up by size

#### GPT-5.6 Terra — leaf tier

Smallest/simplest sub-tasks (e.g. mechanical rewording/paraphrase
generation). Does not delegate further.

Implemented as `.atomic/agents/terra-worker.md`:

- Model: `openai-codex/gpt-5.6-terra:low` — a low thinking effort is
  appropriate because leaf-tier work is by definition mechanical and does
  not need deep reasoning; keeping the effort low also keeps latency/cost
  proportionate to the size of the sub-task.
- `fallbackModels: anthropic/claude-sonnet-5:low` — an in-roster fallback
  ahead of the unavoidable current-model last resort (§4.6).
- Tools: `read, write, edit, search, find` — **no `subagent`**.
- `maxSubagentDepth: 0` — belt-and-suspenders: even if a future edit
  accidentally granted the `subagent` tool, this frontmatter value still
  blocks further delegation from this agent.

#### Claude Sonnet 5 — mid tier

Medium complexity, "task-involved, background worker" tasks.

**Note on the existing, separate Sonnet 5 pin:** Sonnet 5 already has a
distinct, directly-pinned role in the main loop (`design_examples` stage,
via `STRICT_TASK_MODEL` in
`workflow/src/workflows/sina-gpt-loop/helpers.ts`) — that existing
mechanism/pin is **unchanged**. The new `sonnet5-worker` custom agent is a
distinct, additional entry point used only when something explicitly
delegates to it through this new subagent-based architecture (e.g.
probe-battery construction, §7), not a replacement for the loop's direct
stage-model pinning.

Implemented as `.atomic/agents/sonnet5-worker.md`:

- Model: `anthropic/claude-sonnet-5:high`
- `fallbackModels: anthropic/claude-opus-4-8:high` — an in-roster fallback
  ahead of the unavoidable current-model last resort (§4.6).
- Tools: `read, write, edit, search, find, bash, subagent`
- `maxSubagentDepth: 3` — see §5. Because this ceiling is an **absolute**
  depth counted from the top-level session (not a "remaining budget" that
  resets at each hop), it must match `so-orchestrator`'s own ceiling for
  the intended one-further-hop delegation to actually work when Sonnet 5 is
  reached via SO.
- May delegate a trivial leaf sub-step down to `terra-worker`, **or hand a
  sub-task sideways to `opus-worker`** if it turns out to need harder
  reasoning than Sonnet 5's own tier — this sideways option was present in
  the source intent (`.atomic-context/model-delegation-architecture-source.md`
  §"Recursive delegation": "it may delegate further — down to Terra for
  something trivial, or sideways to the other mid/large worker") but was
  missing from the agent's own instructions in an earlier draft.

#### Claude Opus 4.8 — largest/hardest inner-loop tier

Hardest inner-loop sub-tasks; **generates content directly** (not reserved
as fallback-only).

Implemented as `.atomic/agents/opus-worker.md`:

- Model: `anthropic/claude-opus-4-8:high` — `:high` rather than `:max` is a
  deliberate choice, not an oversight: `:max` thinking is reserved for
  `so-orchestrator`'s Sol, so the effort-tier ordering mirrors Sina's
  Sol > Opus capability ranking (§3) rather than treating Opus as
  Sol's reasoning-effort peer. Note that `:high` is **not** the
  second-highest available effort tier overall — `docs/subagents.md`'s
  documented order is `off, minimal, low, medium, high, xhigh, max`, so two
  tiers (`xhigh` and `max`) sit above `high`, and Opus 4.8 supports both. An
  earlier draft of this document mischaracterized `:high` as
  "second-highest"; it is simply the effort level chosen for this role, one
  tier below the ceiling — appropriate for the hardest inner-loop work
  (e.g. formal-reasoning/causal minimal-pair construction, §7).
- `fallbackModels: anthropic/claude-sonnet-5:high` — an in-roster fallback
  ahead of the unavoidable current-model last resort (§4.6).
- Tools: `read, write, edit, search, find, bash, subagent`
- `maxSubagentDepth: 3` — same reasoning as Sonnet 5 above (see §5):
  delegate trivial leaf sub-steps to `terra-worker`, or hand medium
  sub-steps sideways to `sonnet5-worker`.

### 4.5 Publication gate: draft-then-promote (applies to every worker)

**Problem this closes:** all three workers hold `write`/`edit` and are
independently invocable project agents (nothing stops a caller from
delegating straight to `opus-worker` and naming a final target path). §4.1's
"final adversarial evaluation before anything is frozen" promise was
previously just a narrative claim with no enforcement mechanism behind it.

**The fix — draft-then-promote, uniformly:**

1. When a worker's assignment names a final/frozen target path `P`, the
   worker writes its output to a **draft path**, not `P` — the convention
   (see each worker's own file) is to insert `.draft` immediately before
   `P`'s final extension. It never writes to `P` directly for a normal
   generation assignment.
2. The worker returns the **full content** of what it wrote, inline, in its
   response — not a path alone, not a summary. If it sub-delegated a nested
   step, it relays that sub-worker's full raw output verbatim too (§4.2's
   "relay, don't summarize" instruction on the mid/large workers).
3. `so-orchestrator` performs its adversarial evaluation over that draft
   content directly — including nested sub-worker output — never over a
   worker's own account of what it produced.
4. Only after `so-orchestrator` explicitly approves a draft does it
   re-delegate a separate, narrowly-scoped **promote** task — "copy this
   exact draft, byte-for-byte, unedited, to `P`" — to the worker that
   produced it, or to `terra-worker` for the purely mechanical copy. This is
   the only case in which a worker writes to the final path, and it is
   never a regeneration.
5. If a worker's assignment named a final target directly and it wrote
   there anyway (skipping the draft step), `so-orchestrator` treats that as
   a process violation to flag in its evaluation output, not something to
   silently accept because the content itself looks acceptable.

This means nothing reaches a final/frozen path in this architecture without
having first existed as a draft that `so-orchestrator` adversarially
reviewed. The gate is enforced by convention + SO's evaluation discipline,
not by a filesystem permission — see §4.6 for the same honesty this
document applies to the "never generates content" claim.

### 4.6 Honesty about what tool removal does and does not enforce

Removing `write`/`edit` from `so-orchestrator`'s tools is a real,
architecturally enforced guarantee: SO cannot mutate a file, full stop. It
is **not** a guarantee that SO's own conversational response can't contain
generated-feeling prose — a model with no write tool can still type a full
paragraph, code block, or data row directly into its answer. That boundary
remains a prompt-level instruction (`.atomic/agents/so-orchestrator.md`
tells SO to keep its output to short, referential verdicts), not something
the tool sandbox enforces. This document previously implied the tool
removal alone made "never generates content" architectural in the full
sense; it does not, and this section says so plainly instead of overclaiming
it. See also §9's fuller limitations discussion.

---

## 5. Recursive delegation mechanism + depth budget

Implemented via Atomic's native subagent recursion support
(`docs/subagents.md`):

- Custom agents live under project scope `.atomic/agents/**/*.md` (Markdown
  + YAML frontmatter + system-prompt body) — see the four files listed in
  the metadata table above.
- Atomic's recursion guard defaults to a hard max of 5 delegated subagent
  levels, controllable via `ATOMIC_SUBAGENT_MAX_DEPTH`, extension
  `config.maxSubagentDepth`, or per-agent frontmatter `maxSubagentDepth`
  (`0`–`5`, higher values clamped).

**`maxSubagentDepth` is an absolute ceiling on delegated levels counted from
the top-level (main) session — not a relative "remaining budget" that gets
handed down and decremented at each hop.** This is the correction to an
earlier draft of this document, which treated the numbers as relative and
as a result specified a delegation tree that could not actually run. The
engine evidence:

- `checkSubagentDepth()` (`.../subagents/src/shared/types-depth.ts:125-130`)
  blocks a `subagent` call when the caller's own absolute depth (an
  `ATOMIC_SUBAGENT_DEPTH` env counter, starting at `0` for the main session
  and incremented by 1 at every delegated hop) is `>=` the effective max
  depth assigned to that caller.
- `resolveChildMaxSubagentDepth()` (same file, lines 33–37) computes each
  new child's *effective* max depth as `min(parent's effective max,
  child's own frontmatter maxSubagentDepth)` — a per-agent value can only
  **tighten** an inherited ceiling, never relax it, exactly as
  `docs/subagents.md` states.

Concretely, with the main session at absolute depth `0`:

| Hop | Agent | Absolute depth | Effective max depth (with `maxSubagentDepth: 3` on SO/Sonnet 5/Opus) |
|---|---|---|---|
| 1 | `so-orchestrator` | 1 | `min(global 5, SO's 3) = 3` — `1 >= 3` is false, so SO **can** delegate. |
| 2 | a worker (Sonnet 5 or Opus 4.8) | 2 | `min(SO's 3, worker's 3) = 3` — `2 >= 3` is false, so the worker **can** delegate one more hop. |
| 3 | that worker's own delegate (Terra, or sideways to the other mid/large worker) | 3 | `min(worker's 3, delegate's frontmatter)` — for Terra (`0`), `3 >= 0` is true, so Terra correctly cannot delegate further (it has no `subagent` tool anyway); for a sideways Sonnet↔Opus hop (`3`), `3 >= 3` is true, so that hop is correctly the last one. |

**Why the number must be 3, not 2.** An earlier draft of this document set
`so-orchestrator: maxSubagentDepth: 2` and `sonnet5-worker` /
`opus-worker: maxSubagentDepth: 1`, reasoning (incorrectly) that "SO has a
budget of 2 remaining hops, and hands 1 of those down to each worker." Under
the engine's actual absolute-depth semantics, a worker delegated to by SO is
already at absolute depth `2`. With `maxSubagentDepth: 1` on that worker, its
effective max depth resolves to `min(2, 1) = 1`, and `checkSubagentDepth`
blocks it immediately (`2 >= 1`) — **the worker could never delegate at
all**, even to Terra for a trivial paraphrase, contradicting §4.2's stated
behavior and invalidating the worked example in §7. Setting all three of
`so-orchestrator`, `sonnet5-worker`, and `opus-worker` to
`maxSubagentDepth: 3` is the minimum change that makes the described
"SO → worker → one more hop" chain actually reachable, while still bounding
the whole tree to 3 delegated levels below the main session — a shallow,
auditable depth appropriate for bounded content-generation work, not
open-ended agentic coding.

- `terra-worker` frontmatter: `maxSubagentDepth: 0` and no `subagent`
  tool (leaf tier; cannot delegate further under any circumstance).
- Only agents that need to delegate further hold the `subagent` tool in
  their `tools` frontmatter: `so-orchestrator`, `sonnet5-worker`, and
  `opus-worker`. `terra-worker` does not — it is leaf tier by construction,
  matching `docs/subagents.md`'s "Nested and fanout boundaries": nested
  fanout is only available to agents explicitly authorized with the
  `subagent` tool, and normal (non-fanout) children never receive it by
  default.

**Known, accepted consequence of static per-agent ceilings.** `terra-worker`,
`sonnet5-worker`, and `opus-worker` are independently invocable project
agents (§4.5's premise), and `maxSubagentDepth` is a static ceiling that
cannot distinguish "I was reached via SO at absolute depth 2" from "I was
invoked directly by a user/session at absolute depth 1." If a worker is
invoked directly (not through SO), its own chain gets one extra hop of
slack before hitting the ceiling (e.g. a directly-invoked `opus-worker` at
depth 1 could delegate to `sonnet5-worker` at depth 2, which could still
delegate to `terra-worker` at depth 3). This is a structural property of
Atomic's absolute, per-agent-ceiling depth model, not something fixable
from frontmatter alone without either giving up on workers being
independently invocable or adding call-path-aware logic the mechanism does
not expose. It is noted here rather than hidden; it does not change the
3-level ceiling on the whole tree in any path.

**Recursive delegation flow, concretely:** `so-orchestrator` (Sol) delegates
a task to `sonnet5-worker` or `opus-worker` based on complexity (Terra is
not usually Sol's first choice — it is reserved for the smallest leaf-level
sub-tasks). If a worker encounters a sub-task nested inside its delegated
task, it may delegate further — down to `terra-worker` for something
trivial, or sideways to the other mid/large worker — bounded by the depth
budget above. `so-orchestrator` itself never mutates a file at any point in
this flow; it only assesses, delegates, and — once workers return their
draft output — performs the final adversarial evaluation pass over all of
it, gating promotion to any final path (§4.5).

---

## 6. Explicit scope statement

**This is standing, project-wide infrastructure, not a one-off routing
choice scoped only to the probe battery.** Sina explicitly confirmed this
scope. The four custom agents under `.atomic/agents/` are available now as
reusable infrastructure for any future delegated content-generation work in
this project, starting with Stage 0 probe-battery construction (§7 below).

**The existing main `sina-gpt-loop` workflow's fixed per-stage model pins
are unchanged by this document and remain out of scope for this work.**
Specifically:

- `STRICT_REASONING_MODEL = "openai-codex/gpt-5.6-sol:max"` and
  `STRICT_TASK_MODEL = "anthropic/claude-sonnet-5:high"` in
  `workflow/src/workflows/sina-gpt-loop/helpers.ts` are unchanged.
- The routing table in `specs/sina-loop-workflow.md` /
  `specs/j-space-reasoning-objective.md` §12 (`diagnose_gap`/`judge`/
  `decide_next` → Sol reasoning; `local-teacher`/`design_examples` → Sonnet 5
  task execution) is unchanged.
- `workflow/src/workflows/sina-gpt-loop/{codex.ts,helpers.ts}` were **not
  modified** by this task, and this document does not authorize modifying
  their model-routing constants.

This architecture is additive: it exists alongside the loop's proven
per-iteration routing, for **new/future delegated work** that the loop's
fixed stage pins do not cover — for example, one-off content-generation
sub-tasks like probe-battery construction, which is not itself one of the
loop's nine stages.

---

## 7. Application to Stage 0 probe-battery construction

> **Correction (2026-07-21, Sina).** Step 4 below no longer requires Sina to
> personally author or rewrite every frozen item; the path to frozen is now
> worker drafts (steps 1–3) + `so-orchestrator`'s adversarial review (step 3)
> + a **mechanical finalization step** (step 4, rewritten below). History is
> preserved below with inline corrections at the affected paragraphs; see
> [`specs/sina-loop-v2-jspace-workflow.md`](sina-loop-v2-jspace-workflow.md)
> and the amendment note in
> [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md)
> for the full decision and the honest provenance finding (the
> "human-authored" rule was machine-authored in the research stage and
> strengthened by this document's own 2026-07-18 adversarial-review repair —
> never a Sina decision or a literature citation — and Sina explicitly
> overrode it on 2026-07-21).

`research/j-space-curriculum-landscape.md` §8.1 and
`specs/j-space-reasoning-objective.md` §7.1 both require the Stage 0
512-item probe battery (64 base items × 8 domains, each with one relevant
intervention and one irrelevant paraphrase → 1,536 prompt instances) to be
**human-authored and reviewed**, decontaminated by family, before any model
update. Both documents also route "item construction" through this
delegation architecture. Read literally, those are in tension: workers in
this architecture are models, and model output — even after human review —
is not the same thing as human authorship. **This section resolves that
tension explicitly rather than leaving it implicit**, and this resolution
also governs how §7.1's cross-reference and §8.1's pointer should be read.
**Correction (2026-07-21, Sina):** the resolution originally drawn from this
observation — "therefore Sina must personally rewrite every item" — is
itself superseded; see step 4's correction below and the amendment note in
`specs/j-space-reasoning-objective.md`. The distinction drawn in this
paragraph (worker-draft-plus-SO-review is not the same thing as human
authorship) remains accurate as description; the conclusion the project drew
from it (therefore Sina must rewrite) is no longer the project's decision.

**Workers in this architecture produce Stage 0 *drafts*, evaluated
adversarially by `so-orchestrator` before finalization:**

**Correction (2026-07-21, Sina) — supersedes "never the human-authored item
itself" above.** That phrasing assumed a separate Sina-authored item always
existed downstream of a worker's draft. It no longer does: per step 4's
correction below, the frozen text *is* the SO-approved worker draft that
passed mechanical finalization — there is no separate "human-authored item"
it gets promoted into instead.

1. **`so-orchestrator` (Sol) assigns probe-construction *drafting*
   sub-tasks to workers by domain/item complexity**, for example:
   - Paraphrase-generation drafts (the "irrelevant paraphrase" half of each
     item pair) → `terra-worker` — mechanical rewording, leaf tier.
   - Standard base-item drafts (the bulk of the 64 items per domain across
     the non-formal-reasoning domains) → `sonnet5-worker` — task-involved,
     medium-complexity authoring work.
   - Formal-reasoning/causal minimal-pair drafts (items requiring a precise
     relevant intervention with a correct, non-obvious causal or logical
     structure) → `opus-worker` — the hardest inner-loop tier.
2. **Workers generate candidate drafts, never a final item, per the
   publication gate in §4.5** — they write to a draft path, return full
   content inline (including any nested sub-step's raw output per §4.2's
   "relay, don't summarize"), and never write to the frozen battery path
   themselves.
3. **`so-orchestrator` performs adversarial evaluation over every draft**
   before mechanical finalization (step 4) — *not* "before it goes anywhere
   near Sina," per the 2026-07-21 correction: no step in this pipeline routes
   a draft to Sina for review or rewrite at all — checking each draft against
   §8.1's
   requirements (a correct intended answer, intermediate concept sets,
   viable alternatives, invariants, and foil concepts; family-level
   decontamination; that the relevant intervention actually changes the
   answer/interpretation and the irrelevant paraphrase does not). A draft
   that fails is re-delegated for correction, exactly as §4.1 describes.
4. **Mechanical finalization is the path to frozen — no Sina rewrite
   required.** `so-orchestrator`'s adversarial approval in step 3, plus a
   separate **mechanical finalization step** (full deterministic
   re-validation, decontamination/novelty checks, and a provenance-field
   update from `machine_draft_pending_sina_rewrite`/`pending` to a new
   machine-final status — see `specs/sina-loop-v2-jspace-workflow.md` §5),
   is what makes an item eligible to freeze.

   **Correction (2026-07-21, Sina) — supersedes the prior text of this
   step.** This step previously required "Sina personally authors or
   rewrites every item that will actually be frozen into the battery," on
   the theory that human review of model output is not the same thing as
   human authorship. Sina explicitly overrode that requirement on
   2026-07-21. Recorded honestly: that requirement was never itself a Sina
   decision or a literature citation. `research/j-space-curriculum-
   landscape.md` §8.1 item 2 (machine-authored, 2026-07-17) named
   "human-author/review the probes"; *this* step's stricter "Sina
   personally rewrites every item" reading was added by this document's own
   2026-07-18 adversarial-review repair to resolve the contradiction with
   model workers drafting — a machine consistency repair, not a Sina
   decision — and it crept back in after Sina had already pushed back on
   human-over-model authorship earlier that same day. See
   `specs/j-space-reasoning-objective.md`'s 2026-07-21 amendment note and
   `specs/sina-loop-v2-jspace-workflow.md` §1–§2 for the full provenance
   finding and the humanless mechanisms (mechanical decontamination,
   cross-family drafting separation, causal J-lens evidence design,
   freeze-before-reading) that replace what this human-authorship
   requirement protected.
5. **Only after step 4's mechanical finalization** does the item become
   eligible for the promote step in §4.5 — copying the SO-approved draft
   text, byte-for-byte, to its frozen path. Mechanical finalization does not
   rewrite item content; it certifies the draft (structural validation,
   decontamination/novelty checks) and re-stamps its provenance fields.
   There is no separate "Sina-authored text" to copy instead — the frozen
   text is the worker draft that passed steps 2–4, per the 2026-07-21
   correction to step 4 above.

This routing is a **plan for how Stage 0 should be executed**, not an
authorization to execute it now. Per `specs/j-space-reasoning-objective.md`
§11, the project remains in a research-first phase: no corpus is selected,
no training is authorized, and this document does not run or authorize any
probe-generation task. **This non-authorization is unchanged by the
2026-07-21 correction above**: that correction changes *what* the
finalization tool in step 4 must do, not whether this document authorizes
running it now — it does not.

---

## 8. Validation performed for this document (original authoring pass)

- Each new agent file's frontmatter was checked against the schema in
  `docs/subagents.md` (required/optional fields, model id syntax
  `provider/model:thinking`, and `maxSubagentDepth` range `0`–`5`).
- Checked for filename/name collisions against existing builtin agents
  (`subagent({ action: "list" })`) and the (previously empty)
  `.atomic/agents/` project directory before authoring — none found.
- `workflow/src/workflows/sina-gpt-loop/{codex.ts,helpers.ts}` were read but
  **not modified**; `STRICT_REASONING_MODEL`/`STRICT_TASK_MODEL` and their
  stage routing are unchanged.
- No live multi-agent generation run, and no probe-generation task, was
  executed as part of authoring this document.

---

## 9. Known limitations and residual risks (acknowledged, not hidden)

This section exists because an earlier draft of this document overstated
what the architecture actually guarantees in three places. Restated
honestly:

1. **Model fallback can fail open past the approved roster.** Atomic
   automatically appends the current session's selected model as the final
   fallback candidate after `model` and configured `fallbackModels` are
   exhausted on a retryable failure — this is unconditional engine behavior
   (`docs/subagents.md` "Fallback models";
   `.../subagents/src/runs/shared/model-fallback.ts:39-57`'s
   `buildModelCandidates`, which always appends `currentModel` last) and
   cannot be disabled from agent frontmatter. Each of the four agents now
   declares an explicit, in-roster `fallbackModels` entry (§4.1–§4.4) so a
   retryable failure prefers a known-good roster model first, but the
   unconditional last-resort append to "whatever model is running the
   invoking session" is a property of the mechanism this document cannot
   close off. If that invoking session happened to be running Fable 5 or
   Copilot, a retryable failure on a roster model could in principle admit
   one of them — violating the source intent's "No Fable 5 anywhere... Never
   Copilot" constraint
   (`.atomic-context/model-delegation-architecture-source.md` §"Constraints
   carried over"). **Operational mitigation (not a code fix): only invoke
   this architecture from sessions already running an approved-roster
   model.** **Cross-document note (2026-07-21):** this is the one documented
   gap in the project's otherwise-absolute "No Fable 5 anywhere... Never
   Copilot" invariant as restated in
   `specs/sina-loop-v2-jspace-workflow.md` §3 and
   `specs/j-space-reasoning-objective.md` §12. Those two documents' own
   stages close the gap by a *different* mechanism — a strict two-entry
   allowlist asserted in code after session creation
   (`runStrictStage`/`STRICT_REASONING_MODEL`/`STRICT_TASK_MODEL` in
   `workflow/src/workflows/sina-gpt-loop/codex.ts`/`helpers.ts`, and v2 §8's
   explicit preference for flat, pinned-model stages over routing through
   *this* subagent-based architecture, precisely because of the fail-open
   risk documented here) — not by this document's `fallbackModels`
   mitigation, which remains fail-open-capable as described above. Any
   future stage that routes through `so-orchestrator`/the worker roster
   (rather than a flat pinned stage) inherits this document's fail-open gap,
   not the stronger code-level guarantee.
2. **"Never generates content" is a filesystem-mutation guarantee, not a
   response-content guarantee.** See §4.6. Removing `write`/`edit` from
   `so-orchestrator` is real and architecturally enforced for file
   mutation; it does not and cannot stop SO's own response text from
   containing generated-feeling prose. The mitigation is a prompt-level
   instruction (keep responses to short referential verdicts), which is
   real but not hard-enforced by the tool sandbox.
3. **Static per-agent depth ceilings cannot distinguish call path.** See
   §5's "Known, accepted consequence" — a worker invoked directly (rather
   than via SO) gets one extra hop of delegation slack versus the same
   worker reached through SO, because `maxSubagentDepth` is a flat ceiling
   with no notion of "how I was reached."

None of these three are fixed by this document; they are limitations of the
underlying mechanism (1, 3) or of any LLM-based content boundary (2). This
document's job is to make them visible and to apply the mitigations that are
actually available (in-roster `fallbackModels`, a prompt-level output
discipline, and the absolute-depth math in §5), not to claim problems that
cannot be closed off from `.atomic/agents/**/*.md` frontmatter are solved.

---

## 10. Remediation record — this revision

This revision responds to a review that found six HIGH/MEDIUM issues in the
original version of this document and the four agent files it specifies.
Summary of what changed and why (full rationale is inline in the relevant
section above):

| Issue | Section(s) changed |
|---|---|
| `maxSubagentDepth` treated as relative when the engine counts absolute depth, making the documented worker→Terra/sideways delegation impossible | §5 (rewritten); `so-orchestrator`/`sonnet5-worker`/`opus-worker` frontmatter changed `2`/`1`/`1` → `3`/`3`/`3` |
| Explicit `model` fields are not strict pins; Atomic appends the current session model as an unconditional last-resort fallback | §4.1–§4.4 (added `fallbackModels`), §9 item 1 (honest limitation, not claimed solved) |
| Stage 0 simultaneously specified as human-authored and model-generated | §7 (rewritten: workers produce drafts only; Sina must personally author/rewrite the frozen item — step 4 added; **step 4 itself later superseded 2026-07-21, see §7's own inline correction — no human rewrite is required today**); cross-references in `research/j-space-curriculum-landscape.md` §8.1 and `specs/j-space-reasoning-objective.md` §7.1 updated to match |
| Final SO review before freezing was promised but not enforced (workers can write directly to targets) | §4.5 (new: draft-then-promote publication gate), reflected in all four agent files |
| "Never generates content" overclaimed as architecturally enforced beyond filesystem mutation | §4.6 (new honesty section), §9 item 2 |
| Sonnet 5 lacked the source-specified sideways escalation to Opus 4.8 | §4.2 (Sonnet 5 subsection), `sonnet5-worker.md` |
| `:high` incorrectly called the second-highest effort level (`xhigh`/`max` sit above it) | §4.2 (Opus subsection) |
| Stale/nonportable spec cross-references (§5↔§6 mix-ups, §6↔§7 mix-up, absolute machine path) | Metadata table, §1, §4 refs, References section |

Validation for this revision:

- Re-read `docs/subagents.md` and the engine source
  (`.../subagents/src/shared/types-depth.ts`,
  `.../subagents/src/runs/shared/model-fallback.ts`) to confirm the
  absolute-depth and fallback-append claims above against actual code, not
  just prose docs.
- Confirmed the §3 capability ranking text is unchanged (byte-identical)
  from the prior revision.
- Confirmed `workflow/src/workflows/sina-gpt-loop/helpers.ts` remains
  unread-only / unmodified; `STRICT_REASONING_MODEL` and `STRICT_TASK_MODEL`
  unchanged.
- Re-checked all four agent frontmatters against `docs/subagents.md`'s
  schema and for name/filename collisions.
- Ran `bun run typecheck` in `workflow/` to confirm nothing else broke.
- No live multi-agent generation run, and no probe-generation task, was
  executed as part of this revision.

---

## References

- Source intent: [`.atomic-context/model-delegation-architecture-source.md`](../.atomic-context/model-delegation-architecture-source.md)
- Custom agents: [`.atomic/agents/so-orchestrator.md`](../.atomic/agents/so-orchestrator.md), [`.atomic/agents/terra-worker.md`](../.atomic/agents/terra-worker.md), [`.atomic/agents/sonnet5-worker.md`](../.atomic/agents/sonnet5-worker.md), [`.atomic/agents/opus-worker.md`](../.atomic/agents/opus-worker.md)
- Subagent mechanism docs: `docs/subagents.md`, bundled with the installed `@bastani/atomic` package (on this machine, under `@bastani/atomic`'s global install location — resolve via your own package manager rather than relying on a hardcoded path, since it differs per machine)
- Engine evidence for §5/§9: `.../subagents/src/shared/types-depth.ts` (depth-guard logic), `.../subagents/src/runs/shared/model-fallback.ts` (fallback-candidate building)
- Governing objective: [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md)
- Stage 0 probe battery: [`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md) §8.1
- Main loop's unchanged model routing: [`specs/sina-loop-workflow.md`](sina-loop-workflow.md), `workflow/src/workflows/sina-gpt-loop/helpers.ts`
- v2 pipeline spec (§7's 2026-07-21 supersession, mechanical finalization contract): [`specs/sina-loop-v2-jspace-workflow.md`](sina-loop-v2-jspace-workflow.md)
