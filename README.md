# Sina GPT — cultivating internal reasoning (J-Space) in a small model

> Can supervised fine-tuning change what a 3B model **computes internally** — its
> higher-order reasoning space — not just what it *says*? And can that change be
> **measured** rather than asserted?
>
> **Live write-up:** https://ceena.dev/jspace-atomic

This repository is the **research design + tooling** for an ongoing, deliberately-honest
experiment: fine-tuning [`HuggingFaceTB/SmolLM3-3B-Base`](https://huggingface.co/HuggingFaceTB/SmolLM3-3B)
through an iterative loop that **measures the model's internal reasoning, diagnoses what's
missing, designs data to fix it, retrains, and re-measures** — the whole thing orchestrated as
an [Atomic](https://github.com/bastani-inc/atomic) workflow.

It is *not* a model release and *not* a general assistant. It's a proof-of-concept about
**method**: whether a curriculum can grow a model's internal "workspace," held to a
falsification bar strict enough that a null result would be visible.

---

## J-Space, and where the idea comes from

**J-Space** and the **Jacobian lens** are from Anthropic's 2026 global-workspace research
([blog](https://www.anthropic.com/research/global-workspace) ·
[paper](https://transformer-circuits.pub/2026/workspace/index.html) ·
[open-source `jacobian-lens`](https://github.com/anthropics/jacobian-lens)). In short: a language
model develops a small set of internal patterns — a "global workspace" — that carry its
higher-order reasoning, distinct from the automatic processing that handles fluent speech and
recall. The Jacobian lens reads that workspace by transporting a residual-stream vector through
the average input→output Jacobian and decoding it with the model's own unembedding.

**This project uses Anthropic's open-source lens as its instrument.** The original contribution
here is the **question and the loop**: applying it to a small model I fully control, and asking
whether a training curriculum can *cultivate* a richer workspace. Anthropic's own
**counterfactual reflection training** result — that training a model on what it *would say*
changes what it *does* — is the precedent that makes the bet credible.

---

## The v2 loop (Atomic)

An **inner loop** (one iteration) plus an **outer loop** that audits and re-prompts the inner one
— "a loop on top of a loop." Full spec:
[`specs/sina-loop-v2-jspace-workflow.md`](specs/sina-loop-v2-jspace-workflow.md).

**Inner loop**

1. `battery` — mechanically finalize + freeze + hash the 512-item probe battery.
2. `teacher_pass` — a frontier teacher (GPT-5.6 Sol) answers every probe once; cached as the source of truth.
3. `student_pass` — the 3B student answers the same battery on Modal (×3 seeds).
4. `first_order_comparison` — right / wrong / half-right, and whether the *logic* was performed.
5. **`jlens_deep_analysis`** — *the core stage.* A prompt-engineered agent (Claude Sonnet 5 `:xhigh`)
   reads each item's J-lens readout adaptively — where the concept lives, mimicry vs. real reasoning —
   grounded in raw full-vocabulary ranks and the battery's built-in matched controls. **The layer
   band is explored, never hardcoded.**
6. `design_examples_v2` — design training examples targeting the diagnosed internal gaps.
7. `train` — retrain from the frozen base on the cumulative examples (gated; see below).
8. `after_pass` — re-run 3–5 on the new checkpoint; did the examples move what they were meant to?

**Outer loop**

9. `designer_audit` — audit the example-designer itself; carry lessons into the next iteration's prompts.
10. `iterate` — a fail-closed verdict against criteria frozen *before* iteration 1, never self-certified.

Pinned models, no fallback: a reasoning model (GPT-5.6 Sol) for the teacher, comparison, and
outer loop; Claude Sonnet 5 for the J-lens analysis (`:xhigh`) and example design (`:high`). See
[`specs/model-delegation-architecture.md`](specs/model-delegation-architecture.md).

---

## No human gate — and why

An earlier design required a human to hand-author every probe. Tracing it, **that rule was never
from a paper** — a machine research stage wrote it and a reviewer hardened it
([provenance recorded honestly](specs/sina-loop-v2-jspace-workflow.md#L27)). The concerns it
protected are real, so they're kept — but as *humanless* mechanisms: mechanical decontamination,
cross-family model separation, and freezing + hashing the battery before any activation is read.
The proof standard is **causal internal measurement** of what the student does, not the pedigree
of the question set.

## The falsification bar

A treatment is credited only if it clears a pre-registered rule
([`specs/j-space-reasoning-objective.md`](specs/j-space-reasoning-objective.md) §8): internal
reachability improves by a set margin with CI excluding zero across domains; intervention
selectivity beats irrelevant-paraphrase invariance; ≥1 causal J-direction swap exceeds 2× a
matched-random control; effects replicate across seeds and both a fixed and refit lens; and
held-out accuracy / a capability canary don't regress. **Answer accuracy going up is explicitly
not on the list.**

---

## Repository layout

```
specs/                                  the governing objective + the v2 pipeline spec (authoritative)
  j-space-reasoning-objective.md          the priority order, definitions, falsification bar
  sina-loop-v2-jspace-workflow.md         the current 10-stage loop (supersedes the legacy loop)
  model-delegation-architecture.md        model roster + delegation
  sina-loop-workflow.md                   legacy identity/knowledge pilot (superseded, kept as history)
  2026-07-13-sina-gpt-training-loop.md    original pilot spec (amended)
research/
  j-space-curriculum-landscape.md         research basis: superposition, latent-reasoning methods, datasets
  j-space-objective-review.md             adversarial review of the objective + workflow
  stage0/                                  the probe-battery methodology + tooling
    README.md · probe.schema.json · validate_stage0.py
workflow/                                 the Atomic TypeScript workflow (sina-gpt-loop)
NOTES.md                                  base-model architecture / provenance
```

**Deliberately *not* in this repo:** model weights/checkpoints, the raw frozen probe-battery items
(kept out to avoid contaminating models that might scrape it), Modal/training infra secrets, and
Anthropic's `jacobian-lens` source (used as an upstream dependency — see credits). Nothing here
contains API keys or credentials.

## Current state (honest)

- **Probe battery:** 512 items / 1,536 instances drafted, validator passing. The freeze is
  *mechanical* now (no human rewrite); the finalization tool that stamps + hashes it is the next build.
- **Measurement stage:** the agentic J-lens analysis — and the per-item activation + lens-quality
  artifacts it needs — are specified in detail but **not yet implemented**. Until they exist and run,
  the loop cannot prove J-Space improved, and no checkpoint is promoted.
- **Training:** intentionally **gated** — nothing trains until the battery manifest is finalized.
- **The readable band** (L24–33) is an unvalidated first look from 4 prompts; the analysis explores
  per item instead of assuming it.

The interesting outcome is not guaranteed — an empty or flat J-Space would falsify the core bet, and
the apparatus is built to let it.

---

## Credits & third-party

- **Jacobian lens & J-Space** — [Anthropic](https://www.anthropic.com/research/global-workspace),
  used via their open-source [`jacobian-lens`](https://github.com/anthropics/jacobian-lens) (their license).
- **Base model** — [`SmolLM3-3B-Base`](https://huggingface.co/HuggingFaceTB/SmolLM3-3B) by Hugging Face (Apache-2.0).
- **Orchestration** — the [Atomic](https://github.com/bastani-inc/atomic) agent/workflow harness.

## License

Original code and documentation in this repository are released under the [MIT License](LICENSE).
Third-party components above retain their own licenses.
