# Adversarial review: J-Space objective alignment

**Review date:** 2026-07-17  
**Method:** repository-only review; no web research  
**Scope:** `.atomic-context/jspace-objective-source.md`, `research/j-space-curriculum-landscape.md`, `specs/j-space-reasoning-objective.md`, both workflow specs, `workflow/README.md`, and the executable workflow source (`codex.ts`, `helpers.ts`, and the local training/evaluation door they invoke).

## Overall assessment

**Block real training/promotion under the new governing objective.** Sina's priority is restated accurately in the new prose, and the report carries the important cautions about short targets and Jacobian-lens readouts. It is not, however, preserved in the executable decision system. The running workflow is still an identity/answer-quality SFT loop whose only promotion evidence is answer text and canaries. Calling those signals “guardrails” does not stop them from being the sole optimization criterion.

## Severity-ranked findings

### CRITICAL-1 — The workflow promotes on guardrails alone, exactly what the governing rule forbids

**References**

- `specs/j-space-reasoning-objective.md` §3, lines 101–114: J-Space is primary; answer correctness is only a guardrail.
- `specs/j-space-reasoning-objective.md` §8.1, lines 329–330: “Do not promote” when only answer/task behavior improves.
- `specs/j-space-reasoning-objective.md` §10, lines 386–436: the current workflow has no J-Space evidence and its verdict must be guardrail-only.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `judgePrompt`, lines 473–493: `PROMOTE` means AFTER is better and the canary is preserved.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `decidePrompt`, lines 502–509: promotion depends only on identity improvement and canary preservation.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `decideFromText`, lines 513–518: malformed, empty, or undecidable output falls through to `promote`.
- `workflow/src/workflows/sina-gpt-loop/codex.ts` Stage 9, lines 425–452: that answer-only decision changes `currentBest` and returns `promoted: true`.
- `specs/sina-loop-workflow.md` §Stages 8–9, lines 96–106, and `workflow/README.md` lines 103–113 repeat this behavior while calling it guardrail-only.

**Finding**

The labels and the control flow disagree. There is no primary-objective input to `judge` or `decide_next`, but a passing identity/canary judgment makes the candidate the current-best checkpoint. This makes task/answer quality the de facto primary objective. The parser is additionally fail-open: absence of an explicit valid rollback becomes promotion.

**Required correction**

Until a validated before/after J-Space artifact and pre-registered decision rule exist, a passing run may be marked only `guardrails_passed` or `candidate_retained`; it must not replace `currentBest`. Promotion parsing must require one explicit, schema-validated decision and default to rollback/block.

### HIGH-2 — The governing objective is present in prompt preambles but has no operational path into data design or training

**References**

- `.atomic-context/jspace-objective-source.md` §Sina's core claim, lines 7–13: J-Space analysis is central to diagnosing and designing data.
- `specs/j-space-reasoning-objective.md` §1, lines 39–46, and §3, lines 101–103: every stage ultimately exists to diagnose and improve internal/J-Space reasoning.
- `research/j-space-curriculum-landscape.md` §4, line 201, and §5.2, lines 269–297: ordinary concise SFT is only a baseline and does not target a hidden trajectory.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `designExamplesPrompt`, lines 432–454: the operative task is solely to close the identity/knowledge gap through ordinary SFT examples.
- `workflow/src/workflows/sina-gpt-loop/codex.ts` Stages 6–7, lines 350–394: those examples are appended and immediately full-fine-tuned; no activation artifact or latent-computation treatment is consumed.
- `specs/j-space-reasoning-objective.md` §10, lines 377–393: no `read_jspace` stage exists.

**Finding**

The objective text does not alter the workflow's optimization signal. `design_examples` receives teacher answers, answer gaps, and reconciled facts—not J-Space observations—and is explicitly tasked with gap closure. The following stage performs standard next-token SFT. This could be a controlled hypothesis arm, but without the primary measurement it is still the legacy identity loop, not an implementation of Sina's governing objective.

**Required correction**

Classify this executable as a legacy/guardrail pilot, or disable its training door under the new objective. A J-Space research workflow should be separate until it has frozen probes, treatment arms, measurements, and falsification gates.

### HIGH-3 — The “research-first” precondition is documentation-only; a real invocation can train immediately on model-authored and unaudited data

**References**

