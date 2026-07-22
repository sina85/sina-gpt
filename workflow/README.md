# sina-gpt-loop — Atomic workflow

> **Superseded by `specs/sina-loop-v2-jspace-workflow.md` (2026-07-21).** This
> document/workflow implements the **legacy identity/knowledge guardrail
> pilot** — one of two things this repository calls "the loop." It remains
> accurate documentation of that pilot and is **not deleted or rewritten** by
> this notice. The current, authoritative pipeline for improving J-Space
> reasoning is
> [`specs/sina-loop-v2-jspace-workflow.md`](../specs/sina-loop-v2-jspace-workflow.md)
> (stages 1–10, agentic J-lens analysis, mechanical Stage 0 finalization in
> place of the Sina-rewrite gate the "Known caveats" section below still
> references as blocking real training). Read this document for how the
> identity/knowledge guardrail pilot works today; read the v2 spec for where
> the project is going.

One iteration of the (already manually-validated) sina-gpt identity/knowledge
training loop, encoded as an Atomic workflow. One iteration per invocation, with
the **two load-bearing human gates** the pilot proved matter.

## Governing objective

The single top-level objective for this workflow is **higher-order internal/
J-Space reasoning quality** — not coding, generic task completion, polished
[`specs/j-space-reasoning-objective.md`](../specs/j-space-reasoning-objective.md)
(captured from Sina, 2026-07-17 — date corrected from an earlier "2026-07-18";
see `.atomic-context/jspace-objective-source.md`). Priority order: (1) internal/
J-Space reasoning quality — primary; (2) observable evidence of it (concise
structured rationale, artifact analysis, and — once built — J-lens
readouts) — secondary/diagnostic; (3) answer/task correctness (gap-closure,
capability canary below) — **guardrail / secondary diagnostic only**, never
sufficient alone, and **never moves the current-best checkpoint** (no
`read_jspace` artifact exists to validate a promotion against — see "Known gap"
and Stage 9 below). Exhaustive visible chain-of-thought is rejected as a
training target, and no stage asks a model to reveal private/hidden
reasoning — stages only inspect observable answer text, structured
rationale, and artifacts. **This is the legacy identity/knowledge GUARDRAIL
PILOT**, not the J-Space curriculum research pipeline in
`research/j-space-curriculum-landscape.md`.
## ⚠️ SDK-version note (read this first)

The spec/skill describe the **old** Atomic authoring API
(`defineWorkflow().for("Codex").run().compile()`, `ctx.stage(4 args)`,
`s.session.query()`, `runWorkflow`). The **installed** `@bastani/atomic` is
**0.9.8**, which *removed* all of that. This workflow is authored against the
real installed API:

| Spec / old API | Installed 0.9.8 (used here) |
| --- | --- |
| `defineWorkflow({…}).for("Codex").run(cb).compile()` | `workflow({ name, description, inputs, outputs, run })` |
| `inputs: WorkflowInput[]` | typebox: `inputs: { focus: Type.Union([...]), … }` |
| `ctx.stage(stageOpts, clientOpts, sessionOpts, cb)` + `s.session.query()` | `ctx.stage(name, { model, … })`, then direct `sendUserMessage()` for strict real runs or `prompt()` for stubbed dry runs |
| user-input SDK callbacks | `ctx.ui.input()` / `ctx.ui.confirm()` |
| `.for("Codex")` picks the agent | each model-backed stage is pinned to `openai-codex/gpt-5.6-sol:max` or `anthropic/claude-sonnet-5:high` |
| `runWorkflow({ workflow, inputs })` | `run(definition, inputs, opts)` (programmatic) **or** the `atomic` agent's `/workflow` slash command |

## Files

```
workflow/
├── package.json                 # type:module; deps @bastani/atomic@0.9.8 + typebox + commander
├── tsconfig.json                # NodeNext; paths alias @bastani/workflows → the installed SDK
├── .atomic/workflows/
│   └── sina-gpt-loop.ts         # discovery entry (default-exports the definition)
└── src/
    ├── codex-worker.ts          # composition root (Commander): dry-run in-process, or launch the atomic agent
    └── workflows/sina-gpt-loop/
        ├── codex.ts             # the workflow: 9 stages, 2 gates, tiered teacher, DRY_RUN
        └── helpers.ts           # strict model configs, prompts, fake-file stubs, validators, stub adapters
```

## Strict model policy and the 9 stages

The workflow uses a two-entry allowlist with no alternate model routes:

| Stage class | Exact model | Assigned stages |
| --- | --- | --- |
| Reasoning / judgment | `openai-codex/gpt-5.6-sol:max` | `diagnose_gap`, `judge`, `decide_next` |
| Task execution / file-and-tool-heavy | `anthropic/claude-sonnet-5:high` | `local-teacher`, `design_examples` |

