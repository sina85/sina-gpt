# Spec: J-Space Reasoning Objective — the governing objective for sina-gpt

> **Amendment (2026-07-21, from Sina) — §7.1's human-authorship requirement
> and §11's Sina-rewrite precondition are superseded; history preserved
> below.** Sina decided that no step in this pipeline requires him to
> author, rewrite, or approve battery items or training examples — see
> [`.atomic-context/sina-loop-v2-source.md`](../.atomic-context/sina-loop-v2-source.md)
> and the new authoritative pipeline spec,
> [`specs/sina-loop-v2-jspace-workflow.md`](sina-loop-v2-jspace-workflow.md).
> The 512-item machine-draft battery under `research/stage0/` becomes frozen
> after **mechanical finalization** (full deterministic re-validation,
> decontamination/novelty checks, a provenance-field update), not after Sina
> personally rewrites every item.
>
> **Provenance, recorded honestly.** The "human-authored" requirement below
> (§7.1 item 1) was not from a paper. `research/j-space-curriculum-landscape.md`
> §8.1 item 2 was authored by this project's own machine research stage
> (2026-07-17); the stricter "Sina personally rewrites every frozen item"
> form was added by `specs/model-delegation-architecture.md` §7's
> adversarial-review repair (2026-07-18) to resolve a spec contradiction — a
> machine consistency repair, not a Sina decision or a literature citation —
> and it crept back in after Sina had already pushed back on
> human-over-model authorship earlier the same day. On 2026-07-21 Sina
> explicitly overrode it. What the rule legitimately protected —
> contamination control, instrument/training-signal circularity, and
> pre-registration against post-hoc cherry-picking — is preserved by
> humanless mechanisms (mechanical decontamination, cross-family drafting
> separation, causal J-lens evidence design, freeze-and-hash-before-reading)
> detailed in `specs/sina-loop-v2-jspace-workflow.md` §2.
>
> **What is superseded vs. preserved.** §7.1 item 1's "human-authored and
> reviewed" clause and its parenthetical Sina-rewrite step, and §11's
> `research/stage0-probe-battery.manifest.json` precondition of "Sina's own
> rewrite pass," are superseded — see the inline corrections at those
> sections below. §7.2/§7.3 (metrics), §8 (falsification criteria), and the
> `read_jspace` artifact contract in §10 are **not** superseded; the v2 spec
> reframes them as inputs/criteria consumed by an agentic analysis stage,
> not a fixed scoring script, while keeping the same rigor bar.
>
> **L24–33 demoted.** §2's "Readable band" and §7.1 item 1's "pre-registered
> L24–L33 band" are demoted from a pre-registered claim to an **unvalidated
> first-look estimate from 4 prompts** (`jspace/README.md`), pending the 6
> bundled lens-quality eval sets (`jacobian-lens/data/evaluations/*.json`),
> which have never been run against `jspace/lens.pt`. See the inline
> correction at §2 below.