- `research/j-space-curriculum-landscape.md` status, lines 3–8: no corpus selected and no training authorized.
- `research/j-space-curriculum-landscape.md` §8.2, lines 488–505: source audit first; no LLM-generated rationale in the first pilot.
- `research/j-space-curriculum-landscape.md` §8.3, lines 507–527: matched arms, source caps, synthetic cap, and multi-seed controls.
- `specs/j-space-reasoning-objective.md` §11, lines 455–460: Stage 0 and Stage 1 “must complete” before pilot training.
- `specs/sina-loop-workflow.md` §Research-first dataset phase, lines 121–129: the executable must not consume unaudited data.
- `workflow/README.md` §Research-first dataset phase, lines 82–89: neither stage has run; the same README nevertheless provides an unrestricted real-run path at lines 136–155.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` lines 435–460: Claude is instructed to author the SFT targets.
- `workflow/src/workflows/sina-gpt-loop/codex.ts` lines 355–394: only JSON shape is checked before append and training; no Stage-0/Stage-1 artifact is required.
- `modal_sft_loop.py` module contract, lines 10–24, and mixture constants, lines 76–86: every run also trains on `history×1`, `grill×3`, and `decomp×4` plus accumulated identity data ×10.

**Finding**

There is no input, manifest, hash, or gate proving Stage 0/1 completion. Gate #2 reconciles facts, but Sina does not review or author the final examples before they are appended. The statements that the exception is only “existing hand-authored identity/knowledge pilot data” (`specs/j-space-reasoning-objective.md` line 459; `workflow/README.md` lines 84–85) do not describe the executable, which creates new model-authored examples and trains fixed rehearsal sources with no audit check.

**Required correction**

Real training must require validated probe/audit manifest paths and fail when absent. If the old identity pilot is intentionally exempt, name the exact frozen files/revisions and prohibit newly generated rows under that exemption.

### HIGH-4 — Current model routing silently supersedes the prior locked routing while being described as “unchanged”

**References**

- `specs/2026-07-13-sina-gpt-training-loop.md` §10, lines 151–153: the locked example author and `diagnose_gap` judge are Opus 4.8; the teacher is ChatGPT-in-browser.
- The amendment in the same file, lines 15–17, says the locked decisions remain historical context and still describe current guardrail behavior.
- `specs/j-space-reasoning-objective.md` §12, lines 464–478: routing is called “unchanged, preserved exactly.”
- `specs/sina-loop-workflow.md` §Strict model policy, lines 33–45: GPT-5.6 Sol handles diagnosis/judgment; Claude Sonnet 5 handles authoring and the new general teacher branch.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` lines 65–76 implements the GPT-5.6/Sonnet-5 routes.
- `.atomic-context/jspace-objective-source.md` contains no model-routing authorization.

**Finding**

The only prior section labeled “Locked decisions” specifies different models and a different teacher policy. The amendment reprioritizes the objective but does not explicitly supersede those routes. The new spec then calls the replacement routing unchanged. This is model-routing drift without a recorded Sina decision.

**Required correction**

Record an explicit routing amendment/sign-off, including the general-teacher branch, or restore the locked models. Do not call the current table “unchanged” relative to the prior authoritative decision.

### HIGH-5 — `judge` cannot reliably score the ground-truth gap it is told to gate

**References**

- `specs/sina-loop-workflow.md` Stage 8, lines 96–101, and `workflow/README.md` lines 103 and 110–113 claim the judge scores gap closure.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `judgePrompt`, lines 477–486 provides only `before.json` and `after.json`.
- `workflow/src/workflows/sina-gpt-loop/codex.ts` lines 415–420 passes no teacher, gap, reconciliation, focus, or approved reference path.
- `modal_sft_loop.py` `_eval_checkpoint`, lines 529–560 stores questions and generated answers, not authoritative expected answers.

**Finding**

For personal identity and project facts, the judge cannot know whether AFTER fixed the approved gap from a before/after pair alone. It must either rely on its own possibly stale knowledge or equate change with correctness. That makes even the secondary guardrail evidence unsound before it is used by the critical promotion path.

**Required correction**

Pass item IDs plus the reconciled ground truth, diagnosed gap, and explicit canary rubric to the judge. Prefer deterministic checks where possible and require human review for personal facts.

### HIGH-6 — Prompted invariants are not executable invariants; the successful dry run already violates one

**References**

- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `designExamplesPrompt`, line 453 requires concise targets, but `validateChatJsonl`, lines 180–205 checks only parseability, roles, and non-empty content.
- `specs/j-space-reasoning-objective.md` §10, lines 434–436 requires every `judge`/`decide_next` output to say it is guardrail-only and not a J-Space conclusion.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `decidePrompt`, lines 502–509 requires a single-word output, so `decide_next` cannot include that mandated disclaimer by construction.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `judgePrompt`, lines 491–493 requests the disclaimer, but `codex.ts` lines 421–422 checks only that `record.md` exists.
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` `writeFakeRecord`, lines 334–348 omits the required guardrail/J-Space disclaimer.
- `workflow/README.md` §Verified, lines 157–161 reports the dry run as successful even though the stub model never repairs that record.

**Finding**

A model can emit verbose trace targets, unsupported content, or a false J-Space claim and the workflow will continue. `decide_next` is also structurally unable to satisfy the spec's output disclaimer while obeying its single-word contract. The dry-run fixture demonstrates that artifact semantics are not tested: a non-compliant verdict passes the full graph. Prompt instructions are useful but cannot support “must”/“never” guarantees.

**Required correction**

Add deterministic target-length/trace checks, grounding/reference checks, required record fields, explicit no-J-Space-certification text, and a strict decision schema. Make dry fixtures satisfy and test the same contracts.

### MEDIUM-7 — The source-of-intent record is not independently auditable and is future-dated relative to the repository review clock

**References**

- `.atomic-context/jspace-objective-source.md` line 3 says it was captured from Sina on **2026-07-18**.
- `specs/j-space-reasoning-objective.md` metadata, lines 5–9, makes that note the source of record.
- The local review date and file creation/modification date are 2026-07-17; no timezone or later source artifact is documented.
- The source note provides a polished synthesis, dataset policy, and technical caution (lines 5–26), but no verbatim excerpt, message ID, author metadata, or immutable transcript reference.

**Finding**

The new spec is faithful to the note, but the repository cannot establish that the note itself faithfully preserves Sina's words or priority. The unexplained next-day capture date further weakens provenance. This is an auditability defect, not evidence that the restatement is substantively wrong.

**Required correction**

Correct or qualify the date/timezone and attach an immutable source excerpt or message reference. Mark which statements are Sina's words, paraphrase, and researcher-added technical qualification.

### MEDIUM-8 — Dataset evidence is not reproducible offline, and the proposed synthetic-data cap is undefined for mixed-provenance rows

**References**

- `research/j-space-curriculum-landscape.md` lines 6–8 says cards and streamed APIs were inspected, but no query log, access date, revision, captured card, or evidence manifest accompanies the report.
- Exact mutable size/license/provenance claims appear throughout §6.2–§6.9, lines 323–387.
- The report itself says a proper audit needs revisions, hashes, and field-level provenance in §8.2, lines 488–501.
- SocialIQA and CICERO are described as containing machine-generated candidates/distractors at lines 327–328, then recommended as core components at lines 418–429.
- Stage 2 caps “programmatically synthetic data” at 5% at lines 509–512 without defining whether a human prompt row containing four generated distractors counts as synthetic, mixed, or human.

**Finding**

The claims are not necessarily false, and several uncertainties are responsibly disclosed, but they cannot be rechecked from the repository snapshot. More importantly, the synthetic cap cannot be enforced against the report's own mixed-provenance recommendations without a counting rule.

**Required correction**

Add a frozen evidence manifest with source revision/access time and field-level provenance. Define synthetic share by tokens, fields, or rows and show how mixed rows are counted before naming any core candidate.

### MEDIUM-9 — The sketched `jspace_readout.json` cannot encode the measurement and promotion rule it is supposed to serve

**References**

- `specs/j-space-reasoning-objective.md` §7.2–§8.1, lines 293–327 requires ambiguity, counterfactual, intervention, random-swap, confidence-interval, domain, seed, and fixed/refit-lens evidence.
- The proposed schema in §10.1, lines 397–425 contains one checkpoint, one lens descriptor, a subset of per-item metrics, three aggregate causal fields, and a precomputed Boolean.
- Lines 427–429 nevertheless call it a concrete, well-defined artifact for downstream `judge`/`decide_next`.

**Finding**

The schema has no before/after pairing, treatment arm, seed, probe revision, domain breakdown, confidence interval, ambiguity/counterfactual fields, full negative-control distribution, or separate fixed/refit results. `meets_pre_registered_thresholds: boolean` asks the producer to certify a conclusion whose supporting evidence cannot be represented. Even if implemented literally, it would not support the stated falsification rule.

**Required correction**

Represent raw item-level observations and experiment metadata for both checkpoints/arms/seeds, then compute the decision deterministically downstream. Do not store an unsupported summary Boolean as the primary contract.

### MEDIUM-10 — The strict “no fallback” promise has an unguarded host-model escape path

**References**

- `workflow/README.md` §Strict model policy, lines 57–68, `specs/sina-loop-workflow.md` lines 42–45, and `specs/j-space-reasoning-objective.md` lines 475–478 promise that model/provider failure cannot move to another model.
- `workflow/src/workflows/sina-gpt-loop/codex.ts` `runStrictStage`, lines 142–160 sends directly to the initially created session but never asserts the session's resolved model.
- Installed local SDK: `workflow/node_modules/@bastani/atomic/dist/builtin/workflows/src/runs/shared/model-fallback-candidates.ts` lines 368–400 substitutes `catalog.currentModel` when catalog lookup fails.
- Installed local SDK: `.../runs/foreground/stage-runner-controller.ts` lines 281–297 creates the first resolved candidate as the session.

**Finding**

Direct `sendUserMessage` avoids turn-time candidate fallback, but it does not close initial model resolution. If catalog listing fails and a host-selected model exists, the SDK can create the stage with that model. The workflow has no post-resolution equality check, so the categorical no-fallback claim is stronger than the code.

**Required correction**

After session creation, assert the exact provider/model and reasoning level before sending the prompt; fail otherwise. Add a test that forces catalog failure with a different current model.

### MEDIUM-11 — Surface-format observations are named “reasoning-quality evidence” more strongly than the research permits

**References**

- `research/j-space-curriculum-landscape.md` §5.1, lines 245–267: plausible visible traces and output quality are insufficient evidence of the internal objective.
- `research/j-space-curriculum-landscape.md` §5.2, lines 294–297: concise targets become evidence for latent reasoning only if held-out J-Space and causal measures improve.
- `specs/j-space-reasoning-objective.md` §2, lines 87–91 and §3, lines 104–109 call concise rationale/artifact observations evidence “of that reasoning.”
- `workflow/src/workflows/sina-gpt-loop/helpers.ts` lines 382 and 485 classify concision, coherence, and absence of confabulation as “reasoning-quality evidence.”

**Finding**

The prompts correctly say these observations are not J-Space measurements, but “reasoning-quality evidence” still implies an unvalidated relationship to hidden computation. Concision is a format property, coherence is behavior, and absence of visible confabulation is answer quality. Until calibrated against the proposed causal measurements, they are surface-behavior heuristics, not evidence of the primary objective.

**Required correction**

Rename these fields to `surface_behavior_observations` and keep them out of any primary-objective or promotion decision until their relationship to J-Space endpoints is demonstrated.

## Checks with no direct finding

- **No claim that concise outputs automatically force internal reasoning was found in the research report or governing spec.** The strongest cautions are `research/j-space-curriculum-landscape.md` lines 25–29 and §5.2, plus `specs/j-space-reasoning-objective.md` lines 253–259. Finding HIGH-6 concerns enforcement, not that the prose makes the fallacious claim.
- **No direct equation of a Jacobian-lens readout with a complete thought process or mechanistic proof was found in the new report/spec.** The limitations are explicit in `research/j-space-curriculum-landscape.md` §1.2, lines 81–97, and `specs/j-space-reasoning-objective.md` lines 158–162. Finding MEDIUM-9 concerns whether the planned artifact can support the proposed inference.
- **No executable prompt directly asks a model to reveal private/hidden chain-of-thought.** `diagnoseGapPrompt` and `judgePrompt` explicitly forbid it at `helpers.ts` lines 382 and 485. Prompt-output compliance is not enforced, as covered by HIGH-6.
- **The new docs and code do explicitly disclose that the current workflow does not measure J-Space.** See `specs/j-space-reasoning-objective.md` §10, `specs/sina-loop-workflow.md` §Known gap, `workflow/README.md` §Known gap, and `codex.ts` lines 5–14. The defect is that the workflow still trains and promotes as though its secondary signals were sufficient, not that this limitation is hidden.
