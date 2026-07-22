> **Amendment (2026-07-17) — governing objective changed, history preserved below.**
> This spec's §2/§3 framing ("the value is not 'copy ChatGPT' … the J-space stays
> central as a *diagnostic*, not as the fuzzy driver of the training target") is
> **superseded in priority order** by
> [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md), captured
> from Sina on 2026-07-17 (date corrected from an earlier "2026-07-18" that was
> impossible relative to the repository review clock — see
> `.atomic-context/jspace-objective-source.md`). Under the new governing objective,
> higher-order internal/J-Space reasoning quality is the **primary, top-level
> objective** for the whole project; identity/knowledge gap-closure and the
> capability canary described below are **guardrails / secondary diagnostics**, not
> the primary target. This reprioritizes rather than deletes this document: the
> `read_jspace` door named in §5/§75-92 below was never implemented in the
> executable workflow (`specs/sina-loop-workflow.md`, `workflow/`), and its absence
> — plus a planned, not-yet-built artifact/interface to close that gap — is now
> documented explicitly in `specs/j-space-reasoning-objective.md` §10.
>
> **Routing amendment (explicit, closes `research/j-space-objective-review.md`
> HIGH-4):** §10 below ("Locked decisions") named example author = Opus 4.8,
> `diagnose_gap` judge = Opus 4.8, and teacher = ChatGPT-in-browser for every
> focus. Those model routes are **superseded**, not merely re-described, by the
> strict two-entry allowlist in `specs/j-space-reasoning-objective.md` §12 /
> `specs/sina-loop-workflow.md` ("Strict model policy"): `diagnose_gap` / `judge`
> / `decide_next` now route to `openai-codex/gpt-5.6-sol:max`; `design_examples`
> and the new general-focus `local-teacher` branch route to
> `anthropic/claude-sonnet-5:high`. The ChatGPT-in-browser teacher is preserved
> **only** for the identity-focus branch (Gate #1); it is not used for
> `general`-focus teaching or for authoring/judging. This routing change is
> recorded here, in the same pass as the objective capture, precisely so the new
> spec never has to (and no longer does) call the routing table "unchanged"
> relative to this document's locked decisions.
>
> Everything else in this document
> (curriculum ordering, canary mechanics, cost/scope) remains
> historical context for how the identity/knowledge pilot was built and still
> describes the current executable workflow's guardrail behavior. Read this
> document for that history; read `specs/j-space-reasoning-objective.md` for the
> current governing objective.

# Sina-GPT Iterative Distillation Loop — Technical Spec

| Metadata | Details |
|---|---|
| Author | Sina Naeemi |
| Status | Draft (WIP) |
| Created / Updated | 2026-07-13 |
| Pattern | Loop-until-done + Adversarial-verification (teacher vs student) + soul-canary gate |

## 1. Executive Summary

An Atomic workflow that improves **sina-gpt** (SmolLM3-3B-SFT, the soul-base) by
iterating a distillation loop: pose a batch of questions on a single **curriculum
focus**, ask both **ChatGPT-in-browser** (personalized teacher, source of truth) and
**sina-gpt** (student), **diagnose the gap** (what the student missed — the primary
training signal), read the **J-space** as a diagnostic lens, synthesize **grounded
correction examples in Sina's voice** (never blind teacher-cloning), **full-fine-tune
on Modal** from the frozen soul-base on the *accumulated* dataset, and **gate on a
soul-canary** so the model never drifts into generic-ChatGPT or forgets. Two doors
carry irreversible/expensive effect: `ask_teacher` ⚠ (fragile external browser,
resumable) and `train_checkpoint` ⚠ (costs money, mutates the model).

## 2. Context & Motivation

- Teacher access is solved *pragmatically*: drive the user's logged-in ChatGPT
  temporary chat (5.5-instant, already personalized) via `playwright-cli` — no memory
  reverse-engineering, no prompt-engineering.
- The value is not "copy ChatGPT" but **learn what sina-gpt is missing** relative to a
  high-quality answer, and teach exactly that, in Sina's voice.
- The **J-space** stays central as a *diagnostic* (measures learning, explains misses),
  not as the fuzzy driver of the training target.
- Curriculum, one focus at a time: **identity (who Sina is / and is NOT — Nima/Parsa ≠
  Sina)** → **general knowledge** → **know-what-you-don't-know** (hardest, last).

## 3. Goals / Non-Goals

**Goals**
- Measurably close the student↔teacher gap on the current focus, iteration over iteration.
- Preserve voice + reasoning-move (soul-canary never regresses).
- Full pipeline resumable + documented (each iteration carries context forward).

**Non-Goals**
- NOT reverse-engineering ChatGPT's memory system.
- NOT making the J-space the training-target driver (diagnostic only, this version).
- NOT LoRA (user chose full-FT on Modal per iteration).
- NOT tackling "I don't know" calibration until identity + general knowledge are solid.

## 4. High-Level Design

```mermaid
flowchart TB
  A["pose_questionnaire(focus, ledger)"] --> B["ask_teacher (browser) ⚠"]
  A --> C["ask_student (local sina-gpt)"]
  B --> D["diagnose_gap(student, teacher)"]
  C --> D
  D --> J["read_jspace (diagnostic lens)"]
  D --> E["design_examples (grounded, Sina-voice)"]
  J --> E
  E --> F["train_checkpoint (Modal full-FT, frozen soul-base + accumulated set) ⚠"]
  F --> G["evaluate (held-out teacher gap + soul-canary + identity test)"]
  G --> H["record_iteration (ledger)"]
  H --> K{"decide_next"}
  K -->|improved + soul held| A
  K -->|canary regressed| R["rollback + stop/lower-LR"]
  K -->|focus mastered| ADV["advance curriculum"] --> A
  K -->|max_iterations| STOP["stop + final report"]
```

**Pattern:** Loop-until-done, with an adversarial teacher/student verification each
iteration and a hard canary gate.

## 5. The Stage Set (the "doors")

Reading the names alone should reconstruct the loop:
`pose_questionnaire` · `ask_teacher` ⚠ · `ask_student` · `diagnose_gap` · `read_jspace`
· `design_examples` · `train_checkpoint` ⚠ · `evaluate` · `record_iteration` ·
`decide_next`.

Per-stage contract (one sentence, no "and"):

| Stage | Guarantee | Notes / failure |
|---|---|---|
| `pose_questionnaire(focus, ledger) → Question[]` | Produces a batch of questions targeting the current focus and known-weak areas. | Model-driven; identity focus first. |
| `ask_teacher(Question[]) → TeacherAnswer[]` ⚠ | Captures ChatGPT's personalized answer per question, persisting each on arrival. | External browser; on failure PAUSE + resume, never lose captured answers. |
| `ask_student(Question[]) → StudentAnswer[]` | Generates sina-gpt's current answer per question (local MPS, ChatML). | Deterministic (greedy) for comparability. |
| `diagnose_gap(student, teacher) → Gap[]` | Names, per question, what the student missed or got wrong vs the teacher. | Strong analyst model = the judge; this is the **primary training signal**. |
| `read_jspace(student, Gap[]) → JReadout` | Reports whether each missed concept is absent/weak in the student's J-space now. | Diagnostic only; recorded for before/after. |
| `design_examples(Gap[]) → TrainingExample[]` | Synthesizes grounded correction examples that teach the gap in Sina's voice. | Never verbatim teacher-clone; append to accumulated dataset. |
| `train_checkpoint(soul_base, soul_slices + accumulated) → Checkpoint` ⚠ | Full-fine-tunes from the frozen soul-base on the growing dataset, producing a new checkpoint. | Modal A100; costs $/min; forgetting-safe by accumulation + rehearsal. |
| `evaluate(Checkpoint) → Scorecard` | Scores held-out teacher-gap closure, the soul-canary, and the identity test. | The gate's evidence. |
| `record_iteration(Scorecard, …) → ledger` | Appends what-trained + scores + J-space before/after to the running ledger. | Carries context to the next iteration. |
| `decide_next(Scorecard, ledger) → {continue \| rollback \| advance \| stop}` | Chooses the next action from the scorecard under fixed thresholds. | Canary regression ⇒ rollback; focus mastered ⇒ advance curriculum. |

## 6. Curriculum & Iteration Control

- **Focus order:** `identity` → `general_knowledge` → `unknown_awareness`.
- **Advance** when the focus's held-out test ≥ threshold for K consecutive iterations.
- **max_iterations** parameter; **PILOT = 2–3** first (validate the whole pipeline end-
  to-end), then scale to 100–200.

## 7. Validation / The Canary (safety system)

Every iteration, `evaluate` runs three checks; `decide_next` gates on them:
1. **Target:** analyst-judged gap-closure on a held-out slice of the focus questions.
2. **Soul-canary (must NOT regress):** `data/eval/probes.json` (voice) +
   `data/eval/reasoning_move_probes.json` (reasoning move).
3. **Identity test:** "who is Sina / is Parsa/Nima Sina?" held-out set.
Regression on (2) ⇒ rollback to the prior checkpoint; the loop never ships drift.

## 8. Cost / Scope (honest)

- `train_checkpoint` on Modal A100 ≈ $0.5–1 + several minutes **per iteration**.
- 100–200 iterations ≈ **$50–200 and potentially days**; browser fragility is the main
  reliability risk over that horizon. Hence: **pilot 2–3, then decide** to scale.

## 9. Open Questions (to resolve before implementing)

1. **Rollback granularity** on canary regression.
2. **Judge model** for `diagnose_gap`.
3. **"Improvement" metric** definition.
4. **Curriculum-advance** criterion (threshold + K).

## 10. Confirmed Direction (2026-07-13)

Reframe accepted: **keep "it's yours" (facts, local, private, identity-grounded), drop
"it sounds like you" (voice), distill capability in Claude's voice.** Rationale: a 3B
distilled from Opus is a worse Opus unless it is *yours* — the surviving differentiator
is local ownership + factual/identity grounding ("answers on my behalf"), not voice.
"Think like me" is explicitly deferred to a later phase.

Locked decisions:
- **teacher** = ChatGPT-in-browser (source-of-truth answers); **example author** = Opus 4.8
  (Claude voice + reasoning framing); **judge (`diagnose_gap`)** = Opus 4.8.
- **Canary flips**: hard-gate on **capability + factual-identity** regression (roll back to
  prior checkpoint, repair last batch). **Voice = monitored metric, NOT a gate** — so
  protecting "you" never blocks capability.
- **improve metric** = analyst gap-closure on held-out + capability/identity canary.
- **advance** = held-out focus test ≥ threshold for K consecutive iterations.
- **curriculum** unchanged: identity (who Sina is / and is NOT) → general knowledge →
  know-what-you-don't-know (last).
- **train** = Modal full-FT from frozen soul-base on the accumulated dataset each iteration.
- **Build order**: validate `ask_teacher` (browser) first — the linchpin — then assemble
  the loop, then PILOT 2-3 iterations before any long (100-200) run.