| Metadata | Details |
|---|---|
| Status | **Authoritative objective spec.** Governs `specs/sina-loop-workflow.md`, `workflow/README.md`, and everything under `workflow/`. |
| Captured from | Sina, 2026-07-17 — source of record: [`.atomic-context/jspace-objective-source.md`](../.atomic-context/jspace-objective-source.md) (see that file's provenance-correction note: this is a researcher synthesis, not a verbatim transcript) |
| Research basis | [`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md) (July 2026, research-only; no corpus selected, no training authorized) |
| Related interpretability artifact | [`jspace/README.md`](../jspace/README.md) (first-look Jacobian-lens readouts on SmolLM3-3B-SFT) |
| Relationship to prior spec | Amends and re-prioritizes `specs/2026-07-13-sina-gpt-training-loop.md` — see the amendment note added to that file. History there is preserved, not deleted. |

This document is the **single top-level objective** for the project. Where any
other spec, README, prompt, or stage description conflicts with it, this
document governs.

---

## 1. Restatement of Sina's intent (faithful, coherent)

The project exists to develop and study a model that forms and uses a
**higher-order internal reasoning space** — called **J-Space** in this
repository because it is inspected through the Jacobian lens — rather than a
model optimized for task completion, coding usefulness, polished answers, or
reproduction of visible step-by-step chain-of-thought (CoT).

Sina's motivating example: if every training answer spells out every
operation ("3 × 2 is 6, then …"), the model can learn to imitate the verbal
procedure. That may raise final-answer accuracy without establishing that the
model formed a richer internal reasoning trajectory. Exhaustive visible
reasoning traces must not become the dominant training signal.

The desired model should have room to transform and organize a problem
internally before emitting a concise answer or a short structured rationale.
Output quality and correctness remain useful evidence and guardrails, but they
are **secondary** to the quality of the internal reasoning trajectory. The
model is not intended as a coding agent or general task-completion assistant;
it is an experimental probe of raw intelligence with stronger higher-order
reasoning.

J-Space analysis is therefore central to the *method*, not just the
*evaluation*: inspect what concepts, alternatives, uncertainty, causal
structure, and intermediate abstractions become active before and during an
answer; diagnose what is absent, weak, premature, or incoherent; then design
data intended to improve those internal structures. If no meaningful internal
structure is developing, there is nothing substantive for the loop to
improve — an empty or flat J-Space is a failure of the project hypothesis, not
a detail to work around.

This restatement must not be read as a stronger claim than the source
supports. Section 6 (training hypotheses) and Section 7 (falsification) below
carry the technical cautions from the research report forward explicitly.

---

## 2. Definitions

- **J-Space.** The higher-order internal reasoning structure a model forms
  while processing a prompt — the concepts, alternatives, causal relations,
  and intermediate abstractions active in its hidden computation. It is a
  property of the model's computation, not of any single readout tool.
- **Jacobian lens / J-lens readout.** This repository's specific
  instrument for *inspecting* J-Space: `lens_l(h) = unembed(J_l @ h)`,
  `J_l = E[∂h_final/∂h_l]`, decoded through the model's own unembedding into a
  ranked vocabulary list at layer `l`, position `p`. See
  [`jspace/README.md`](../jspace/README.md) for the fitted lens and first-look
  findings (readable band ≈ L24–L33 on the current 3B checkpoint).
- **Readable band.** The pre-registered set of layers (`B = {24,…,33}` in the
  current fit) where the J-lens readout is informative rather than noisy. Do
  not move this band after seeing results. **Correction (2026-07-21, Sina):**
  demoted from a pre-registered claim to an **unvalidated first-look
  estimate from 4 prompts** (`jspace/README.md`'s Docker/creatine/identity/
  confabulation slices), pending the 6 bundled lens-quality eval sets
  (`jacobian-lens/data/evaluations/*.json`) that have never been run against
  `jspace/lens.pt`. Do not hardcode this band in any v2 stage — see
  `specs/sina-loop-v2-jspace-workflow.md` §6.4.
- **Internal / hidden reasoning trajectory.** The model's actual hidden
  computation across layers and positions — the thing J-Space measurement
  tries to characterize. It is never directly requested from the model as
  text; it is inspected via activations, not asked for via a prompt.
- **Private / hidden chain-of-thought.** Any text a model is asked to
  produce that purports to describe its own internal process
  ("explain your hidden reasoning," "what were you really thinking"). **This
  project never asks a model to reveal this.** Such text is not a reliable
  window into computation (Turpin et al. 2023; Lanham et al. 2023) and asking
  for it invites confabulated narration, not evidence.
- **Visible structured rationale.** A short, concise, human- or
  teacher-grounded justification unit attached to an answer (a warrant, an
  equation, a cited evidence span, a stated alternative) — the kind of
  intermediate already present in datasets like ARCT, ASDiv, or FOLIO. This is
  **permitted and useful** as a training-target format and as one source of
  *observable evidence*, but it is not itself J-Space, and making it
  exhaustive (a full step-by-step trace) turns it into the trace-imitation
  failure mode this project rejects.
- **Observable evidence / artifact analysis.** Inspecting what a model
  actually produced (answer text, a structured rationale unit, an activation
  readout) for signals correlated with internal reasoning quality — without
  asking the model to narrate its own hidden process. This is the only
  legitimate source of evidence in this project; see Section 8.
- **Exhaustive visible chain-of-thought (trace imitation).** Long,
  step-by-step, token-by-token verbal procedure trained as the dominant SFT
  target. Explicitly rejected as *the* training target (see Section 4 and
  research report §5).

---

## 3. Priority order (the governing objective, ranked)

1. **Higher-order internal/J-Space reasoning quality — PRIMARY.** The
   top-level objective for the whole project. Every stage, dataset choice, and
   evaluation ultimately exists to diagnose and improve this.
2. **Observable evidence of that reasoning (concise structured rationale,
   artifact-level signals, and — once implemented — J-lens readouts) —
   SECONDARY, in service of (1).** This is how (1) is diagnosed and measured;
   it is not a target to maximize for its own sake. Maximizing rationale
   length or polish independent of (1) is itself an anti-goal (trace
   imitation / polish-optimization).
3. **Answer / task correctness — GUARDRAIL / secondary diagnostic.** Accuracy,
   gap-closure, and capability-canary preservation must not regress, and
   regressions are informative. But improving (3) alone, with (1) and (2)
   flat, does **not** count as project success — see the falsification
   criteria in Section 7.
4. **Everything else is explicitly out of scope as an objective** — see
   Section 4 non-goals. Coding usefulness, generic task completion, polished
   completeness, and benchmark-leaderboard accuracy are never the top-level
   objective, even when they are a convenient byproduct.

---

## 4. Non-goals

- **Not a coding agent.** Code-generation usefulness is never an objective,
  and coding/task-agent corpora are on the explicit reject list (research
  report §7).
- **Not a generic task-completion assistant.** Broad instruction-following,
  helpfulness, and assistant-persona alignment are not objectives; datasets
  built for that purpose (UltraChat, OpenHermes, Magpie, ShareGPT, WildChat,
  LMSYS-Chat-1M, OASST, and similar) are rejected as the curriculum's core
  signal.
- **Not polished completeness for its own sake.** A confidently complete,
  well-formatted answer is not evidence of better internal reasoning and must
  not be treated as such.
- **Not benchmark accuracy maximization.** Standard-benchmark leaderboard
  gains (raw GSM8K-style solved-rate, broad instruction benchmarks) are not
  the objective; classic benchmarks are also likely contaminated by an
  11.2T-token pretraining history, so accuracy alone cannot demonstrate newly
  learned reasoning (research report §8.1.3).
- **Not exhaustive visible chain-of-thought as the training target.**
  Verbose, step-by-step trace corpora (OpenThoughts-family, large math-CoT
  corpora, raw GSM8K worked rationales used in bulk, etc.) are rejected as the
  dominant signal (research report §5, §7).
- **Never elicit private/hidden chain-of-thought from a model.** No stage,
  prompt, or evaluation may ask a model to narrate its own hidden reasoning
  process. Only observable evidence (Section 2, Section 8) is requested.
- **Not treating a single majority human judgment as moral/interpretive
  truth.** Reflective-judgment data (e.g. ETHICS, Moral Stories) is used as a
  small contrastive/guardrail slice, never as the dominant curriculum, and
  never framed as "the correct answer is what most annotators picked."
- **Not corpus selection or download right now.** This objective spec does
  not select, license-clear, or download any dataset. See Section 5 and
  Section 9 — the project is in a research-first phase.
- **Not implementing expensive J-Space generation/measurement right now.**
  The planned `read_jspace` artifact/interface (Section 10) is specified, not
  built. No Modal J-lens fitting/inference run is authorized by this
  document.
- **Not overclaiming what the J-lens shows.** Per `jspace/README.md` and the
  research report §1.2, the J-lens readout is a vocabulary-constrained,
  average-linearized, verbalizable *projection* of an activation. It is not a
  full feature decomposition, not proof of causal use, and not "the model's
  complete thought process."

---

## 5. Dataset admission/rejection rubric

This project is in a **research-first phase** (Section 9): the rubric below
governs future dataset *evaluation*, not a selection made now.

### 5.1 Admission — a candidate is stronger for this objective when it has

(from research report §6.1, screening criteria)

1. Human-authored situations, questions, judgments, or interpretations.
2. A task that requires relations, alternatives, causal updates, or
   integration — not single-fact lookup.
3. Concise labels, warrants, equations, evidence units, or disambiguations
   rather than long teacher prose.
4. Enough structure to define held-out intermediate concepts *before*
   inspecting model activations.
5. A clear upstream license and provenance trail.
6. Group/story/template splits that can prevent near-duplicate leakage.
7. No requirement that a single majority judgment be treated as moral truth.

Preferred domains (Sina's requested balanced humanistic curriculum, per
`.atomic-context/jspace-objective-source.md`): psychological interpretation,
argument and logic, literature, basic numeracy, reflective judgment, and
philosophical perspectives such as logicism/formalism used as vehicles for
reasoning — not vocabulary memorization. Human-authored sources are
preferred; carefully filtered synthetic data may fill gaps only, never
dominate. **Correction (2026-07-21, Sina) — qualified, not superseded, for
v2's designed-training-examples path specifically:** this "never dominate"
rule governs *dataset admission* in the research-first phase described here.
`specs/sina-loop-v2-jspace-workflow.md` §6 authorizes a structurally
different thing — per-iteration, agent-designed training examples derived
from J-Space diagnostic reports (stage 6, `design_examples_v2`), not an
admitted *dataset*. Those designed examples are the v2 pipeline's primary
per-iteration training-data path, which is a synthetic-data-dominant regime
for that pipeline's training loop specifically. The 2026-07-21 amendment at
the top of this document does not blanket-supersede this section, so this
inline note makes the scope explicit rather than leaving the two documents
silently contradicting each other: this rubric still governs any *dataset*
admission decision; v2's per-iteration designed-examples mechanism is a
separate, later-authorized mechanism this rubric does not apply to.

### 5.2 Rejection — reject as the curriculum's core training signal when a
source is

(from research report §7)

- **Mass verbose reasoning distillation** (OpenThoughts-family, OpenR1-Math,
  Mixture-of-Thoughts): predominantly model-generated long traces designed to
  teach step-by-step output.
- **Large math-CoT corpora** (NuminaMath-CoT, MetaMathQA, Orca-Math,
  MathInstruct, raw AQuA-RAT/MATH solutions): verbose solution supervision,
  high synthetic share, contest-math skew.
- **Raw worked-rationale answer fields used in bulk** (e.g. GSM8K `answer`
  field): valuable for a controlled baseline or a named latent-method
  experiment, never as bulk curriculum.
- **Generic assistant/chat alignment** (UltraChat, OpenHermes 2.5, Magpie,
  ShareGPT, WildChat, LMSYS-Chat-1M, OASST): optimizes helpfulness/persona —
  the objective this project explicitly deprioritizes.
- **Coding/task-agent corpora** (CodeAlpaca, Magicoder, CodeFeedback/
  OpenCodeInterpreter, Evol-CodeAlpaca): directly recreates the "coding
  usefulness" non-goal.
- **Broad benchmark/instruction mixtures** (FLAN, P3/T0,
  Super-NaturalInstructions, Tulu mixtures, SmolTalk-style general SFT):
  opaque task weights and benchmark leakage make causal attribution of
  J-Space change nearly impossible.
- **Answer-polish/preference corpora** (UltraFeedback, Nectar, HelpSteer,
  HH-RLHF): reward tone/helpfulness/presentation, not evidence of richer
  hidden reasoning.
- **Raw large-scale formal-proof generation** (ProofWriter `allProofs`,
  gated P-FOLIO chains at scale): would make formal trace imitation dominate;
  keep as a tiny controlled trace source or evaluation only.
- Any **challenge/test-only set** used for training (SVAMP, AmbiEnt, CRASS,
  MoralExceptQA, hidden ReClor/QuALITY/FOLIO tests, or any project-authored
  J-Space probe battery).

A candidate that plausibly requires and cultivates latent/internal reasoning,
and whose change is plausibly measurable in this repository's J-Space
readout, is preferred over one that only improves surface fluency or
task-completion polish.

---

## 6. Training hypotheses (project hypotheses, not established facts)

These are hypotheses to test, carried forward from the research report (§0
executive findings, §10 final ledger) and labeled per its evidentiary
convention:

- **[Project hypothesis]** Balanced human-authored relational tasks can
  increase the accessibility and causal use of intermediate abstractions in
  the model's late-middle J-Space.
- **[Project hypothesis]** Concise structured evidence may outperform both
  answer-only SFT and verbose CoT on J-Space endpoints, even when answer
  accuracy is similar between arms.
- **[Project hypothesis]** A direct hidden-computation treatment (e.g.
  Stepwise Internalization, CODI/CCoT — research report §4) may improve
  J-Space endpoints in cases where standard SFT does not.
- **[Project hypothesis]** Better J-Space organization may transfer across
  psychological, literary, numerical, formal, ambiguous, counterfactual, and
  reflective domains.
- **[Established, carried forward as a constraint, not a hypothesis]**
  Ordinary next-token SFT — whether the target is a long rationale or a short
  answer — constrains output likelihood only; it does not by itself identify
  or guarantee a desired hidden trajectory. A short target is a sound
  *anti-trace-dominance policy*, not proof of latent reasoning. It becomes
  evidence for latent reasoning only if held-out J-Space and causal
  measurements improve (research report §5.2).

None of these hypotheses licenses the claim that J-lens tokens are the
model's complete thoughts, or that a training recipe uniquely determines the
model's internal algorithm.

---

## 7. Measurement plan

Summarized from research report §8–§9; the research report is the source of
truth for full detail.

> **Correction (2026-07-21, Sina) — measurement plan re-pointed at v2.** The
> Stage 0–3 pilot sequence below (§7.1) is superseded as the *executable*
> path by [`specs/sina-loop-v2-jspace-workflow.md`](sina-loop-v2-jspace-workflow.md),
> which reframes §7.2–§7.3's metrics and §8's falsification criteria as
> inputs/criteria consumed by an agentic, per-item J-Space analysis stage —
> not a fixed scoring script — while keeping the same rigor bar. §7.1's
> Stage 0 battery-construction description is preserved as history below
> (with the inline correction at item 1), but its "Stage 0 → Stage 1 →
> Stage 2 → Stage 3" pilot sequencing is no longer the operative plan; see
> the v2 spec for the current one.

### 7.1 Research-first pilot stages (not yet executed)

1. **Stage 0 — establish whether the lens can support the claim.** Freeze a
   512-item probe battery (64 items × 8 domains, each with one relevant
   intervention and one irrelevant paraphrase), human-authored and reviewed;
   decontaminate by family (stories, templates, entities, equations, topics);
   validate the current J-lens against its existing multihop/order-op/
   association/typo quality sets; observe at three positions (final
   pre-answer, teacher-forced identical prefix, free generation). When this
   construction work is executed, model workers in the project's standing
   model-delegation architecture may be used only to produce **draft**
   candidate items — see
   [`specs/model-delegation-architecture.md`](model-delegation-architecture.md)
   §7 (Sol orchestrates; Terra/Sonnet 5/Opus 4.8 draft items by complexity;
   Sol performs adversarial evaluation over every draft; Sina personally
   authors or rewrites each item before freezing it into the battery — a
   model draft plus SO's approval is upstream input to that authorship, not
   a substitute for the "human-authored" requirement above). **Correction
   (2026-07-21, Sina) — supersedes the human-authorship clause in this list
   item:** no step in this pipeline requires Sina to author, rewrite, or
   approve battery items; the battery is frozen by **mechanical
   finalization** instead (full deterministic re-validation, decontamination/
   novelty checks, a provenance-field update) — see
   `specs/sina-loop-v2-jspace-workflow.md` §1 and §5, and the provenance
   finding recorded in the amendment note at the top of this document. The
   delegation-architecture routing described in this list item (Sol
   orchestrates; Terra/Sonnet 5/Opus 4.8 draft by complexity; Sol
   adversarially reviews every draft) is **not** superseded — only the
   final "Sina personally authors or rewrites" step is.
2. **Stage 1 — data audit, still before training.** Manually inspect ≥200
   records per candidate source; manifest provenance, license, target-token
   length, visible-trace fraction, duplicate clusters, strata, and legitimate
   multiple-answer cases. No LLM-generated rationale enters the first pilot.
3. **Stage 2 — matched standard-SFT ablation.** ≤3,200 examples, 400/domain,
   source-capped ≤20%, synthetic ≤5%; Arm 0 (unchanged), Arm A (answer-only),
   Arm B (concise structure, ≤32 median / ≤64 p95 target tokens); ≥3 seeds;
   accuracy/canary remain guardrails, not the primary endpoint.
4. **Stage 3 — only if standard SFT fails the internal endpoint.** Try one
   direct latent-computation method at a time (Stepwise Internalization
   first), each as its own experimental branch.

### 7.2 Primary J-Space metrics (research report §9.1)

Pre-answer intermediate reachability (`IR@10`), intermediate-before-answer
onset margin, relevant intervention selectivity, irrelevant-invariance error,
ambiguity maintenance and resolution, counterfactual branch update, and the
trace-emission gap (does improvement appear only during emitted trace
tokens, i.e. trace availability, not pre-answer organization).

### 7.3 Causal and reliability checks (research report §9.2)

J-direction swap vs. matched random-swap controls, natural (prompt) minimal
pairs before activation-level steering, fixed-lens/refit agreement, paraphrase
and option-order stability, and geometric non-collapse as a guardrail (not an
intelligence score).

---

## 8. Falsification criteria

### 8.1 Pre-registered decision rule (research report §9.3)

A treatment is credited only if, before training, thresholds are frozen and
then met:

- macro `IR@10` improves ≥5 points, paired 95% bootstrap CI excludes zero,
  ≥6/8 domains non-negative;
- relevant intervention selectivity improves while irrelevant-invariance
  error stays ≤⅓ as large;
- ambiguity and counterfactual paired metrics improve in the correct
  direction;
- at least one causal-swap family exceeds 2× the median matched-random-swap
  effect, CI excluding equality;
- effects replicate across 3 seeds and both fixed/refitted lenses;
- held-out answer accuracy does not regress >2 points, and the
  capability/identity canary does not regress.

**Do not promote a checkpoint when only answer accuracy, answer-token rank,
output polish, or target-domain training-template performance improves.**

### 8.2 Explicit falsifiers (research report §9.4)

| Project hypothesis | Observation that falsifies it for the tested treatment |
|---|---|
| Concise targets cultivate richer latent structure. | Arm A/B improves answer accuracy but not pre-answer intermediate reachability or intervention selectivity. |
| The model maintains alternatives rather than guessing early. | Both alternatives become more readable on ambiguous prompts, but the model cannot suppress the wrong one after disambiguation. |
| A decoded bridge is part of the computation. | It is readable but bridge→foil swaps behave like random swaps, or natural evidence changes do not move it. |
| The change generalizes beyond trace/template imitation. | Gains disappear under new stories, entities, option order, numerical values, or human paraphrases. |
| The Jacobian lens supports before/after conclusions. | Lens-quality benchmarks regress, fit-to-fit variance matches the reported effect, or fixed and refreshed lenses disagree. |
| A direct latent method solves the standard-SFT limitation. | CODI/ICoT/CCoT gains are no better than answer-only under matched controls, or causal tests reveal bypass/shortcut paths. |

If concise SFT improves only answer accuracy or answer-token confidence while
intermediate, alternative, and intervention-sensitive J-Space measures stay
flat, **the project hypothesis is falsified for that treatment** — this is
the standing bar every claimed improvement in this project must clear.

---

## 9. Visible structured rationale vs. internal/J-Space reasoning

This distinction is the crux of the objective and must not be collapsed:

| | Visible structured rationale | Internal / J-Space reasoning |
|---|---|---|
| What it is | A short, concise justification unit the model *emits as text* (a warrant, an equation, a cited relation). | The model's actual hidden computation — concepts, alternatives, causal structure, intermediate abstractions active across layers before/during the answer. |
| How it's produced | Trained as an output target, same as an answer token sequence. | Inspected, not requested — via activation-based tooling (the J-lens), never via a prompt asking the model to narrate itself. |
| Permitted role in this project | Yes, as **one source of observable evidence** and as a training-target format constraint (concise, not exhaustive). | The **primary object of study and improvement.** |
| Failure mode if over-weighted | Exhaustive/verbose rationale becomes the dominant SFT signal → trace imitation: the model learns to imitate a verbal procedure, which measurably improves answer accuracy without evidence of richer internal structure (research report §5.1, §5.2). | N/A — this is the thing the project wants more of; the failure mode here is *overclaiming* it exists or was caused by a treatment without passing Section 8. |
| What it is never used for | Never treated as a proxy that alone proves internal reasoning improved. | Never elicited as text from the model ("explain your hidden reasoning"); never claimed to be a complete transcript of computation. |
| Relationship | A structured rationale can *correlate* with better internal organization, and is one channel of observable evidence (Section 2), but correlation must be checked against J-Space measurements (Section 7) before being credited. | Governs; a structured rationale is evidence *for* it, never a substitute *for* it. |

**Operational rule for every stage in the executable workflow:** when a stage
needs evidence about reasoning quality, it must (a) inspect observable
artifacts — answer text, a structured rationale unit if present, and
(once built) a J-lens readout — and (b) never ask a model to describe its own
private/hidden reasoning process. See Section 10 for what is and is not
currently implemented.

---

## 10. Current workflow status and the missing `read_jspace` stage

**This is a known, explicitly documented gap, not an oversight to route
around silently.**

The originally scoped design (`specs/2026-07-13-sina-gpt-training-loop.md`
§5) included a `read_jspace(student, Gap[]) → JReadout` door between
`diagnose_gap` and `design_examples`. **The currently encoded executable
workflow (`specs/sina-loop-workflow.md`, `workflow/`) does not implement
this stage.** Its 9 stages are: `pose` → `teacher` (tiered) →
`student_infer` → `diagnose_gap` → Gate #2 (reconciliation) →
`design_examples` → `train_checkpoint` → `evaluate` + `judge` →
`decide_next`. None of these currently reads or writes a J-lens artifact.

**Consequence:** because every existing stage operates only on teacher/
student/gap/before/after answer text, **the current workflow cannot prove
that J-Space or internal reasoning improved** — it can only observe that
visible answer behavior changed (gap-closure, capability canary). Any stage
output that discusses "reasoning quality" today is restricted to
*observable, answer-text-level evidence* (Section 9) as a guardrail-adjacent
signal, explicitly **not** a J-Space measurement. Prompts must say so rather
than implying a capability that does not exist.

### 10.1 Planned artifact/interface (specified here, not implemented)

A future `read_jspace` stage would consume the current student checkpoint
plus the diagnosed gap, and produce a per-iteration artifact — proposed name
`jspace_readout.json` under `pilot/iter<N>/` — with a schema aligned to
research report §9's metric definitions. The schema below is a **correction**
to the previously sketched version, which a repository review
(`research/j-space-objective-review.md` MEDIUM-9) found could not represent
the measurements Section 7–8 require: it lacked before/after pairing,
treatment-arm and seed identity, probe/lens revisioning, domain breakdown,
confidence intervals, ambiguity/counterfactual fields, a full negative-control
distribution, and separate fixed/refit results — and it asked the producer to
precompute an unsupported summary Boolean. The corrected sketch instead stores
raw item-level observations and experiment metadata for **both** checkpoints/
arms/seeds; the pre-registered decision (Section 8.1) is computed
deterministically downstream, never stored as a producer-asserted Boolean:

```jsonc
{
  "experiment_id": "<iterN-armX>",
  "probe_battery_revision": "<hash of the frozen Stage 0 512-item battery>",
  "lens": { "path": "jspace/lens.pt", "revision": "<lens fit hash>", "layers_readable_band": null },
  "checkpoints": {
    "before": { "name": "<checkpoint>", "seed": 0 },
    "after": { "name": "<checkpoint>", "arm": "<Arm 0|A|B|latent-method>", "seed": 0 }
  },
  "observation_mode": "final_pre_answer | teacher_forced_prefix | free_generation",
  "items": [
    {
      "question_id": "<id>",
      "domain": "<one of the 8 pre-registered domains>",
      "is_ambiguous_item": false,
      "is_counterfactual_item": false,
      "concept_set": ["<annotated intermediate concepts>"],
      "before": { "ir_at_k": { "5": 0.0, "10": 0.0, "50": 0.0 }, "onset_margin": 0.0, "intervention_selectivity": 0.0, "irrelevant_invariance_error": 0.0, "trace_emission_gap": 0.0, "fixed_lens": {}, "refit_lens": {} },
      "after": { "ir_at_k": { "5": 0.0, "10": 0.0, "50": 0.0 }, "onset_margin": 0.0, "intervention_selectivity": 0.0, "irrelevant_invariance_error": 0.0, "trace_emission_gap": 0.0, "fixed_lens": {}, "refit_lens": {} }
    }
  ],
  "causal_checks": {
    "j_direction_swap_effect": 0.0,
    "matched_random_swap_distribution": [0.0],
    "matched_random_swap_median": 0.0,
    "fixed_vs_refit_agreement": null
  },
  "bootstrap": { "paired_ir_at_10_ci95": [0.0, 0.0], "n_bootstrap": 0 },
  "answer_accuracy_delta": 0.0,
  "capability_canary_regressed": false
}
```

`decision_inputs.meets_pre_registered_thresholds` is **removed**: Section 8.1's
rule is applied by a separate, deterministic, versioned scoring function that
consumes this artifact across seeds/arms/domains — it is never self-certified
by the stage that produces the readout. This schema exists so a future
implementation has a concrete contract to build against, and so downstream
stages (`judge`, `decide_next`) have a well-defined artifact to consult once it
exists. **No code implementing `read_jspace`, no lens-fitting run, and no
per-iteration Modal J-Space generation is authorized by this document.**
Building it is future work gated on Section 9's research-first pilot, not on
this documentation pass. **Correction (2026-07-21, Sina) — resolves the
conflict with v2's authorization rather than leaving it silent:** the
non-authorization above governs *this* document's own `read_jspace`/
research-first-pilot path (§7.1–§9). `specs/sina-loop-v2-jspace-workflow.md`
§8 separately and explicitly authorizes per-iteration Modal J-Space
generation (running the J-lens apply path against the current student
checkpoint every iteration) as part of *that* document's stage 5/8 design —
a distinct authorization, made by v2 itself, not derived from or gated on
this section's research-first pilot. This document's own non-authorization
is not superseded (no `read_jspace` code, lens-fitting run, or per-iteration
generation is authorized *by this document*); v2 is simply the document that
carries the actual authorization now, per its own §8 and §9.

Until `read_jspace` exists and a `jspace_readout.json` has been produced and
scored against Section 8.1, **the executable workflow's `decide_next` stage
must never move `currentBest`/promote a candidate checkpoint.** A guardrail
pass may be recorded only as `guardrails_passed` (candidate retained for future
J-Space scoring, current-best unchanged) or `guardrails_failed` (candidate
discarded); see `specs/sina-loop-workflow.md` Stage 9 and
`workflow/src/workflows/sina-gpt-loop/codex.ts`. This closes
`research/j-space-objective-review.md` CRITICAL-1: guardrail-only evidence must
not silently become the de facto promotion criterion.

`judge` and `decide_next` must say explicitly, in their output, that their
verdict is guardrail-only and does not certify a J-Space conclusion. This
disclaimer must appear as a required, deterministically-checked field in the
written artifact (`record.md`), not merely as a prompted instruction — see
`specs/sina-loop-workflow.md` Stages 8–9.

---

## 11. Research-first dataset phase

No dataset is selected, license-cleared, or downloaded by this document or by
the workflow changes it governs. The authoritative reference is
[`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md),
which:

- surveys the humanistic-domain dataset landscape (psychological/social,
  argument/logic, literature, numeracy, formal reasoning, ambiguity,
  counterfactual, reflective judgment) against the admission/rejection rubric
  in Section 5;
- proposes the Stage 0 → Stage 3 research-first pilot in Section 7.1 above;
- is explicitly **research-only**: "no corpus selected and no training
  authorized."

The executable workflow's dataset-facing stages (`design_examples`,
`train_checkpoint`) must treat this research-first phase as a precondition.
**Correction (closes `research/j-space-objective-review.md` HIGH-3):** the
prior wording here implied the executable already enforced Stage 0/Stage 1
completion; it did not — there was no manifest, hash, or gate proving either
stage had run, and `design_examples` authors NEW model-authored rows every
iteration that are not covered by "existing hand-authored identity/knowledge
pilot data." That exemption applies **only** to the frozen files
`pilot/accumulated_identity.jsonl` (pre-2026-07-17 pilot rows) and the fixed
rehearsal slices (`history`, `grill`, `decomp`) already baked into
`modal_sft_loop.py`; it does **not** cover rows `design_examples` writes going
forward. Real (non-`DRY_RUN`) invocations of `train_checkpoint` now require
two audit-manifest files to exist —
`research/stage0-probe-battery.manifest.json` (Stage 0) and
`research/stage1-source-audit.manifest.json` (Stage 1) — and fail the stage
visibly with no training if either is absent. Neither manifest exists yet, so
real training is currently blocked by construction, not by convention. See
`workflow/src/workflows/sina-gpt-loop/codex.ts` (`requireAuditManifests`) and
`specs/sina-loop-workflow.md` Stage 7.

**Correction (2026-07-21, Sina) — the Stage 0 manifest's precondition
changes.** This paragraph (and `research/stage0/README.md`, prior to its own
2026-07-21 update) previously tied `research/stage0-probe-battery.manifest.json`
to Sina's personal rewrite of every item. That precondition is superseded:
the manifest is now written only after a **mechanical finalization tool**
runs and passes (re-validation, decontamination/novelty checks, a
provenance-field update) — see `specs/sina-loop-v2-jspace-workflow.md` §5.
The manifest still does not exist, training is still blocked by construction
pending that tool's build, and this correction does not create it.
`research/stage1-source-audit.manifest.json`'s original per-source
dataset-sourcing purpose no longer matches the v2 loop, which replaces
dataset sourcing with agent-designed training examples derived from J-Space
reports (`specs/sina-loop-v2-jspace-workflow.md` stage 6); that manifest is
re-scoped, not left dangling — see the v2 spec §5.2 for the repurposed
designed-examples audit artifact it becomes.

---

## 12. Routing (amended from the 2026-07-13 locked decisions; recorded here)

**Correction (closes `research/j-space-objective-review.md` HIGH-4):** this
section previously said the routing below was "unchanged, preserved exactly."
That was inaccurate. `specs/2026-07-13-sina-gpt-training-loop.md` §10 locked a
**different** routing: example author and `diagnose_gap` judge = Opus 4.8;
teacher = ChatGPT-in-browser for all foci. The table below **supersedes** that
locked routing for the executable workflow's model-backed stages — it is an
amendment, not a continuation. The supersession is recorded explicitly in the
amendment note at the top of `specs/2026-07-13-sina-gpt-training-loop.md`
(2026-07-17) alongside this objective capture; the ChatGPT-in-browser
**identity-focus teacher** is the one piece of the old routing that is
preserved (see `specs/sina-loop-workflow.md` Stage 2). The general-focus
local-teacher branch and the `openai-codex/gpt-5.6-sol:max` reasoning route
are new as of this amendment, not carried over from the 2026-07-13 spec.

The strict two-entry allowlist from `specs/sina-loop-workflow.md` and
`workflow/README.md` remains authoritative:

| Stage class | Exact model | Assigned stages |
| --- | --- | --- |
| Reasoning / judgment | `openai-codex/gpt-5.6-sol:max` | `diagnose_gap`, `judge`, `decide_next` |
| Task execution / file-and-tool-heavy | `anthropic/claude-sonnet-5:high` | `local-teacher`, `design_examples` |

**No Copilot, Fable, or fallback/alternate route is authorized anywhere in
this objective or its implementing workflow.** A configured model/provider
failure must fail its stage visibly, never silently move to a different
model. Real-mode stages assert the resolved session's model against this
table after creation and before sending any prompt (see `runStrictStage` in
`workflow/src/workflows/sina-gpt-loop/codex.ts`), closing the host-model
escape path identified in `research/j-space-objective-review.md` MEDIUM-10.

---

## References

- Source intent: [`.atomic-context/jspace-objective-source.md`](../.atomic-context/jspace-objective-source.md)
- Research snapshot: [`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md)
- J-lens artifacts / first-look findings: [`jspace/README.md`](../jspace/README.md)
- Executable workflow spec: [`specs/sina-loop-workflow.md`](sina-loop-workflow.md)
- Original technical spec (amended, history preserved): [`specs/2026-07-13-sina-gpt-training-loop.md`](2026-07-13-sina-gpt-training-loop.md)
- Model-delegation architecture (Stage 0 routing, standing project-wide infra): [`specs/model-delegation-architecture.md`](model-delegation-architecture.md)
