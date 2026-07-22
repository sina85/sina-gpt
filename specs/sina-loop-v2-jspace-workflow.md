# Spec: `sina-gpt-loop` v2 — the J-Space agentic analysis pipeline

| Metadata | Details |
|---|---|
| Status | **Authoritative pipeline spec, going forward.** Supersedes `specs/sina-loop-workflow.md` / `workflow/README.md` as *the* loop for improving J-Space reasoning (see those files' supersession banners). This document is **documentation only** — no code is written or modified by it, no manifest is created, and no training/Modal/teacher/lens job is run. |
| Captured from | Sina, 2026-07-21 — source of record: [`.atomic-context/sina-loop-v2-source.md`](../.atomic-context/sina-loop-v2-source.md) |
| Governed by | [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md) (governing objective; amended 2026-07-21 to point its measurement plan at this document) |
| Amends | [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md) §7.1/§11 (superseded, amendment note added), [`specs/model-delegation-architecture.md`](model-delegation-architecture.md) §7 (step 4 rewritten) |
| Does not amend / not authorized to modify | `research/stage0/validate_stage0.py`, `research/stage0/finalize_package.py`, any other code, `workflow/src/workflows/sina-gpt-loop/{codex.ts,helpers.ts}` |
| Legacy pipeline (preserved as history, not deleted) | [`specs/sina-loop-workflow.md`](sina-loop-workflow.md) / `workflow/README.md` — the identity/knowledge guardrail pilot. Its executable workflow, model routing, and human gates are unchanged by this document. |

---

## 1. The decision, in one paragraph

Sina removed the human-authorship/rewrite gate from Stage 0 and from the loop
entirely: no step in this pipeline requires him to author, rewrite, or approve
battery items or training examples. The 512-item machine-draft battery under
`research/stage0/` becomes the frozen battery after **mechanical
finalization** (§5), not after a human rewrite pass. The proof standard for
whether the student model actually improved is **causal internal
measurement** — an agentic, per-item analysis of the J-Space readout, held to
the rigor bar in §6 — not a pristine human-authored test set. Goal, in Sina's
own words: "as unmistakable proof as it can be," with no human and no
human-approval step anywhere in the measurement or training path.

## 2. Provenance finding that motivated the decision (recorded honestly)

The "human-authored" requirement being removed was **not from a paper**:

- `research/j-space-curriculum-landscape.md` §8.1 item 2 was authored by this
  project's own machine research stage (2026-07-17) — it is a machine
  research artifact, not a literature citation.
- The stricter "Sina personally rewrites every frozen item" form was added by
  `specs/model-delegation-architecture.md`'s adversarial-review repair
  (2026-07-18) to resolve a spec contradiction (a HIGH-severity issue:
  "human-authored" vs. model workers drafting) — a **machine consistency
  repair**, not a Sina decision and not a literature citation.
- Sina had already pushed back on human-over-model authorship earlier the
  same day (2026-07-18); the strict form crept back into the spec via the
  reviewer's repair anyway. On 2026-07-21 Sina explicitly overrode it.

This is not a claim that the underlying concerns the rule protected were
imaginary — they were real, and this document keeps them. It is a claim that
*this specific enforcement mechanism* (a human personally rewriting every
item) was never itself Sina's decision, and Sina has now made the actual
decision explicitly.

### 2.1 What the rule legitimately protected, and its humanless replacement

| Concern (paper-grounded, real) | Humanless mechanism that replaces the human-rewrite gate |
|---|---|
| Benchmark contamination / memorization | Mechanical decontamination: novel fictional entities, family-level `decontamination` metadata (`template_family`, `entity_set`, `topic`, `split_group`), `classic_benchmark_derivative: false`, normalized-duplicate (exact) checks — enforced by `validate_stage0.py`/`probe.schema.json` today only at the level of self-declared metadata shape and exact-duplicate hashing; semantic **near**-duplicates are a token-Jaccard *heuristic flag*, not a solved check (`research/stage0/README.md`). **Honest gap (2026-07-21):** under this humanless pipeline nobody reviews those flags anymore — §5.1's mechanical finalization tool must define a real disposition for them (see §5.1 items 5-6), not silently carry them forward as "already enforced." |
| Instrument/training-signal circularity (LLM self-preference literature) | Cross-family drafting separation (`specs/model-delegation-architecture.md`'s existing multi-worker roster) **plus** the causal J-lens evidence design itself: intervention selectivity vs. irrelevant-paraphrase invariance (§6.2 below) distinguishes reasoning from style-matching regardless of who or what drafted the surface wording. |
| Pre-registration / post-hoc cherry-picking | Freeze + hash the battery **before** any activation is read (unchanged — this is what the frozen manifest + revision hash in §4 exist for); intended answers/intermediate concepts recorded per item in the existing JSONL schema (`annotations` block, §6.3); the confab-study lessons (raw full-vocab ranks, matched controls, §6.1–§6.2) become hard prompt requirements for the analysis agent, not optional style. |

Sina's framing: the teacher is a frontier-scale model (orders of magnitude
larger than the 3B student) sitting on a heavily curated workflow; the
student cannot meaningfully "become" it. The proof standard therefore has to
come from causal internal measurement of what the student itself does, not
from the pedigree of the question set that measurement is applied to.

## 3. Model roster + ranking (authoritative, unchanged — restated for this document)

> **GPT-5.6 Sol > Claude Opus 4.8 > {Claude Sonnet 5 ≈ GPT-5.6 Terra}**

This is Sina's own capability judgment (`specs/model-delegation-architecture.md`
§3) and is preserved verbatim. No Fable 5 anywhere in this pipeline. Never
Copilot. A configured model/provider failure must fail its stage visibly,
never silently move to a different model — same discipline as the legacy
pilot's strict two-entry allowlist (`specs/sina-loop-workflow.md`). **This
guarantee holds for this pipeline's flat, pinned-model stages (§4's tables,
enforced the same way as `STRICT_REASONING_MODEL`/`STRICT_TASK_MODEL`), which
§8 requires this pipeline to prefer.** It does **not** extend to
`specs/model-delegation-architecture.md`'s standing subagent-based worker
roster if a future stage routes through it instead — that document's own §9
item 1 honestly documents an unclosed fail-open gap (Atomic's unconditional
last-resort fallback to the invoking session's model) that this pipeline's
flat-stage preference in §8 exists specifically to avoid.

Stage-specific assignments for this v2 pipeline (§4 table):

- **Teacher (stage 2) + outer-loop audit (stage 9) + iterate decision (stage
  10):** `openai-codex/gpt-5.6-sol:max` — reasoning-tier work, matching the
  existing "Reasoning / judgment" stage class.
- **`jlens_deep_analysis` (stage 5) — the one stage with a bespoke effort
  tier per Sina:** `anthropic/claude-sonnet-5:xhigh`. This is **not** the same
  configuration as the standing `sonnet5-worker` custom agent
  (`:high`, per `specs/model-delegation-architecture.md` §4.2) or the legacy
  loop's `design_examples`/`local-teacher` pin (also `:high`,
  `STRICT_TASK_MODEL`). `:xhigh` is one tier above `:high` and one tier below
  `:max` (`docs/subagents.md`'s order: `off, minimal, low, medium, high,
  xhigh, max`) — Sina's explicit choice for this specific stage because it is
  the pipeline's "bread and butter," not a general Sonnet-5 policy change.
- **`design_examples_v2` (stage 6):** `anthropic/claude-sonnet-5:high` — same
  effort tier as the legacy loop's `design_examples`/`STRICT_TASK_MODEL`,
  reused because this stage inherits that stage's "task-involved,
  file-and-tool-heavy" role (task execution class), just against a different
  input (J-Space reports instead of teacher/gap text).
- **`first_order_comparison` (stage 4):** **not explicitly assigned by Sina's
  own description of the pipeline.** Proposed here, by analogy to the
  existing routing table's "Reasoning / judgment" class (this stage is a
  per-item correctness/logic verdict against ground truth, structurally the
  same kind of work as the legacy loop's `diagnose_gap`/`judge`):
  `openai-codex/gpt-5.6-sol:max`. **Flagged, not confirmed:** this
  assignment should be confirmed with Sina before the build pass that
  implements stage 4, rather than treated as settled by this document.
- **`battery`/finalization (stage 1) and `student_pass`/`train`/`after_pass`'s
  generation steps:** no LLM — mechanical tooling / Modal, per §5 and §7.
- **`designer_audit` (stage 9):** `openai-codex/gpt-5.6-sol:max`, per Sina's
  explicit "Reasoning-tier work → Sol `:max`."

The four standing `.atomic/agents/` custom agents (`so-orchestrator`,
`terra-worker`, `sonnet5-worker`, `opus-worker`) remain available, standing,
project-wide infrastructure (`specs/model-delegation-architecture.md` §6) —
but see §8 below: this pipeline's own stages should prefer **flat,
pinned-model workflow chain stages** over routing through that nested
subagent architecture, until the Atomic 0.9.9 fanout bug is fixed.

## 4. The v2 pipeline — one inner-loop iteration + the outer loop

State directory convention unchanged from the legacy loop: everything under
`pilot/iter<N>/`; stages pass **paths**, never inline large payloads (§8).


### 4.0 One-time precondition — lens calibration (fail-closed gate before any Stage 5 run)

Runs once, before iteration 1's Stage 5 (and re-checked, not re-run, before
every subsequent Stage 5/Stage 8 invocation): the 6 bundled lens-quality
eval sets — `jacobian-lens/data/evaluations/lens-eval-{association,multihop,
multilingual,order-ops,poetry,typo}.json` (**correction to §6.4's earlier
reference, which named a nonexistent `{association,...}.json` glob missing
the actual `lens-eval-` filename prefix**) — are run against `jspace/lens.pt`,
producing pass@k-by-layer characterization.

**Required artifact:** `jspace/lens-quality-report.json` (exact schema a
build-time decision, not fixed by this document) — must exist before Stage 5
or Stage 8 may run.

**Fail-closed gate (fixes the earlier "once run"/"should"/"before fully
trusted" wording, which allowed analysis to proceed without calibration):**
Stage 5 (`jlens_deep_analysis`) and Stage 8's rerun of it MUST refuse to
run — not merely warn — if `jspace/lens-quality-report.json` does not exist.
This is a hard precondition, not a recommendation.

**This document does not run that validation or create that artifact.**
Building the eval-set runner and writing the report remains future
build/execution work (§9), same non-authorization as before; only the
*gate* — that Stage 5/8 must fail closed without it — is pinned here as a
hard requirement rather than deferred wording.

### 4.1 Inner loop (one iteration)

| # | Stage | Model | Reads | Writes |
|---|---|---|---|---|
| 1 | **battery** | none — mechanical finalization tool (§5; **not built by this spec-rewrite pass**) | `research/stage0/stage0-probe-battery.machine-draft.jsonl` (512 base items) + `stage0-probe-instances.machine-draft.jsonl` (1,536 instances) | (once the tool exists and runs) `research/stage0-probe-battery.jsonl` (frozen content) + `research/stage0-probe-battery.manifest.json` (the training-gate manifest: revision hash, per-item/per-domain/overall SHA-256, finalization timestamp) |
| 2 | **teacher_pass** *(once per battery revision)* | `openai-codex/gpt-5.6-sol:max` (default teacher; configurable, never Fable, never Copilot) | frozen battery + its revision hash | `research/stage0/teacher-cache/<battery_revision_hash>.json` — cached source-of-truth answers, one entry per prompt instance (1,536 answers). Never re-asked while the battery revision is unchanged; a new revision hash invalidates the cache. |
| 3 | **student_pass** | none — Modal generate (`modal_sft_pilot2.py`/successor, greedy/deterministic per existing conventions) | `prev_checkpoint` + the frozen battery | `pilot/iter<N>/student.json` |
| 4 | **first_order_comparison** | `openai-codex/gpt-5.6-sol:max` (proposed, **unconfirmed** — see §3) | teacher cache + `student.json` | `pilot/iter<N>/verdicts.json` — per-item `right`/`wrong`/`half-right` against the cached teacher answer, with an explicit note on whether the *logic* (not just the final token) was performed correctly, since these are reasoning-curated questions, not fact lookups |
| 5 | **jlens_deep_analysis** *(THE core stage — "bread and butter")* | `anthropic/claude-sonnet-5:xhigh` | `student.json` + `verdicts.json` + the battery's per-item `annotations`/`decontamination` blocks + `jspace/lens-quality-report.json` (§4.0 — hard precondition, stage refuses to run without it) + prior iterations' `pilot/prompt_lessons.md` (if any) + the per-item activation artifact `pilot/iter<N>/jspace-activations/<item_id>.json` produced against the current student checkpoint over the battery (§6.8 — an extended `modal_jspace.py`/successor contract, a real, newly-authorized per-iteration cost, not implemented by this document) | one **J-Space report** file per item, `pilot/iter<N>/jspace-reports/<item_id>.md` (both right- and wrong-answer items get a report — see §6.5), plus `pilot/iter<N>/jspace-synthesis.md` (iteration-level synthesis across all items) |
| 6 | **design_examples_v2** | `anthropic/claude-sonnet-5:high` | `jspace-reports/*.md` + `jspace-synthesis.md` + `verdicts.json` + the frozen battery's `decontamination` blocks (entity/template families it must not reuse, §5.2) + prior iteration's `pilot/iter<N-1>/designer-audit.md` (if any, §5.2) + prior iterations' `pilot/prompt_lessons.md` (if any) + all prior iterations' `train_examples_v2.jsonl` to date (§5.6's cumulative policy) | `pilot/iter<N>/train_examples_v2.jsonl` (designed input/output training examples targeting the diagnosed internal gaps) + a refreshed `research/stage1-source-audit.manifest.json` (repurposed — see §5.2) |
| 7 | **train** | none — Modal full-FT | frozen `base` + the cumulative union of every iteration's `train_examples_v2.jsonl` to date (§5.6) + existing rehearsal slices (unless §5.3 changes this) + both audit manifests present (§5, including §5.2.1's hash-binding check against the *current* iteration's file) | `sft_iter<N>` checkpoint (retrain-from-frozen-base policy, unchanged) |
| 8 | **after_pass** | re-runs stages 3–5's model assignments | `sft_iter<N>` + the **same** battery (teacher answers stay cached — not re-asked) | `pilot/iter<N>/student_after.json`, `pilot/iter<N>/verdicts_after.json`, `pilot/iter<N>/jspace-reports-after/<item_id>.md`, `pilot/iter<N>/jspace-synthesis-after.md`, and `pilot/iter<N>/before_after_comparison.md` (per-item: did the designed examples move what they were supposed to move, per §6's evidence/falsifier discipline) |

### 4.2 Outer loop (meta — runs on top of the inner loop, once per iteration)

| # | Stage | Model | Reads | Writes |
|---|---|---|---|---|
| 9 | **designer_audit** | `openai-codex/gpt-5.6-sol:max` | `before_after_comparison.md` + `train_examples_v2.jsonl` + prior iterations' `pilot/prompt_lessons.md` | `pilot/iter<N>/designer-audit.md` (which examples failed to move the J-Space and why, what the prompt-engineering missed) + an appended entry in `pilot/prompt_lessons.md` (carried forward into the next iteration's stage 5/6 prompts — "a loop on top of a loop") |
| 10 | **iterate / decide_next-equivalent** | `openai-codex/gpt-5.6-sol:max` (short reasoning stage, mirrors the legacy loop's `decide_next`) | `designer-audit.md` + `pilot/iteration-criteria.json` (§5.5 — frozen once, before iteration 1, never adjusted iteration-to-iteration) | appends an `## Iterate verdict` section to `pilot/loop_log.md`, computed the same fail-closed way the legacy loop's guardrail verdict is (never self-certified by the stage that produced the readout — §5.5) |

## 5. Training-gate rework

Two manifest files currently gate the legacy loop's `train_checkpoint`
(`workflow/src/workflows/sina-gpt-loop/codex.ts`'s `requireAuditManifests`,
unmodified by this document). This v2 spec re-scopes both, per the source
doc's instruction not to leave a dangling gate nobody can satisfy.

### 5.1 Gate A — `research/stage0-probe-battery.manifest.json` (Stage 0 / battery freeze)

**Precondition change (this is the core of the rework):** was "Sina has
personally and substantively rewritten every item's entities, wording, and
values"; is now **"the mechanical finalization tool has run against the
current machine-draft battery and passed."** Concretely, mechanical
finalization means:

1. Re-run full deterministic validation (`validate_stage0.py`-equivalent:
   exact IDs/counts, required-field/type checks, the changed-vs-preserved
   answer contract, no exact-duplicate prompts, provenance consistency).
2. Re-run decontamination/novelty checks (family-level decontamination
   fields, `classic_benchmark_derivative: false`, near-duplicate heuristic
   flags reviewed).
3. Update provenance fields to a new **machine-final** status (not
   `machine_draft_pending_sina_rewrite`/`pending` — a new, explicitly
   machine-attested status; the exact enum value is a build-time decision,
   not fixed by this document).
4. Write the frozen manifest + hashes — `research/stage0-probe-battery.jsonl`
   (frozen content) and `research/stage0-probe-battery.manifest.json` (the
   revision hash + per-item/per-domain/overall SHA-256s the rest of this
   pipeline keys its teacher-cache and revisioning off of).
5. **Hard-refuse if any base item's `provenance.so_review` is `needs_repair`.**
   A direct parse of the current machine-draft battery (2026-07-21) finds
   80/512 base items still carry `so_review: needs_repair`
   (`research/stage0/human-review/index.md`'s "Known outstanding item"
   section) — the finalization tool must not silently freeze these as-is; it
   must hard-refuse (or exclude/flag them and refuse a partial freeze, a
   build-time choice) exactly as `validate_stage0.py`'s existing hard
   invariants do for provenance status.
6. **Novelty/decontamination checks are not yet a solved check — define what
   replaces the human-review disposition.** `research/stage0/README.md` and
   `validate_stage0.py` are honest that decontamination fields are
   self-declared metadata and that semantic near-duplicates are only a
   token-Jaccard *heuristic flag for human review* — not a solved automatic
   check (§2.1's corrected table entry above). Because no human reviews these
   flags under this humanless pipeline, the finalization tool must define an
   explicit disposition for any item still carrying an unresolved
   near-duplicate or exhaustive-CoT-marker warning (e.g. auto-reject, or
   require the flag to be empty before finalization) — carrying the warning
   forward into a machine-final status with no defined disposition would be
   overclaiming novelty/decontamination is "already enforced."

**This manifest still does not exist and must not be created by this
spec-rewrite pass or by any other documentation-only pass.** It is created
only when the finalization tool described above is actually built and run —
future work, explicitly out of scope here.

**Implementation constraint carried forward from the source doc, load-bearing
for whoever builds the tool:** `validate_stage0.py` currently hard-refuses
any object whose `provenance.status` is not exactly
`machine_draft_pending_sina_rewrite`, or whose `provenance.sina_rewrite_status`
is not exactly `pending` (this is a "Hard invariant" per
`research/stage0/README.md`, unrelaxable by any CLI flag). The finalization
tool's build task must update **the validator's accepted-status enum and
`probe.schema.json`'s provenance enums together, in the same change** — the
finalization tool's own output (a machine-final status) would otherwise
immediately fail the very validator it depends on. This document does not
make that change; it only records the constraint for the build pass that
will.

**Ordering, reconciled with `specs/model-delegation-architecture.md` §7
(closes the ownership/order conflict):** that document's step 4 (mechanical
finalization) and step 5 (promote) operate at the *individual draft* level —
SO approves a draft (step 3), mechanical finalization re-stamps that single
draft's provenance (step 4), then it is promoted byte-for-byte to its
canonical per-domain machine-draft path (step 5, §4.5's draft-then-promote
gate). This section's Gate A finalization is a **separate, later,
battery-level** step: it runs only after all per-domain drafts have already
been promoted and assembled into the 512-item
`stage0-probe-battery.machine-draft.jsonl` that this pipeline's Stage 1
reads, and it is what writes the *ultimate* frozen
`research/stage0-probe-battery.jsonl` + manifest — there is no additional
worker-promotion step after it. "Mechanical finalization" thus names two
related but distinct operations at two different levels (per-draft in the
delegation architecture, per-battery here); both re-stamp provenance and
re-validate, neither rewrites item content, and this document's version is
the one that actually produces the frozen training-gate manifest.

### 5.2 Gate B — `research/stage1-source-audit.manifest.json` (re-scoped, not left dangling)

The original Stage 1 purpose — manually inspect ≥200 records per candidate
*dataset source*, manifest provenance/license/strata before any HF corpus is
admitted — no longer applies to this loop: v2 replaces dataset sourcing with
**agent-designed training examples derived from J-Space reports** (stage 6,
`design_examples_v2`). There is no external dataset source to audit per
iteration; there is a designed-examples batch to audit instead.

**Re-scope decision (made in this pass, per the source doc's instruction to
decide rather than leave it ambiguous): repurpose the same manifest path as a
per-iteration designed-examples audit artifact**, produced by stage 6 itself
and informed by the outer loop's findings from the prior iteration:

- Stage 6 (`design_examples_v2`) writes/refreshes
  `research/stage1-source-audit.manifest.json` each iteration, self-certifying
  the batch of examples it just designed against an admission/rejection-rubric
  equivalent: family-level decontamination consistency with the Stage 0
  battery's entity/template families (no designed example reuses probe
  entities or templates — this is what makes the after-pass measurement on
  the *same* battery still valid), no exhaustive-visible-CoT markers
  (reusing the legacy loop's deterministic word-count/step-marker check
  discipline), and non-benchmark-derivative novelty.
- Starting with iteration 2, the manifest also records whether — and how —
  this iteration's designed examples incorporated the *previous* iteration's
  `designer-audit.md` findings (stage 9's outer-loop audit), or explicitly
  states why not. This is the "designed-examples audit artifact from the
  outer loop" the source doc names: the outer loop's findings feed forward
  into the artifact that gates the *next* iteration's training, since stage 9
  runs after stage 7's training for the *same* iteration and cannot gate its
  own iteration's training retroactively.
- Iteration 1 has no prior `designer-audit.md` to incorporate. **Correction
  (this pass) — closes the "self-certification alone" gap:** iteration 1 does
  **not** satisfy Gate B via self-certification checks alone. It must also
  satisfy §5.2.1's hash-binding requirement and §5.2.2's independent
  mechanical check below — the same two requirements every iteration must
  meet, whether or not a prior `designer-audit.md` exists. The absence of an
  outer-loop audit for iteration 1 is a reason Gate B needs a check
  independent of the designer in the first place, not a reason to relax it
  for iteration 1 specifically.

**This is a documentation-level re-scope decision, not an implementation.**
The exact manifest schema, the new machine-final provenance enum value
(§5.1), and the bootstrap behavior for iteration 1 are build-time work for
whoever implements this pipeline; this document commits to the *shape* of
the gate so the build pass has a concrete contract, per this project's
established convention for planned-but-unbuilt artifacts (compare
`specs/j-space-reasoning-objective.md` §10.1's `jspace_readout.json` sketch).

### 5.2.1 Anti-staleness hash binding (hard requirement, not deferred to build time)

The manifest **must** include `examples_sha256`, the exact SHA-256 of
`pilot/iter<N>/train_examples_v2.jsonl`'s byte content for the iteration it
gates. Stage 7 (`train`) **must** recompute this hash from the file it is
about to train on and refuse to train if it does not match the manifest's
recorded value. This closes the gap where a stale manifest (produced for a
different or earlier version of the examples file) could otherwise pass
Gate B for training data it never actually certified.

### 5.2.2 Gate B is not self-certification alone (hard requirement, not deferred to build time)

`design_examples_v2` producing its own audit manifest is **not**, by itself,
an outer-loop audit or an explicit replacement independent of the designer.
In addition to stage 6's self-certification, Gate B requires an
**independent deterministic mechanical check** — a
`validate_stage1_examples.py`-equivalent (analogous to `validate_stage0.py`,
zero-dependency, deterministic, run as a separate process from the agent
that authored the examples) that re-verifies, without trusting stage 6's own
narrative claims: family-level decontamination disjointness from the Stage 0
battery's entity/template families, absence of exhaustive-visible-CoT
markers, and prompt-level near-duplicate checks against both the battery and
prior iterations' designed examples. The manifest is not considered passing
until this independent check also passes. **Building this checker is future
work, not performed by this document** (§9) — but the requirement that
Gate B cannot rest on stage 6's self-certification alone, for iteration 1 or
any iteration, is pinned here rather than left implicit.

### 5.3 Rehearsal policy

Unchanged: retrain-from-frozen-base each iteration, on the designed examples
plus the existing rehearsal policy (`history`, `grill`, `decomp` slices baked
into `modal_sft_loop.py`), unless a future spec revision decides otherwise.
This document does not change rehearsal composition.

### 5.4 Promotion discipline (preserved, not loosened)

The legacy loop's hard-won correction — a passing guardrail run must never
silently become the de facto promotion criterion, and `currentBest` is never
reassigned until a validated measurement artifact exists
(`specs/j-space-reasoning-objective.md` §10.1, CRITICAL-1) — is **preserved**
in v2, not relaxed by the fact that v2's measurement is now agentic rather
than a fixed script. Stage 10's `iterate` verdict must be computed the same
fail-closed way, from a documented and versioned decision procedure that is
never self-certified by the stage (5, 8, or 9) that produced the evidence it
consumes (§5.5). This document does not authorize an actual promotion
mechanism; it only carries the discipline forward as a requirement for
whoever builds stage 10.

### 5.5 Pre-registered improvement criteria and iteration budget (fixes the dangling §7.4 reference)

Stage 10 needs a concrete artifact to consult, not a cross-reference to a
section that does not exist in this document (an earlier draft referenced
"§7.4" twice; there is no §7.4 here). **Required artifact:**
`pilot/iteration-criteria.json`, written **once, before iteration 1**, never
adjusted iteration-to-iteration, containing:

1. The frozen thresholds Stage 10 applies — reusing
   `specs/j-space-reasoning-objective.md` §8.1's pre-registered decision rule
   (macro `IR@10` ≥5 points, intervention selectivity vs.
   irrelevant-invariance ratio, causal-swap-vs-matched-random-swap margin,
   3-seed/fixed-refit replication, accuracy/canary non-regression) mapped
   into this pipeline's agentic-evidence terms per §6–§7 above.
2. The iteration budget `N` (a concrete integer — a build-time decision, not
   fixed by this document).
3. The concrete mapping from `specs/j-space-reasoning-objective.md` §8.1 to
   this pipeline's `## Iterate verdict` computation.

**This artifact must be written by a process other than Stage 10 itself** —
a human-authored file or a separate deterministic script — so Stage 10's
verdict is never self-certified by the stage (5, 8, or 9) that produced the
evidence it consumes, per §5.4's promotion discipline. **This document does
not create `pilot/iteration-criteria.json`, freeze actual threshold values,
or set `N`** — that remains future build/execution work (§9); this section
only pins the artifact's required path and contents so Stage 10 has
something concrete to read instead of a nonexistent cross-reference.

### 5.6 Cumulative training-data policy (closes the "earlier learned changes discarded" gap)

Each iteration retrains from the frozen `base` checkpoint (§5.3, unchanged),
but **the training data is cumulative, not iteration-N-only**: Stage 7
(`train`) trains on the union of every iteration's `train_examples_v2.jsonl`
produced *to date* (deduplicated against exact-prompt repeats), not solely
the current iteration's file. This is a decision this pass makes explicitly,
per the instruction not to leave a gap where earlier diagnosed-and-designed
examples are silently discarded on the next retrain. Consequences pinned
here:

- Stage 6 (`design_examples_v2`) must read all prior iterations'
  `train_examples_v2.jsonl` (added to its Reads contract in §4.1's table) so
  it does not re-design examples targeting a gap an earlier iteration's
  examples already cover.
- Stage 7's Reads contract (§4.1's table) is the cumulative union, not the
  single current-iteration file.
- This does not change the existing rehearsal policy (`history`, `grill`,
  `decomp` slices, §5.3) or Gate B's per-iteration hash-binding (§5.2.1),
  which still binds to the *current* iteration's own file specifically.

## 6. Rigor requirements for `jlens_deep_analysis` (stage 5)

This is the section the source doc calls out explicitly: these requirements
are what make the loop's J-Space reports "unmistakable proof" rather than
vibes, carried forward from the confab study (`jspace/confab/verdict.md`) and
the falsification framework (`specs/j-space-reasoning-objective.md` §7–8,
`research/j-space-curriculum-landscape.md` §9). Every J-Space report the
agent writes must satisfy all of §6.1–§6.7; a report that skips one is
incomplete, not merely informal.

### 6.1 Ground every claim in raw full-vocabulary ranks

Never eyeball top-K tokens as the basis for a claim. Use the full-vocabulary
rank of the specific annotated concept token(s) at the specific (layer,
position) being discussed — the `R(C,l,p)`/`m(C,l,p)` convention already
defined in `research/j-space-curriculum-landscape.md` §9 (`R` = min rank over
a concept set, `m` = max inverse-rank). The confab study is the cautionary
example this requirement exists to prevent: its first-pass regex aggregate
over top-24 tokens reported a misleading 2.9× fabrication signal that a
token-level, rank-aware audit later showed was mostly generic noise
(`isn't`/`doesn't` contractions, the hype adjective "fantastic" matching an
`aren't` stem). Every quantitative claim in a J-Space report must cite the
actual rank, not "it appeared in the top few."

### 6.2 Use the battery's built-in three-variant matched controls

Every base item ships with exactly three instances — `base`,
`relevant_intervention`, `irrelevant_paraphrase` (the existing
`probe.schema.json` contract). The agent must read all three for an item,
not just the one the model got right or wrong, and report:

- **Intervention selectivity** — does the relevant intervention's annotated
  new concept become more reachable, and the old concept less reachable,
  relative to the base, at fixed pre-answer positions/layers? (The `S` metric
  already defined in `research/j-space-curriculum-landscape.md` §9.1 item 3.)
- **Irrelevant-invariance** — does the irrelevant paraphrase leave the
  relevant concept's reachability essentially unchanged, unlike the relevant
  intervention?

**Intervention selectivity vs. paraphrase invariance is the primary
mimicry-vs-reasoning discriminator in this pipeline.** A model that reads as
"reasoning" but shows equal J-Space movement on both relevant and irrelevant
edits is pattern-matching on surface change, not tracking meaning — the same
logic the confab study used to distinguish "the model actually flags
fictional entities" (selective) from "`fictional` also fires on legitimate
literature questions" (a real confound the study documented rather than
hid).

### 6.3 Pre-registered annotations are the reference frame, not a post-hoc rationalization

Each item's `annotations` block (`intermediate_concepts`,
`viable_alternatives`, `invariants`, `foil_concepts`, `expected_relations`,
`uncertainty_expected`, `observation_modes`) was recorded **before** any
model activation was read — this is already true of the existing battery and
must remain true of anything added to it. The analysis agent must read these
annotations first and use them as the fixed target the readout is checked
against; it must not invent a post-hoc concept set that happens to fit
whatever the readout shows. If a readout surfaces something genuinely
outside the pre-registered concept set, the report must say so explicitly as
an unanticipated finding, not silently fold it into the pre-registered
frame.

### 6.4 The layer band is explored, never hardcoded

`L24–33` is **not** a fixed script parameter for this stage. It is an
unvalidated first-look estimate from 4 prompts
(`jspace/README.md`; see also the demotion recorded in
`specs/j-space-reasoning-objective.md`'s 2026-07-21 amendment) — the confab
study separately read L18–34. The agent must explore *where* the relevant
information is represented for each item, not assume a band.

**Lens calibration is a fail-closed precondition of Stage 5, not optional
framing (§4.0).** The 6 bundled lens-quality eval sets — the actual
filenames are `jacobian-lens/data/evaluations/lens-eval-{association,
multihop,multilingual,order-ops,poetry,typo}.json` (**correction: an earlier
version of this section named a nonexistent `{association,...}.json` glob
missing the `lens-eval-` filename prefix**) — must be run against
`jspace/lens.pt` to characterize what the lens is actually good at, by
layer, producing `jspace/lens-quality-report.json`. Per §4.0, Stage 5 and
Stage 8's rerun of it **must refuse to run** if that report does not exist —
this is a hard gate, not "should be run"/"once run"/"before fully trusted"
framing. **This document does not run that validation or create that
report** (§9) — the gate and the artifact path are pinned here; building the
runner remains future work. Once it exists, its results feed the analysis
agent's prompt as known lens strengths/limits, replacing the unvalidated
hardcoded band with an evidence-based one.

### 6.5 Both right AND wrong answers get analyzed — dig deep either way

A correct final answer is not evidence the internal reasoning was sound
(it may be trace-imitation or lucky pattern-matching, per
`specs/j-space-reasoning-objective.md` §6/§9); a wrong final answer is not
evidence the internal reasoning was absent (the confab study's f4/f5 cases
show confident, internally-indistinguishable-from-knowing wrongness). Every
item in the battery gets a J-Space report regardless of its
`first_order_comparison` verdict — skipping "already correct" items is
explicitly disallowed.

### 6.6 Every analysis is different — the adaptiveness is a requirement, not a gap to script around

The prompting is the craft, per Sina. A prompt-engineered background agent
(Sonnet 5 `:xhigh`) explores each readout adaptively: where information is
represented, whether the trajectory looks like mimicry/pattern-matching or
higher-order reasoning, what's absent/weak/premature. This document
deliberately does not specify a fixed per-item procedure beyond §6.1–§6.5's
evidentiary bar and §6.7's documentation bar — a fixed script is exactly what
this stage replaces.

### 6.7 Per-item falsifiable evidence documentation (required output shape)

Every J-Space report (`pilot/iter<N>/jspace-reports/<item_id>.md`) must
contain, at minimum:

1. **Evidence** — the specific raw full-vocabulary ranks, layers, and
   positions the claim rests on (§6.1), and the three-variant comparison
   result (§6.2).
2. **Uncertainty** — an explicit acknowledgment of ambiguity or confounds,
   in the style of the confab study's own "entity-shaped, and confounded with
   topic-is-fiction" caveat rather than an unqualified verdict. If the
   reading is genuinely clean, say so and say why it's clean (e.g. "the
   irrelevant-paraphrase control ruled out X").
3. **What would falsify this reading** — an explicit falsifier statement per
   item, in the format of `specs/j-space-reasoning-objective.md` §8.2's
   falsifier table ("Observation that falsifies it"). E.g. "this reading is
   falsified if the same intermediate-concept reachability appears equally
   on the irrelevant paraphrase" or "...if a refit lens on this checkpoint
   disagrees with the fixed lens on the direction of this effect."

`jspace-synthesis.md` (the iteration-level rollup) aggregates these into the
causal/reliability checks already specified in
`specs/j-space-reasoning-objective.md` §7.3/§8 — J-direction swap vs. matched
random-swap controls, natural intervention before activation intervention,
fixed-lens/refit agreement, seed replication — as **inputs the agent
consults and reports against**, not as a fixed scoring script it runs. This
is the reframing the source doc requires: the falsification machinery in
§7–8 of the objective spec still governs; it is now consumed by an agentic
process and the outer loop (stage 9), rather than executed by a rigid
program.

### 6.8 Producing stages/artifacts for the causal/reliability checks (closes the "no producing stage" gap)

§7.3/§8's causal-swap, matched-random-swap, fixed/refit-lens-agreement, and
three-seed-replication criteria are named throughout §6.7 and
`specs/j-space-reasoning-objective.md` §7.3/§8, but naming a criterion is not
the same as specifying what produces the evidence for it. This subsection
pins concrete producing stages/artifacts so the criteria can actually be
consumed and evaluated, closing the gap where Stage 7 produces one checkpoint
and Stage 8 produces one comparison and nothing produces the rest:

- **Seed replication (≥3 seeds).** Stage 3 (`student_pass`) and Stage 8
  (`after_pass`) must each run **three times per iteration**, once per seed,
  writing `pilot/iter<N>/student_seed<k>.json` /
  `pilot/iter<N>/verdicts_seed<k>.json` (before) and
  `pilot/iter<N>/student_after_seed<k>.json` /
  `pilot/iter<N>/verdicts_after_seed<k>.json` (after), `k ∈ {0,1,2}`. Stage 5
  and its Stage 8 rerun produce a J-Space report set per seed. Stage 9
  (`designer_audit`) must explicitly report cross-seed agreement/disagreement
  in `designer-audit.md`, and Stage 10 must treat seed replication as an
  actual input it reads from that artifact, not a criterion it merely names.
- **Causal J-direction swap vs. matched-random-swap, and fixed/refit lens
  agreement.** These require raw per-item activation data beyond what
  `modal_jspace.py` currently exposes (it fixes the checkpoint, prompt set,
  and layer spread, and stores only each position's top-8 decoded tokens —
  see §8's implementation-constraints note). The required producing artifact
  is `pilot/iter<N>/jspace-activations/<item_id>.json`, containing, per
  explored (layer, position) and per instance (`base`,
  `relevant_intervention`, `irrelevant_paraphrase`): full-vocabulary ranks for
  the item's annotated concept tokens (not just top-8), both the fixed
  (`jspace/lens.pt`) and a freshly refit-on-checkpoint lens readout, and
  sufficient raw activation access for the analysis agent to construct the
  J-direction-swap and matched-random-swap comparison itself. **Building an
  extended `modal_jspace.py`/successor that produces this per-item artifact
  is required future work, not performed by this document** (§9) — this
  subsection pins the artifact's required contents so that build pass has a
  concrete target, and so Stage 5's report-level requirements in §6.1–§6.2
  and §6.7 have something to actually read besides the current tool's top-8
  token dump.
- Stage 5's report (§6.7 item 3, the falsifier statement) and
  `jspace-synthesis.md` (§6.7's closing paragraph) are where these inputs get
  *consumed and reported against*, per the agentic reframing in §7 — they are
  not re-implemented as a separate fixed scoring script.

## 7. What is preserved from the existing framework

- **Falsification machinery** (`specs/j-space-reasoning-objective.md` §7–8:
  intervention selectivity, irrelevant-invariance, causal swap controls,
  fixed/refit lens agreement, seeds) is reframed as inputs/criteria consumed
  by stage 5's agentic analysis and stage 9's outer-loop audit — not a fixed
  scoring script — but the rigor bar itself (§6 above) is not lowered. This
  is what keeps the loop's evidence "unmistakable proof" rather than vibes.
- **Lens calibration is a fail-closed precondition, not just "still
  matters"** (§4.0, §6.4): Stage 5/8 must refuse to run without
  `jspace/lens-quality-report.json` — the 6 bundled lens-quality eval sets
  (`jacobian-lens/data/evaluations/lens-eval-*.json`) must be run against
  `jspace/lens.pt` to produce it — a pending, never-run validation, not
  performed by this document.
- **Model roster + ranking** (§3): Sol > Opus 4.8 > {Sonnet 5 ≈ Terra}. No
  Fable 5 anywhere. Never Copilot.
  `specs/model-delegation-architecture.md` remains standing infra, minus its
  Stage 0 human-rewrite step (§7 step 4, amended by this document — see
  that spec's own inline correction).
- **Retrain from frozen base** each iteration (§5.3, unchanged policy).
- **Training-gate mechanics stay** (train blocked until the frozen battery
  manifest exists) — only the *precondition* changes, from "Sina rewrite" to
  "mechanical finalization tool has run and passed" (§5.1), and the old
  Stage 1 gate is explicitly re-scoped rather than left dangling (§5.2).
- **Promotion discipline** (§5.4): guardrail-only evidence never silently
  becomes the promotion criterion; `currentBest` is never reassigned without
  a validated measurement artifact and a documented, non-self-certifying
  decision procedure.

## 8. Implementation constraints for the later build pass (noted here, not resolved here)

- **Prefer flat workflow chain stages with pinned models over nested
  subagent fanout, for now.** The installed `@bastani/atomic` 0.9.9
  fanout-child double-registration bug is still open
  (`Tool "subagent" conflicts with fanout-child.ts` — the exact failure mode
  that stalled the `psychological_social`/`ambiguity` domains during Stage 0
  construction, per `research/stage0/validation/stage0-validation.md`), and
  the `extensions:` workaround is currently absent from the delegation
  agents (`.atomic/agents/*.md`). Until the bug is fixed or the workaround is
  restored, this pipeline's stages should use the same pattern that worked
  all session for the legacy loop and for Stage 0 recovery: flat
  `ctx.stage(...)`-style stages with a pinned model, not `so-orchestrator`
  fanning out to workers mid-stage.
- **Large artifacts are files passed by path, never inlined into prompts.**
  J-Space reports, the teacher cache, and battery/instance JSONLs are read
  via "Read the file at `<path>`…" instructions, matching the legacy loop's
  existing convention (`specs/sina-loop-workflow.md` "State / data flow") —
  this is a direct lesson from the Stage 0 run's context-overflow failures
  during multi-worker drafting.
- **Modal J-lens application is now authorized as a per-iteration cost, not
  a one-off — and the current tool's output shape is insufficient (§6.8).**
  `modal_jspace.py` currently runs as a one-off, first-look analysis
  (`jspace/README.md`): it fixes the checkpoint, prompt set, and layer
  spread, and stores only each position's top-8 decoded tokens — it has no
  per-battery-item, full-vocabulary-rank, fixed-and-refit-lens artifact.
  Stage 5 (and stage 8's after-pass rerun of it) requires running an
  **extended** J-lens apply path against the *current* student checkpoint
  every iteration, producing the `jspace-activations/<item_id>.json`
  contract defined in §6.8 — a real cost/authorization change versus today,
  which this document explicitly authorizes as part of the v2 stage design.
  **This document does not itself run any such job, and does not build the
  extended producer.** Building the integration, wiring the cost controls,
  and running it for real are future build/execution work.

## 9. Explicit non-authorizations (restated, load-bearing)

This document is a spec-rewrite pass. It does **not**:

- create `research/stage0-probe-battery.manifest.json` (§5.1) — that manifest
  remains absent until the mechanical finalization tool is built and run;
- modify `research/stage0/validate_stage0.py`, `research/stage0/finalize_package.py`,
  `research/stage0/promote_drafts.py`, or any other code;
- modify `workflow/src/workflows/sina-gpt-loop/{codex.ts,helpers.ts}` — the
  legacy loop's executable model routing is unchanged (see
  `specs/sina-loop-workflow.md`'s supersession banner: it is superseded as
  *the* pipeline for J-Space work, not deleted or altered);
- run any training, Modal, teacher, or lens job. §5's finalization tool, §6.4's
  lens-quality eval run, and §8's per-iteration `modal_jspace.py` integration
  are all future build/execution work this document authorizes in principle
  and performs in no part.
- create `jspace/lens-quality-report.json` (§4.0),
  `pilot/iter<N>/jspace-activations/<item_id>.json` (§6.8), the
  `validate_stage1_examples.py`-equivalent independent checker (§5.2.2), or
  `pilot/iteration-criteria.json` (§5.5) — all are pinned as required
  artifacts/contracts for a future build pass; none are created or run by
  this documentation-only pass.

## References

- Source intent: [`.atomic-context/sina-loop-v2-source.md`](../.atomic-context/sina-loop-v2-source.md)
- Governing objective (amended 2026-07-21 to point here): [`specs/j-space-reasoning-objective.md`](j-space-reasoning-objective.md)
- Model delegation architecture (amended 2026-07-21, §7 step 4): [`specs/model-delegation-architecture.md`](model-delegation-architecture.md)
- Legacy identity/knowledge guardrail pilot (preserved, superseded as the primary pipeline): [`specs/sina-loop-workflow.md`](sina-loop-workflow.md), `workflow/README.md`
- Stage 0 machine-draft infrastructure: [`research/stage0/README.md`](../research/stage0/README.md), [`research/stage0/human-review/index.md`](../research/stage0/human-review/index.md), `research/stage0/validate_stage0.py`, `research/stage0/probe.schema.json`
- Stage 0 validation state (512/512 base items, 1,536/1,536 instances, PASS): [`research/stage0/validation/stage0-validation.md`](../research/stage0/validation/stage0-validation.md)
- Falsifiable J-Space measurement definitions (§9): [`research/j-space-curriculum-landscape.md`](../research/j-space-curriculum-landscape.md) §8–§9
- Confabulation rigor precedent (raw full-vocab ranks, matched pairs, honest confounds): [`jspace/confab/verdict.md`](../jspace/confab/verdict.md)
- First-look J-lens readouts, unvalidated L24–33 band: [`jspace/README.md`](../jspace/README.md)
- Lens-quality eval sets (never run against `jspace/lens.pt`): `jacobian-lens/data/evaluations/*.json`
- J-lens Modal apply path: `modal_jspace.py`
