# Spec: `sina-gpt-loop` — Atomic defineWorkflow TS workflow

> **Superseded by `specs/sina-loop-v2-jspace-workflow.md` (2026-07-21).** This
> document specifies the **legacy identity/knowledge guardrail pilot** — one
> of two things this repository calls "the loop." It remains accurate
> documentation of that pilot and its executable workflow (`workflow/`), and
> is **not deleted or rewritten** by this notice. The current, authoritative
> pipeline for improving J-Space reasoning is
> [`specs/sina-loop-v2-jspace-workflow.md`](sina-loop-v2-jspace-workflow.md)
> (stages 1–10, agentic J-lens analysis, mechanical Stage 0 finalization in
> place of the Sina-rewrite gate this document's "Research-first dataset
> phase" section below still references as blocking). Read this document for
> how the identity/knowledge guardrail pilot works today; read the v2 spec
> for where the project is going.

Encode the (already manually-validated) sina-gpt identity/knowledge training loop as an
Atomic `defineWorkflow().for("Codex").run().compile()` TypeScript workflow. **One iteration
per invocation**, pausing at the **two human gates** the pilot proved are load-bearing.

## Governing objective

The single top-level objective for this workflow is **higher-order internal/
J-Space reasoning quality**, not coding, generic task completion, polished
authoritatively in [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md)
(from Sina, 2026-07-17 — date corrected from an earlier "2026-07-18"; see
`.atomic-context/jspace-objective-source.md`); this document's stage
descriptions must be read subject to that spec. In priority order: (1)
internal/J-Space reasoning quality — primary; (2) observable evidence of it
(concise structured rationale, artifact analysis, and — once built — J-lens
readouts) — secondary, diagnostic; (3) answer/task correctness (gap-closure,
capability canary) — **guardrail / secondary diagnostic only**, must not
regress but is never sufficient alone for success, and **never moves the
current-best checkpoint** (see Stage 9 correction below — no `read_jspace`
artifact exists to validate a promotion against). Exhaustive visible
chain-of-thought is rejected as a training target; no stage may ask a model
to reveal its private/hidden reasoning — only observable answer text,
structured rationale, and artifacts are inspected. **This executable is the
legacy identity/knowledge GUARDRAIL PILOT**, not the J-Space curriculum
research pipeline in `research/j-space-curriculum-landscape.md`
(`research/j-space-objective-review.md` HIGH-2/HIGH-3 correction).

## Starter pattern
"Loop-until-done" specialized to **one iteration per run** with human gates (not an unattended
loop). Mostly a linear pipeline with a tiered branch on `focus` and a canary-gated rollback.

## Prereqs (verified)
Bun 1.3.13, tmux 3.6a, `@bastani/atomic` global, `codex` + `claude` CLIs authed. Python venv
at `/Users/cena/self/.venv/bin/python3`. Existing pilot machinery under
`/Users/cena/self/sina-SmolLM3-3B/pilot/` and `modal_sft_pilot2.py` (train/eval on Modal).

## Strict model policy

Only these two model routes are authorized for Atomic model-backed stages:

| Stage class | Exact configured model | Assigned stages |
| --- | --- | --- |
| Reasoning / judgment | `openai-codex/gpt-5.6-sol:max` | `diagnose_gap`, `judge`, `decide_next` |
| Task execution / file-and-tool-heavy | `anthropic/claude-sonnet-5:high` | `local-teacher`, `design_examples` |

The configs contain no alternate model routes: an unavailable configured model must fail its
stage visibly. **Correction (MEDIUM-10):** real-mode stages assert the resolved session's
model against this exact table both before and after sending the prompt and throw on any
mismatch/unresolved model — never falling back to a host-selected model even if catalog
lookup fails during session creation (`runStrictStage` in
`workflow/src/workflows/sina-gpt-loop/codex.ts`). Both configs preserve
`excludedTools: ["ask_user_question"]` so the two explicit workflow gates remain
authoritative. **Correction (HIGH-4):** this routing *supersedes* (not "remains unchanged
from") the locked routing in `specs/2026-07-13-sina-gpt-training-loop.md` §10 (Opus 4.8
author/judge, browser teacher for every focus) — see that file's amendment note. The ChatGPT
browser teacher is preserved only for the identity-focus branch; SmolLM3 student inference and
Modal training/evaluation model behavior are outside this stage policy and remain unchanged.

## Inputs (`ctx.inputs`)
- `focus` — enum `identity | general` (required). Chooses the teacher tier.
- `iteration` — string, e.g. `3` (required). Iteration index; state dir = `pilot/iterN/`.
- `questions` — text, path to a questions JSON for this iteration (required).
- `base` — text, default `SmolLM3-3B-Base` (frozen start for full-FT).
- `prev_checkpoint` — text, the current-best checkpoint (the "student" for before/eval).

## State / data flow (files, not prompt payloads)
All under `pilot/iter<N>/`: `questions.json`, `teacher.json`, `student.json`, `gap.md`,
`reconciled.md`, `train_examples.jsonl`, `accumulated_identity.jsonl` (carried forward),
`before.json`, `after.json`, `record.md`. Stages pass **paths**; downstream prompts say
"Read the file at <path>…". A running `pilot/loop_log.md` gives each iteration prior context.

## Stages (map to TS / ctx.stage / human-gate)

Every model-backed stage below evaluates the governing objective above:
guardrail signals (gap-closure, capability canary) are scored as guardrails,
never as proof that J-Space/internal reasoning improved, and no stage prompt
may request a model's private/hidden reasoning narration.
1. **pose** — plain TS in `.run()`: make `pilot/iter<N>/`, copy `questions` in. (no LLM)
2. **teacher (tiered branch on `focus`)**
   - `identity` → **HUMAN GATE #1**: user-input pause. Print the exact command
     (`ask_teacher.py <questions> iter<N>/teacher.json`), tell Sina to run the browser
     capture + clear Cloudflare, wait for "done", then TS reads `teacher.json` and asserts
     non-empty + not `"I'm ChatGPT"`-contaminated (re-prompt the gate if contaminated).
   - `general` → **local-teacher model stage** (task/tool): read the raw history export +
     the questions, answer each grounded in Sina's real data; write `teacher.json`. Use only
     `anthropic/claude-sonnet-5:high`.
3. **student_infer** — plain TS: Modal generate on `prev_checkpoint` over the questions →
   `student.json`. (no in-workflow LLM; shells to `modal_sft_pilot2.py` generate)
4. **diagnose_gap** — reasoning model stage using only `openai-codex/gpt-5.6-sol:max`:
   read teacher.json + student.json, write `gap.md` naming what the student
   missed/confabulated vs teacher.
   `diagnose_gap` also separately notes any OBSERVABLE **surface behavior
   observations** in the answer text (concise structured rationale vs. verbose
   trace imitation, coherence, confabulation) as evidence only — not a
   J-Space measurement (renamed from "reasoning-quality evidence" per
   `research/j-space-objective-review.md` MEDIUM-11 — format/behavior
   properties are not evidence of internal reasoning until calibrated
   against J-Space measurements; see "Known gap" below).
5. **HUMAN GATE #2 — reconciliation**: user-input pause. Show `gap.md` + teacher facts; Sina
   confirms/corrects ground truth (the QA that caught the "I'm ChatGPT" + grad-studies errors).
   Write his corrections to `reconciled.md`.
6. **design_examples** — task/tool model stage using only `anthropic/claude-sonnet-5:high`:
   read teacher.json + gap.md + reconciled.md + the accumulated set; write
   `train_examples.jsonl` (grounded, reconciled, first-person), append to
   `accumulated_identity.jsonl`. Validate JSONL in the same callback,
   including a **deterministic conciseness/trace-imitation check** (word-count
   cap + sequential step-marker cap — `research/j-space-objective-review.md`
   HIGH-6 correction: the "concise, not exhaustive" rule was previously
   prompt-only and unenforced).
   Targets stay concise (a short structured rationale unit at most, never an
   exhaustive step-by-step trace) so the format itself does not reward trace
   imitation. **This stage authors NEW rows every iteration; it is never
   covered by the "existing hand-authored pilot data" exemption** — see
   "Research-first dataset phase" below (HIGH-3 correction).
7. **train_checkpoint** — plain TS: **first checks that both Stage 0/Stage 1 audit
   manifests exist for real (non-`DRY_RUN`) runs and fails the stage visibly if either is
   missing** (`research/stage0-probe-battery.manifest.json`,
   `research/stage1-source-audit.manifest.json` — neither exists yet, so real training is
   currently blocked by construction; HIGH-3 correction), then Modal full-FT from `base` on
   accumulated ×10 + rehearsal (history×1, grill×3, decomp×4) → `sft_iter<N>`. CPU-validate
   loss-mask gate first.
8. **evaluate** — plain TS (Modal before/after generate) → before.json/after.json, THEN a
   reasoning **judge** stage using only `openai-codex/gpt-5.6-sol:max`: score gap-closure
   **against the teacher/reconciled ground truth passed as an input, not the judge's own
   possibly-stale knowledge** (HIGH-5 correction) + the capability canary (Docker move +
   photosynthesis) as guardrails; separately note observable **surface behavior
   observations** from the visible answer text only (never claiming a J-Space conclusion this
   workflow cannot measure — see "Known gap" below); append a schema-validated
   `## Judge verdict (guardrail-only; NOT a J-Space certification)` section with an exact
   `Guardrail verdict: PASS`/`FAIL` line to `record.md` — TS rejects the stage if this exact
   schema and disclaimer are absent (HIGH-6 correction: previously only "record.md exists"
   was checked).
9. **decide_next** — plain TS + short reasoning stage using only
   `openai-codex/gpt-5.6-sol:max`: **never promotes.** It appends a schema-validated
   `## Decide-next verdict` section (`Guardrail status: GUARDRAILS_PASSED`/`FAILED`,
   `Promotion: BLOCKED_PENDING_JSPACE_ARTIFACT`) to `record.md`; TS then computes a
   fail-closed `guardrail_status` from BOTH the judge's and decide_next's sections agreeing
   (any missing/malformed/disagreeing field defaults to `guardrails_failed`) and **the
   current-best checkpoint is always left unchanged** — the candidate checkpoint is recorded
   separately and never substituted in (CRITICAL-1 correction: this closes the exact
   fail-open path where a passing guardrail run silently became project-success evidence).
   Append the iteration summary to `pilot/loop_log.md` so the next run has context.

## Known gap: no `read_jspace` stage

The original technical spec (`specs/2026-07-13-sina-gpt-training-loop.md` §5)
named a `read_jspace(student, Gap[]) → JReadout` door between `diagnose_gap`
and `design_examples`. **This executable workflow does not implement it.**
Every stage above operates on teacher/student/gap/before/after answer text
only, so **the current workflow cannot prove that J-Space or internal
reasoning improved** — only that visible answer behavior changed. A planned
artifact/interface (`jspace_readout.json`, schema sketched, not built) is
specified in `specs/j-space-reasoning-objective.md` §10. No J-Space
generation, lens fitting, or Modal run for it is implemented or authorized
here.

### Legacy-pilot data exemption (HIGH-3 correction)

The workflow's "existing hand-authored identity/knowledge pilot data" exemption from the
research-first phase applies **only** to `pilot/accumulated_identity.jsonl` rows written before
2026-07-17 and the fixed rehearsal slices baked into `modal_sft_loop.py` (`history`, `grill`,
`decomp`). It does **not** cover rows `design_examples` writes on any run after that date — those
are new, model-authored, unaudited rows. Real `train_checkpoint` invocations therefore require
`research/stage0-probe-battery.manifest.json` and `research/stage1-source-audit.manifest.json`
to exist (Stage 7 above); this is currently unmet, so real training is blocked.

## Research-first dataset phase

No corpus is selected or downloaded by this workflow beyond its existing
hand-authored identity/knowledge pilot data. Dataset expansion is governed by
the research-first pilot in [`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md)
(admission/rejection rubric, Stage 0 probe battery + lens validation, Stage 1
per-source audit) — none of which has run yet. `design_examples` and
`train_checkpoint` must not consume any dataset beyond what Stage 0/Stage 1
of that research-first pilot has audited. See "Legacy-pilot data exemption" above.

## Success criteria
- `bun run typecheck` clean; workflow loads (`/workflow list` / picker shows it).
- A **dry-run mode** (`DRY_RUN=1`) that stubs the Modal + browser calls so the full stage graph
  + both human gates execute end-to-end in ~minutes, $0, proving the orchestration before a
  real iteration.
- Real invocation shape: `bun run src/codex-worker.ts --focus=identity --iteration=3
  --questions=pilot/iter3/questions.json --prev_checkpoint=sft_pilot_iter2`.

## Guardrails
- Gates use the SDK user-input API; never auto-proceed past a gate.
- Deterministic Modal/browser work is plain TS in `.run()` (Rule 9) — only diagnose/design/
  local-teacher/judge/decide are model-backed stages.
- Never trains on unreconciled teacher data; contaminated teacher.json re-opens Gate #1.
- Stage model routing follows the strict two-model allowlist above; no alternate route is
  configured, and no Copilot, Fable, or fallback route is authorized anywhere in this workflow.