Both strict configs preserve `excludedTools: ["ask_user_question"]`, so only the
two explicit `ctx.ui` gates can pause for user input. A configured model/provider
failure stops its stage visibly — no Copilot, Fable, or fallback route is
authorized anywhere in this workflow. Real-mode stages assert the resolved
session's model against this table both before and after sending the prompt,
throwing on any mismatch or unresolved model (MEDIUM-10 correction — closes the
host-model escape path where catalog-lookup failure at session creation could
otherwise pick a host-selected model). This table **supersedes** (not "remains
unchanged from") the locked routing in `specs/2026-07-13-sina-gpt-training-loop.md`
§10 (HIGH-4 correction) — the ChatGPT browser teacher, SmolLM3 student inference,
and Modal training/evaluation paths are outside this stage policy and unchanged.

## Known gap: no `read_jspace` stage

`specs/2026-07-13-sina-gpt-training-loop.md` §5 named a
`read_jspace(student, Gap[]) → JReadout` door between `diagnose_gap` and
`design_examples`. **This workflow does not implement it.** Every stage
above operates on teacher/student/gap/before/after answer text only, so
**this workflow cannot prove that J-Space or internal reasoning
improved** — only that visible answer behavior changed. A planned
artifact/interface (`jspace_readout.json`, schema sketched, not built) is
specified in `specs/j-space-reasoning-objective.md` §10. No J-Space
generation, lens fitting, or Modal run for it exists here.

## Research-first dataset phase

No corpus is selected or downloaded by this workflow beyond its existing
hand-authored identity/knowledge pilot data. Dataset expansion is governed
by the research-first pilot in
[`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md)
(admission/rejection rubric, Stage 0 probe battery + lens validation, Stage 1
per-source audit) — none of which has run yet.

Deterministic Modal/browser/file work is **plain TypeScript** in `run()`; only the
five model-backed stages use agent sessions.

1. **pose** — TS: make `pilot/iter<N>/`, stage `questions.json`.
2. **teacher** — branch on `focus`:
   - `general` → **local-teacher** (task/tool model): answer each question grounded in Sina's history export → `teacher.json`.
3. **student_infer** — TS: greedy generate on `prev_checkpoint` → `student.json`.
4. **diagnose_gap** — reasoning model: teacher vs student → `gap.md`.
5. **HUMAN GATE #2 — reconciliation** (`ctx.ui.input`): show `gap.md` + teacher facts; capture Sina's ground-truth corrections → `reconciled.md`.
6. **design_examples** — task/tool model: grounded, reconciled, first-person `train_examples.jsonl`; **JSONL validated in the same callback**, including a deterministic conciseness/trace-imitation check (word-count + step-marker caps); appended to `accumulated_identity.jsonl`.
7. **train_checkpoint** — TS: **requires both Stage 0/Stage 1 audit manifests to exist for real runs** (`research/stage0-probe-battery.manifest.json`, `research/stage1-source-audit.manifest.json` — neither exists yet, so real training is currently blocked), then CPU loss-mask validate, then Modal full-FT from `base` → `sft_pilot_iter<N>`.
8. **evaluate** — TS Modal before/after → `before.json`/`after.json`, then **judge** (reasoning model, now given teacher/gap/reconciled ground truth, not just before/after text): gap-closure + capability canary (rm-docker MOVE + photosynthesis) → a schema-validated `## Judge verdict` section in `record.md`.
9. **decide_next** — short reasoning stage + TS: appends a schema-validated `## Decide-next verdict` section; **never promotes** — current-best checkpoint is always unchanged, candidate checkpoint is recorded separately; append to `pilot/loop_log.md`.

**Correction (CRITICAL-1, closes `research/j-space-objective-review.md`):**
previously a passing guardrail run silently replaced `currentBest` — the exact
fail-open behavior the review found let guardrail-only evidence become the de
facto promotion criterion. Now `decide_next` computes a fail-closed
`guardrail_status` (`guardrails_passed`/`guardrails_failed`) from the judge's
and decide_next's own record.md sections agreeing, and **`currentBest` is
never reassigned** by this workflow until a validated `jspace_readout.json`
exists (specs/j-space-reasoning-objective.md §10.1).

`diagnose_gap` and `judge` separately note observable **surface behavior
observations** (renamed from "reasoning-quality evidence" per MEDIUM-11 —
format/behavior properties are not evidence of internal reasoning until
calibrated against J-Space measurements) — concise structured rationale vs.
verbose trace imitation — never a J-Space measurement (see "Known gap"
below). `design_examples` targets stay concise — enforced by a deterministic
word-count/step-marker check, not just a prompt instruction.

## Run it

### DRY_RUN (offline, $0, minutes) — validates the whole orchestration

Stubs Modal + the browser + the LLM stages (stub prompt adapter) and auto-answers
both gates (stub UI adapter). Exercises the full 9-stage graph + both gates.

```bash
cd workflow
bun run src/codex-worker.ts --dry-run \
  --focus=identity --iteration=3 \
  --questions=pilot/iter3/questions.json --prev_checkpoint=sft_pilot_iter2
# variants:
bun run src/codex-worker.ts --dry-run --focus=general  --iteration=7 --questions=pilot/iter7/questions.json
DRY_CONTAMINATE=1 bun run src/codex-worker.ts --dry-run --focus=identity --iteration=8 --questions=pilot/iter8/questions.json  # exercises the Gate #1 re-open
```

`DRY_RUN=1` env works too. If the `--questions` file is missing, DRY writes a
4-question stub so the smoke test is self-contained. DRY writes accumulated set +
loop log **inside** `pilot/iter<N>/` so real pilot state is never touched.

### Real run

```bash
cd workflow
bun run src/codex-worker.ts \
  --focus=identity --iteration=3 \
  --questions=pilot/iter3/questions.json --prev_checkpoint=sft_pilot_iter2
```

The installed `atomic` CLI is **agent-first** (no `atomic workflow` subcommand).
`codex-worker.ts` (real mode) launches the `atomic` agent from this package and
seeds the agent's slash command:

```
/workflow sina-gpt-loop focus=identity iteration=3 questions=pilot/iter3/questions.json base=SmolLM3-3B-Base prev_checkpoint=sft_pilot_iter2
```

Equivalently, run `cd workflow && atomic`, then type that `/workflow …` line
(`/workflow list` / `/workflow inputs sina-gpt-loop` also work). The agent supplies
the real model routing + the interactive TUI for the two gates.

## Verified (this pass, 2026-07-17)

- `bun run typecheck` → clean, after applying the P0/P1/P2 corrections in
  `research/j-space-objective-review.md`.
- DRY_RUN end-to-end (offline, $0, no real model/browser/Modal calls) →
  `status: completed` for identity (both gates; `guardrail_status:
  guardrails_passed`, `checkpoint` unchanged at `prev_checkpoint`), general
  (local-teacher branch), and the Gate #1 contamination re-open — all three
  now also exercise the new `record.md` schema validation and fail-closed
  guardrail parsing, not just file-existence checks.
- Discovery: the CLI's jiti virtual-module loader (`discoverWorkflows`) lists `sina-gpt-loop` with no errors → the agent's `/workflow` command sees it.
- **Not exercised in this pass (real-mode only, out of scope):** the
  MEDIUM-10 model-assertion path, the HIGH-3 audit-manifest block on a real
  `train_checkpoint`, and real strict-model routing — no real model/browser/
  Modal calls were made; see "Unresolved decisions" in the final report.

## Known caveats (need Sina's input)

- The workflow orchestrates the **shape**, shelling out to the (now **generic**) pilot
  scripts. `modal_sft_loop.py` takes `--iteration` / `--accumulated` / `--output-dir` /
  `--prev-checkpoint` / `--questions` (full-FTs from the FROZEN base on the accumulated
  set ×10 + the fixed rehearsal slices history×1/grill×3/decomp×4; keeps the CPU
  loss-mask gate; unchanged hyperparameters); `pilot/student_infer.py` takes
  `--checkpoint` / `--questions` / `--out`. Real-mode commands interpolate `iter<N>`.
- **Checkpoint-path assumptions (two different contexts):**
  - **Student (local):** `prev_checkpoint` is a Volume subdir name; `resolveLocalCheckpoint`
    maps `sft_pilot_iter<N>` → the locally-pulled `SmolLM3-3B-SFT-pilot-iter<N>` dir (student
    inference runs on this Mac, mps/cpu). Pull the checkpoint first, or pass an existing local dir.
  - **Eval (Volume):** `--prev-checkpoint` / `--output-dir` are resolved **inside** Modal against
    `/vol`. New loop checkpoints are written **flat** (`/vol/<output-dir>/config.json`); the legacy
    pilot iter1/iter2 dirs are nested (`/vol/<dir>/<inner>/`). `_resolve_ckpt` handles both.
- The spec's "Modal generate" for the student has no matching entrypoint; real mode
  uses the local `pilot/student_infer.py` instead.
- Real model-backed runs require both exact allowlisted model IDs to be available
  and authenticated. A missing or unavailable model fails its assigned stage.
- Real `train_checkpoint` additionally requires
  `research/stage0-probe-battery.manifest.json` and
  `research/stage1-source-audit.manifest.json` to exist; neither does yet, so
  real training is currently blocked (HIGH-3 correction).
- The MEDIUM-10 model-resolution assertion in `runStrictStage` was not
  verified against a live catalog/session in this pass (no real model calls
  were made); its exact `provider`/`id` string matching may need adjustment
  on first real run.
