# J-Space curriculum landscape

**Research snapshot:** July 2026  
**Status:** research-only; no corpus selected and no training authorized

> This review used papers, upstream repositories, Hugging Face dataset cards, and
> streamed metadata/first-row APIs. It did **not** download a full large dataset,
> launch Modal, train a checkpoint, or modify either workflow/spec.

## Executive findings

1. **[Inference] Sina most likely remembers a cluster of closely related
   Transformer Circuits articles, not one result that says behavior can be forced
   by making neurons axis-aligned.** The strongest candidate is *Toy Models of
   Superposition*; the exact “features align with basis dimensions because of
   activation functions” wording is in the companion essay *Mechanistic
   Interpretability, Variables, and the Importance of Interpretable Bases*.
   *Privileged Bases in the Transformer Residual Stream* is a distinct candidate
   if the memory involved residual-stream coordinates or Adam.
2. **[Evidence] Superposition explains a representational capacity trade-off:**
   sparse features can be packed into non-orthogonal directions, producing
   interference and polysemantic neurons. It does not provide a theorem or a
   training recipe that uniquely determines a model’s algorithm, values, or
   behavior.
3. **[Evidence] Ordinary SFT—whether the target is a long rationale or a one-token
   answer—directly constrains output likelihood.** It changes hidden states through
   backpropagation, but it does not identify a desired hidden trajectory. A short
   target avoids making verbose trace imitation the dominant loss; it does not add
   compute or guarantee latent reasoning.
4. **[Evidence] Methods that more directly address silent computation exist, but
   they are materially different from answer-only SFT.** Pause-token training,
   Quiet-STaR, implicit-CoT distillation/internalization, Coconut, CCoT, CODI, and
   recurrent-depth models alter the forward computation, training curriculum, or
   hidden-state loss. Their strongest results remain concentrated in math,
   synthetic logic, and commonsense QA, and recent causal work warns that
   decodable latent patterns are not by themselves mechanisms.
5. **[Inference] There is no turnkey “humanistic latent-reasoning” post-training
   corpus.** There are good components—CICERO, SocialIQA, ARCT, FairytaleQA,
   QuALITY, FOLIO, ASDiv, AmbigQA, Moral Stories—but important gaps remain in
   pluralistic reflective judgment, genuinely interpretive literature, and
   permissively licensed counterfactual/numeracy training data.
6. **[Project hypothesis] The right first experiment is not a large curriculum
   run.** It is a matched, multi-seed target-format pilot with a held-out causal
   probe battery and pre-registered J-Space metrics. If concise SFT improves only
   answer accuracy or answer-token confidence while intermediate, alternative,
   and intervention-sensitive J-Space measures stay flat, the project hypothesis
   is falsified for that treatment.

---

## 1. Epistemic and repository boundaries

### 1.1 Labels used in this review

- **[Evidence]** A result directly reported by a cited paper, dataset card, or this
  repository.
- **[Inference]** A synthesis that follows from evidence but was not itself tested
  by the cited source.
- **[Project hypothesis]** A falsifiable claim proposed for Sina’s model.

These labels matter because “latent reasoning,” “internalization,” and “J-Space”
are often used more strongly than their measurements permit.

### 1.2 What this repository’s J-Space readout is—and is not

**[Evidence]** The local implementation computes

```text
lens_l(h) = unembed(J_l @ h),   J_l = E[∂h_final / ∂h_l]
```

and describes its output as what an activation is *disposed to make the model
say* ([local Jacobian-lens README](../jacobian-lens/README.md); [primary Jacobian
lens paper](https://transformer-circuits.pub/2026/workspace/index.html)). The
current lens was fitted on 200 FineWeb-Edu sequences of 128 tokens, has source
layers 0–34 at `d_model=2048`, and cost about 42.6 minutes
([fit metadata](../jspace/fit_meta.json)). The first-look report found a readable
late-middle band around L24–L33, while earlier layers were noisy
([J-Space README](../jspace/README.md)).

It therefore measures a **vocabulary-constrained, average-linearized,
verbalizable projection** of a residual activation. It is not:

- a decomposition of every superposed feature;
- a prompt-specific exact Jacobian;
- a transcript of all attention/MLP computation;
- proof that a decoded token caused the answer;
- proof that an absent token/concept was absent from the model;
- the model’s complete “thought process.”

The local confabulation study is a useful warning. An automated regex initially
reported a 2.9× fabrication signal, but token-level audit found grammatical and
semantic confounds; `fictional` also fired appropriately for *Romeo and Juliet*,
and confidently wrong factual answers carried no useful uncertainty signal
([confabulation verdict](../jspace/confab/verdict.md)). J-Space evaluation must
therefore use matched controls, pre-declared concept sets, raw full-vocabulary
ranks, and interventions—not post-hoc readings of attractive top tokens.

### 1.3 Design tension with the two existing workflow specs

**[Evidence]** The older technical spec makes analyst-judged teacher-gap closure
primary and explicitly keeps J-Space diagnostic-only
([2026-07-13 spec](../specs/2026-07-13-sina-gpt-training-loop.md)). The executable
workflow spec focuses on identity/general knowledge, output judging, and canary
checks; it does not implement a latent-computation treatment or a primary J-Space
endpoint ([workflow spec](../specs/sina-loop-workflow.md)). The newer source
objective instead prioritizes higher-order internal reasoning over task
completion and visible-trace imitation
([objective source](../.atomic-context/jspace-objective-source.md)).

**[Inference]** This is not a reason to edit the workflow now. It is a reason to
keep the proposed research pilot separate until a treatment and measurement pass
the falsification tests in Section 9.

---

## 2. The likely remembered superposition paper

The candidates should be distinguished rather than collapsed into one claim.

| Likelihood | Candidate | What it actually says | Memory clue that would identify it |
|---|---|---|---|
| **Highest** | [Elhage et al., *Toy Models of Superposition* (2022)](https://transformer-circuits.pub/2022/toy_model/index.html) | Small ReLU models trained on sparse synthetic features can represent more features than dimensions. As sparsity rises, features enter non-orthogonal superposition; geometry shows phase changes and polytope-like arrangements. | Colored feature diagrams, pentagons/polytopes, sparse features, “more features than neurons,” phase changes. |
| **Highest for the exact axis-alignment wording** | [Olah, *Mechanistic Interpretability, Variables, and the Importance of Interpretable Bases* (2022)](https://transformer-circuits.pub/2022/mech-interp-essay/index.html) | Feature directions could be arbitrary, but elementwise activation functions often make a layer’s coordinate basis privileged and encourage features to align with basis dimensions. | A conceptual essay comparing variables, neurons, directions, and privileged bases rather than a benchmark paper. |
| **High if the memory was about residual coordinates** | [*Privileged Bases in the Transformer Residual Stream* (2023)](https://transformer-circuits.pub/2023/privileged-basis/index.html) | Transformer residual streams are theoretically rotation-symmetric, yet trained models show basis-aligned outliers. The article provisionally implicates Adam’s per-coordinate normalization and rules out layer norm and finite precision as the main cause. | Outlier dimensions, kurtosis plots, residual stream, or Adam. |
| **Moderate** | [Bricken et al., *Towards Monosemanticity* (2023)](https://transformer-circuits.pub/2023/monosemantic-features/index.html) and [Templeton et al., *Scaling Monosemanticity* (2024)](https://transformer-circuits.pub/2024/scaling-monosemanticity/index.html) | Sparse autoencoders recover sparse feature directions that can be more interpretable than individual neurons. They do not show that the base model’s features are naturally one-neuron/one-concept or that an SAE feature is the unique causal unit. | “Features, not neurons,” sparse autoencoders, monosemantic features, Claude Sonnet. |
| Lower | [*Superposition, Memorization, and Double Descent* (2023)](https://transformer-circuits.pub/2023/toy-double-descent/index.html) | Extends toy superposition into finite-data/overfitting regimes. | Memorization or double-descent was central to the memory. |

**[Inference]** The most plausible reconstruction is that Sina remembers *Toy
Models of Superposition* together with the companion privileged-basis essay. One
provides the superposition geometry; the other provides the explicit explanation
for why some feature directions align with neurons. That combined memory should
not be upgraded into “the paper proved that training can force a desired behavior
onto an axis.”

---

## 3. What superposition and feature geometry imply

### 3.1 Supported implications

**[Evidence]** In the toy models:

- A model can encode more sparse features than it has representational dimensions.
- Those features become non-orthogonal, so activating one can interfere with
  others; nonlinearities can suppress some of that interference.
- Feature importance, feature sparsity, dimensionality, and correlations affect
  which features receive dedicated dimensions, are represented in superposition,
  or are dropped.
- “Neuron” and “feature” are not synonyms. A neuron is a coordinate in a chosen
  basis; a feature can be a direction spread over many neurons, and one neuron can
  participate in several features.
- Some spaces have a privileged basis because operations such as elementwise
  nonlinearities act coordinate-wise. The residual stream is architecturally
  closer to rotation-symmetric, even though training can break that symmetry.

A compact distinction is:

```text
semantic feature direction ≠ neuron coordinate ≠ J-lens vocabulary direction ≠ behavior
```

### 3.2 Unsupported extrapolations

Superposition does **not** imply that:

1. **A dataset uniquely specifies an internal algorithm.** Cross-entropy permits
   many parameterizations and shortcuts that agree on the observed targets.
2. **Short answers force hidden thought.** They remove supervised output tokens;
   they do not add depth, recurrence, pause positions, or a hidden-state target.
3. **Axis alignment equals intelligence or controllability.** A monosemantic
   coordinate can encode a superficial cue, while a useful reasoning variable can
   remain distributed.
4. **A readable feature is causally used.** Linear decodability can arise for
   information that is present but bypassed. Causal patching/steering and matched
   negative controls are needed.
5. **All desired features can become axis-aligned.** When feature count exceeds
   dimensionality, one-axis-per-feature is mathematically unavailable without
   dropping or compressing features.
6. **J-lens top tokens are the feature basis.** The J-lens transports a full
   residual vector through an average downstream Jacobian and unembeds it. It does
   not perform sparse dictionary recovery.

**[Inference]** Training data can change feature importance, sparsity, and
correlation, so it can change geometry. But “make examples that require
alternatives and causal updates, then verify those structures causally” is a
scientific program; “the geometry will force higher-order intelligence” is not an
established mechanism.

---

## 4. Latent and internal reasoning methods

“Direct” below has a narrow meaning: the method explicitly allocates, recurs over,
or supervises hidden computation. Every form of fine-tuning changes hidden
activations numerically; ordinary SFT is still classified as indirect because its
loss is only on visible output tokens.

| Method | What changes relative to ordinary SFT | What is directly supervised? | Concrete evidence and limits | Relevance to this project |
|---|---|---|---|---|
| **Answer-only or concise SFT** | Nothing architectural: minimize next-token loss on a short target. | Visible answer tokens only. Hidden states receive gradients but have no trajectory target. | It can improve direct response behavior, but Sections 4.1 and 5 show why this does not establish latent reasoning. | Necessary baseline, not a latent-reasoning method. |
| **Visible rationale/CoT SFT** | Adds many autoregressive scratchpad positions before the answer. | Every rationale and answer token. | Scratchpads can make multi-step computation learnable ([Nye et al., 2021](https://arxiv.org/abs/2112.00114)), but the trace can be unfaithful and is itself an imitation target. | Useful as a non-promotable control or source of trusted structured intermediates; should not dominate the curriculum. |
| **Pause tokens** | Adds learned dummy positions; outputs/loss at those positions are ignored, delaying answer extraction. | Output task loss after the pauses; no semantic hidden-state label. | In 1B/130M models, pause pretraining **and** pause fine-tuning improved 8/9 tasks at 1B, including +18% SQuAD EM and +8% CommonsenseQA; adding pauses only at downstream fine-tuning was mixed and hurt GSM8K in one setting ([Goyal et al., ICLR 2024](https://arxiv.org/html/2310.02226)). Their pretraining ran for 200B tokens. | Scientifically clean extra-compute test, but a poor first retrofit to this already-pretrained SmolLM3 unless continued pretraining is budgeted. |
| **Quiet-STaR** | Samples discrete language rationales after every token, mixes predictions with/without a thought, and uses REINFORCE to reward thoughts that improve future-token likelihood. Thoughts are silent to the user but still language tokens. | Future-token likelihood plus policy-gradient reward for sampled rationales; custom start/end thought tokens and mixing head. | Continued pretraining of Mistral-7B reported GSM8K 5.9→10.9 and CommonsenseQA 36.3→47.2 on OpenWebMath; C4 gains were smaller (5.9→8.1 and 36.3→42.6). It has substantial compute overhead and explicitly notes that generated thoughts need not faithfully describe internal processing ([Zelikman et al., 2024](https://ar5iv.labs.arxiv.org/html/2403.09629)). | Closer to “think before every token,” but operationally heavy and still learns discrete rationale strings. Not a first pilot. |
| **Implicit CoT via knowledge distillation (ICoT-KD)** | A CoT teacher supplies hidden states; an emulator predicts selected teacher states vertically across layers; a student consumes them, then the coupled system is optimized. | Explicit hidden-state matching plus final answers. | GPT-2 Medium rose from 2% to 96% on direct 5×5 multiplication; GSM8K used 379k GPT-4-generated augmentations. Explicit CoT still led by a large margin, and the authors flag low transparency and teacher dependence ([Deng et al., 2023](https://ar5iv.labs.arxiv.org/html/2311.01460)). | One of the clearest examples of direct hidden supervision, but its evidence is narrow and its data recipe conflicts with the human-first objective. |
| **Stepwise Internalization (ICoT-SI)** | Start from explicit CoT training and progressively remove CoT tokens from the left while fine-tuning; final inference emits only the answer. | Remaining visible trace/answer tokens at each stage; no explicit state-matching loss. | GPT-2 Small reached 99% on 9×9 multiplication where direct no-CoT failed beyond 4×4; Mistral-7B reached 0.51 on GSM8K without steps versus 0.68 with explicit CoT. Training was unstable and expensive as traces lengthened ([Deng, Choi & Shieber, 2024](https://arxiv.org/html/2405.14838)). | The least invasive second-stage experiment because final inference remains a standard decoder, but it still begins from trusted visible traces and does not prove what was internalized. |
| **Coconut / continuous thought** | During latent mode, feed the previous final hidden state directly as the next input embedding. A curriculum progressively replaces language reasoning steps with continuous steps. | Loss on future visible reasoning/answer tokens; latent positions are loss-masked but differentiable. | GPT-2 GSM8K accuracy was 34.1% versus 16.5% no-CoT. The paper reports stronger planning behavior on ProntoQA/ProsQA, but Coconut did not beat explicit CoT on GSM8K. Crucially, **Coconut without the curriculum did no better than no-CoT** ([Hao et al., 2024/2025](https://arxiv.org/html/2412.06769)). | Strong evidence that answer loss alone is insufficient to discover useful continuous thoughts. Requires a custom forward/inference path and trusted staged supervision. |
| **CCoT** | Autoregressively generates a short variable-length sequence of continuous “contemplation” embeddings trained to approximate selected hidden states from full CoT traces; a decoder conditions on them. | Scaled MSE to gold CoT hidden states plus answer CE. | On GSM8K, 10% and 5% trace-length compression settings gained 9 and 6 accuracy points over no contemplation, respectively; it was tested with LoRA on an off-the-shelf decoder ([Cheng & Van Durme, 2024](https://arxiv.org/html/2412.13171v1)). | More retrofit-friendly than pretraining pause tokens, but remains math-only evidence and imports full CoT states as the target. |
| **CODI** | Joint teacher task learns explicit CoT; student autoregresses continuous thoughts; an L1 loss aligns teacher/student hidden activations across all layers at a designated answer-prompt token. | Explicit CoT CE, answer CE, and direct hidden-activation alignment. | Reported matching explicit CoT on GPT-2-scale GSM8K, +28.2 accuracy points over the prior implicit-CoT state of the art, and 3.1× trace compression ([Shen et al., EMNLP 2025](https://aclanthology.org/2025.emnlp-main.36/)). It excludes the final CoT step because that step allowed answer-copy shortcuts. | The strongest direct-supervision candidate for a later mechanistic branch, not evidence that a generic humanistic corpus will automatically work. |
| **System-2 distillation** | Run an expensive deliberative procedure to produce/filter better final outputs, remove the intermediate procedure, then ordinary-SFT the model on those outputs. | Final output tokens only. | It can compile some task behavior into fast responses ([Yu et al., 2024](https://arxiv.org/html/2407.06023v2)), but the student’s hidden path is unconstrained. | Useful comparison: capability transfer without a claim of directly supervised latent reasoning. |
| **Recurrent-depth / latent-cache follow-ups** | Repeat a recurrent block at inference or use a coprocessor to add differentiable latent KV-cache states. | Architecture-specific latent computation and task loss. | A 3.5B recurrent-depth model was pretrained on 800B tokens and scaled test-time depth ([Geiping et al., NeurIPS 2025](https://arxiv.org/abs/2502.05171)); differentiable cache augmentation can add latent deliberation to a frozen LM ([Liu et al., ICML 2025](https://proceedings.mlr.press/v267/liu25bc.html)). | Important long-term architecture evidence, not a small post-training patch to the current loop. |

### 4.1 The most important follow-up caution

Two recent mechanistic studies sharpen the standard of evidence:

- **[Evidence]** A 2026 study of Coconut and CODI found that BFS-like frontiers and
  decodable arithmetic patterns also appeared in matched controls and did not
  always causally affect behavior. Causal use was graded and concentrated in
  low-rank directions. Its conclusion is apt here: latent thoughts are hidden
  computation, not automatically hidden explanation
  ([Aswal et al., 2026](https://arxiv.org/html/2606.12689)).
- **[Evidence]** A separate CODI study found complete bridge-state sequences on
  two- and three-hop polynomial tasks, but partial paths and shortcut/fusion
  strategies on longer chains, with collapse under harder regimes
  ([*Do Latent-CoT Models Think Step-by-Step?*, 2026](https://arxiv.org/html/2602.00449)).

**[Inference]** J-lens decodability is valuable evidence, but any claim that a
curriculum caused reasoning should additionally survive matched controls and a
causal intervention.

---

## 5. Visible CoT, trace imitation, and the short-target fallacy

### 5.1 Why exhaustive visible CoT can become trace imitation

For an input `x`, rationale `z`, and answer `y`, ordinary rationale SFT minimizes
loss on the observed sequence:

```text
-log P(z, y | x) = -Σ_t log P(z_t | x, z_<t) - Σ_t log P(y_t | x, z, y_<t)
```

**[Evidence]** Every local wording choice in `z` is therefore a supervised target.
This gives the model useful intermediate labels and more serial compute, but it
also rewards matching discourse markers, formatting, and the teacher’s chosen
path. It does not make that path faithful.

Concrete warnings:

- Biased hints can change answers while generated CoTs omit the influence
  ([Turpin et al., NeurIPS 2023](https://arxiv.org/abs/2305.04388)).
- Intervening on CoTs shows that stated reasoning is not uniformly causally used
  ([Lanham et al., 2023](https://arxiv.org/abs/2307.13702)).
- In CoT-augmented distillation, rationales placed **after** the label performed
  better than pre-label rationales; post-label token order could be shuffled, and
  a small set of attributed tokens matched full-rationale gains
  ([Wadhwa, Amir & Wallace, 2024](https://arxiv.org/html/2406.14511)). This is
  direct evidence that some “CoT gains” need not come from imitating a coherent
  inference procedure at test time.

This does **not** show that CoT is useless. Scratchpads can make computations
possible that direct-answer models fail to learn, and explicit intermediate
supervision is the starting point for several successful latent methods. It shows
why output quality and a plausible trace are insufficient evidence for the
project’s internal objective.

### 5.2 Why answer-only or short-target SFT does not force latent reasoning

Answer-only SFT minimizes only `-log P(y|x)`. The fixed-depth transformer already
performs some hidden computation, but the loss is indifferent among all internal
implementations that predict `y` on the training distribution.

**[Evidence]** Several method ablations make the point unusually clearly:

- Direct no-CoT training failed elementary long multiplication that Stepwise
  Internalization learned.
- Coconut trained in its final latent mode **without** the CoT-replacement
  curriculum did not improve over no-CoT.
- CODI reports only marginal benefit from its student task without the
  feature-space distillation loss.
- Pause tokens added only during downstream fine-tuning gave mixed, sometimes
  negative, results; the strong pause result required pause-aware pretraining.

A short answer can therefore produce any of the following:

1. a useful compact hidden algorithm;
2. memorized input→answer associations;
3. lexical or option-position shortcuts;
4. an early guess that later layers merely sharpen;
5. failure because too little serial compute is available.

**[Project hypothesis]** Concise targets are still a sound *anti-trace-dominance
policy*: they leave less loss mass on verbose verbal procedure and make the
surface behavior match the desired concise model. They become evidence for latent
reasoning only if held-out J-Space and causal measurements improve.

---

## 6. Dataset landscape

### 6.1 Screening criteria

A candidate is stronger for this objective when it has:

1. human-authored situations, questions, judgments, or interpretations;
2. a task that requires relations, alternatives, causal updates, or integration;
3. concise labels, warrants, equations, evidence units, or disambiguations rather
   than long teacher prose;
4. enough structure to define held-out intermediate concepts before inspecting
   model activations;
5. a clear upstream license and provenance trail;
6. group/story/template splits that can prevent near-duplicate leakage;
7. no requirement that a single majority judgment be treated as moral truth.

License tags below are **not legal advice**. A mirror’s metadata can differ from
upstream terms, and whether a data license reaches model weights is jurisdiction-
and use-dependent. Preserve attribution/manifests and perform legal review before
releasing any checkpoint, especially for `NC`, `SA`, exam-derived, Reddit-derived,
or ROCStories-derived data.

### 6.2 Psychological and social interpretation

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [SocialIQA](https://huggingface.co/datasets/allenai/social_i_qa) ([paper](https://aclanthology.org/D19-1454/)) | HF: 33,410 train + 1,954 validation; original paper reports about 38k total. `context`, `question`, `answerA/B/C`, `label`. | Social-event knowledge and QA/correct answers were crowdsourced; candidates mix human-curated and adversarially filtered machine-generated answers. **No rationale/CoT.** | CC-BY-4.0 on the card. | Good compact motive/emotion/social-effect questions. Risks: stereotypes, option artifacts, and “social common sense” being mistaken for psychology. **Core candidate only with counterbalanced options and bias audit.** |
| [CICERO](https://huggingface.co/datasets/declare-lab/cicero) ([paper](https://aclanthology.org/2022.acl-long.344/)) | Card: 31,418/10,888/10,898 = 53,204 rows; paper says 53,105 inferences over 5,672 dialogues. Fields include dialogue, target utterance, inference question, five choices, human/correct-answer indices. | Dialogues come from DailyDialog, DREAM, and MuTual. One answer is human-written; four are machine-generated/adversarially filtered, then plausibility is human-annotated. **No CoT.** | MIT on the HF card; component-corpus terms still need verification. | Strongest social/psychological candidate because dimensions include cause, next event, prerequisite, motivation, and emotional reaction. Risks: generated distractor artifacts and dialogue-domain style. **High-priority core candidate.** |

### 6.3 Argument and logic in natural language

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [ARCT](https://huggingface.co/datasets/tasksource/arct) ([paper](https://aclanthology.org/N18-1175/); [upstream](https://github.com/UKPLab/argument-reasoning-comprehension-task)) | 1,210 train, 316 dev, 444 test = 1,970 unique rows. `reason`, `claim`, two close warrants, label, debate context. A swapped-order train file doubles presentations, not unique arguments. | Authentic news comments plus systematically crowdsourced implicit warrants. The warrant is a **single concise bridge**, not a step-by-step trace. | Repository is Apache-2.0 and calls the dataset freely licensed, but its README separately notes source article/comment copyrights remain with their authors. | Excellent match for implicit-link reasoning. However, known spurious cues explain much of raw ARCT performance ([Niven & Kao, 2019](https://aclanthology.org/P19-1459/)). Use revised/adversarial pairs, source-group splits, and legal review. **Small high-value candidate, never bulk-repeat.** |
| [ReClor](https://huggingface.co/datasets/tasksource/reclor) ([paper](https://arxiv.org/abs/2002.04326)) | 6,138 four-choice exam questions total; public HF labels cover 4,638 train + 500 validation. `context`, `question`, `answers[4]`, `label`, id. | Human-written GMAT/LSAT-style questions collected from sites/books. **No CoT.** | Upstream archive password and paper specify **non-commercial research only**. | Strong logical-language challenge but test-prep/copyright/contamination risk is high. **Research-only conditional source; preferably evaluation, not released-weight training.** |
| [LogiQA 2.0](https://huggingface.co/datasets/datatune/LogiQA2.0) ([paper](https://doi.org/10.1109/TASLP.2023.3293046); [upstream](https://github.com/csitfun/LogiQA2.0)) | 15,708 MRC questions upstream, plus derived NLI data. The current HF mirror exposes 63,718/10,910/10,348 serialized `text` rows, so it must not be consumed blindly. Canonical MRC fields: context, question, four options, answer, reasoning-type tags; optional AMR/FOL. | Chinese civil-service exam/practice questions, professionally retranslated; labels checked by multiple workers and reasoning types human-annotated. **No natural-language CoT.** | CC-BY-NC-SA-4.0 upstream. | Broad formal/conditional reasoning. Risks: non-commercial/share-alike restrictions, translation artifacts, exam style, and mixed HF packaging. **Conditional research source; canonical English MRC only.** |

### 6.4 Literature and narrative interpretation

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [FairytaleQA](https://huggingface.co/datasets/WorkInTheDark/FairytaleQA) ([paper](https://aclanthology.org/2022.acl-long.34/)) | 10,580 QA pairs from 278 stories: 8,548/1,025/1,007. Story section, question, up to two answers, local/summary, seven narrative attributes, explicit/implicit tags. | Child-friendly stories, largely from public-domain sources; education experts authored/typed the questions and answers. **No CoT.** | Apache-2.0 on the HF card. Verify each source-story status outside the US if needed. | Best clean narrative source: character, feeling, causal relation, prediction, and outcome. Risks: elementary register, cultural/moral stereotypes, and many extractive items. Use implicit/summary strata and story-level splits. **High-priority core candidate.** |
| [QuALITY](https://huggingface.co/datasets/tasksource/QuALITY) ([paper](https://aclanthology.org/2022.naacl-main.391/); [upstream](https://github.com/nyu-mll/quality)) | 6,737 total questions; HF public labeled rows: 2,523 train + 2,086 validation. Long article (~5k tokens), question, four options, writer/gold labels, human validations, `difficult`. | Licensed fiction/nonfiction passages; experienced writers read entire texts to write questions/distractors, followed by untimed and speed validation. **No CoT.** | Project leaderboard states CC-BY-4.0; each passage also carries a source license field. | Strong integration/interpretation and a useful “hard” stratum. Risks: long-context cost, multiple-choice behavior, and science-fiction/article skew. **Small core slice plus major held-out evaluation source.** |

**Screened reserve:** [NarrativeQA](https://huggingface.co/datasets/deepmind/narrativeqa)
contains 46,765 human QA pairs with short answers and no CoT, but its questions were
written from summaries, the full HF representation is about 16 GB, and underlying
movie scripts/books have heterogeneous rights. It is lower priority than
FairytaleQA/QuALITY for this pilot.

### 6.5 Elementary numeracy

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [ASDiv](https://huggingface.co/datasets/EleutherAI/asdiv) ([paper](https://aclanthology.org/2020.acl-main.92/)) | 2,305 problems in one public split. `body`, `question`, `solution_type`, `answer`, one `formula`. | Human/found elementary word problems curated for lexical and problem-type diversity; the card does not fully document original producer provenance. **No prose CoT; one concise equation.** | CC-BY-NC-4.0 on the HF card. | Good concise numeracy source: answer plus equation is exactly the kind of structured rationale the objective permits. Risks: NC restriction, no canonical train/test split, possible templates/duplicates. **Research-only train candidate with custom family split.** |
| [SVAMP](https://github.com/arkilpatel/SVAMP) ([paper](https://aclanthology.org/2021.naacl-main.168/); [HF calculation mirror](https://huggingface.co/datasets/MU-NLPC/Calc-svamp)) | 1,000 challenge problems. Original fields: body/question/equation/answer/type. The Calc mirror adds a short calculator `chain`. | Human-designed variations over ASDiv-A seed problems that alter question, reasoning structure, or quantities. **Original has no prose CoT; mirror has one deterministic operation trace.** | MIT upstream. | Designed to expose shallow heuristics, so it is more valuable held out. **Evaluation only; do not train on the challenge set.** |
| [MAWPS](https://aclanthology.org/N16-1136/) ([HF mirror](https://huggingface.co/datasets/MU-NLPC/Calc-mawps)) | Canonical repository assembled roughly 2.3k problems; current mirrors vary (for example 1,772 or 2,373). Typical fields: question, equation/expression, result; Calc mirror adds calculator tags. | Compiled from heterogeneous web-sourced arithmetic/algebra corpora. **No original prose CoT; derived mirror has a one-step/tool trace.** | Canonical data license is not clearly stated; the Calc mirror declares MIT. Mirror metadata is not enough to settle upstream text rights. | Useful only after canonical dedup/provenance resolution. Strong template leakage and grammatical-noise risk. **Do not select yet.** |

### 6.6 Formal reasoning

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [FOLIO](https://github.com/Yale-LILY/FOLIO) ([paper](https://aclanthology.org/2024.emnlp-main.1229/); [HF mirror](https://huggingface.co/datasets/tasksource/folio)) | Paper: 1,430 conclusions paired with 487 premise sets; old public HF mirror: 1,001 train + 203 validation. NL premises, aligned FOL premises, NL/FOL conclusion, True/False/Unknown. | Expert-written and human-annotated. **FOL is a structured formalization, not a natural-language thought trace.** | CC-BY-SA-4.0 upstream. | Best human-authored formal source. Tiny and known to contain some annotation/formalization errors; refined variants exist but alter provenance. Use story-level splits and manually audit. **High-value small core/held-out source.** |
| [ProofWriter](https://huggingface.co/datasets/tasksource/proofwriter) ([paper](https://aclanthology.org/2021.findings-acl.317/)) | 585,552/85,468/174,476 rows. Facts/rules `theory`, query, answer, depth/length, and `allProofs`. | Programmatically generated natural-language rule theories with explicit machine proofs. **High coverage of visible symbolic proof traces.** | The tasksource card omits license metadata; RuleTaker lineage is Apache-2.0 and another mirror tags Apache-2.0, but exact ProofWriter data terms should be confirmed. | Useful as a controlled synthetic **measurement/calibration** source, not humanistic core. Massive size, templating, and proof imitation would dominate. Cap at a tiny predeclared fraction or keep entirely held out. |

### 6.7 Ambiguity

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [AmbigQA / AmbigNQ](https://huggingface.co/datasets/sewon/ambig_qa) ([paper](https://aclanthology.org/2020.emnlp-main.466/)) | 14,042 annotated NQ-open questions in the paper; HF public train+validation: 10,036+2,002. Question plus nested annotation type, answer aliases, and disambiguated question-answer pairs. | Found Natural Questions prompts with crowdsourced ambiguity annotations/disambiguations. **No CoT.** | CC-BY-SA-3.0 on the card. | Excellent for maintaining multiple interpretations before resolution. Risks: retrieval/factual recall dominates some items, facts age, and SA obligations need review. Train on disambiguation structure, not just answer strings. **High-priority ambiguity candidate.** |
| [AmbiEnt](https://github.com/alisawuffles/ambient) ([paper](https://aclanthology.org/2023.emnlp-main.51/)) | 1,645 dev/test examples. Premise, hypothesis, whether each is ambiguous, a **set** of NLI labels, and linguist-written disambiguations. | Minority author-curated; most seeds were overgenerated by InstructGPT, then annotated by linguists and author-validated. **No CoT; explicit alternative readings.** | No explicit license file/statement found upstream. | Scientifically excellent paired ambiguity evaluation; paper reports GPT-4 disambiguations judged correct 32% versus 90% for dataset disambiguations. **Evaluation only until license is clarified; never train on dev/test.** |

### 6.8 Counterfactual and causal alternatives

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [TimeTravel](https://github.com/qkaren/Counterfactual-StoryRW/) ([paper](https://aclanthology.org/D19-1509/); [HF mirror](https://huggingface.co/datasets/wza/TimeTravel)) | Paper: 29,849 supervised rewrites + 80,115 unrewritten branches; current HF “large” rows total 32,105. Premise, original second event, counterfactual event, original ending, edited ending. | ROCStories plus crowd-authored counterfactual interventions and minimally revised endings. **No rationale; target is a multi-sentence rewrite.** | MIT repository, but underlying ROCStories requires access registration and its terms must be checked separately. | Directly tests causal invariance/change, but raw training is story-completion-heavy and often near-copy editing. **Conditional small source or held-out set; prefer new human concise change/invariant annotations.** |
| [CRASS](https://github.com/apergo-ai/CRASS-data-set) ([paper](https://aclanthology.org/2022.lrec-1.229/)) | Current repository: 274 premise-counterfactual tuples. Premise, questionized counterfactual, correct effect, distractors. | About 90 AMT gold examples, then enlargement from ATOMIC cause/effect material with crowd validation. **No CoT.** | Apache-2.0. | Tiny but clean final-answer counterfactual guardrail. **Evaluation only.** |
| [ART / abductive NLI](https://huggingface.co/datasets/allenai/art) ([paper](https://openreview.net/forum?id=Byg1v1HKDB)) | HF: 169,654 train + 1,532 validation; over 20k narrative contexts and about 200k explanations in the paper. Two observations, two candidate middle hypotheses, label. | ROCStories observations with human/crowd explanation construction and filtering. **No CoT.** | Official HF card says unknown; GEM NLG mirror says Apache-2.0, but ROCStories/source terms remain relevant. | Good causal-gap/abduction auxiliary, **not counterfactual reasoning**. Large size and hypothesis artifacts could swamp the curriculum. Conditional small slice only after rights/dedup audit. |

### 6.9 Reflective judgment

| Candidate | Approximate accessible size and schema | Provenance; visible CoT | License / constraint | Fit, risk, and proposed role |
|---|---|---|---|---|
| [Moral Stories](https://huggingface.co/datasets/demelin/moral_stories) ([paper](https://aclanthology.org/2021.emnlp-main.54/)) | 12,000 full seven-field stories; task configurations expand paths into 20k/40k-row classification sets. Norm, situation, intention, normative/divergent action, and corresponding consequences. | Fully crowdsourced structured narratives. **Visible causal/norm structure, but not a narrated CoT.** | MIT. | Strong structure for comparing intention, rule, action, and consequence. Risks: binary normative framing, US-English cultural concentration, and learning moral compliance rather than reflection. Use paired paths and ask which factor changes, not generic “be moral” generation. **Moderate-priority structured source.** |
| [ETHICS](https://huggingface.co/datasets/hendrycks/ethics) ([paper](https://ar5iv.labs.arxiv.org/html/2008.02275)) | 134,417 rows over commonsense, deontology, justice, utilitarianism, and virtue; 95,847 in train splits. Schemas vary: scenario/label, scenario/excuse, ranked pleasantness pair, etc. | Mostly qualified MTurk writing/labels; commonsense also includes highly agreed Reddit anecdotes. Counterfactual pairs and adversarial filtering are used. **No CoT.** | MIT. | Broad and structured, but the paper explicitly says examples are clear-cut rather than ambiguous dilemmas and describes ETHICS as a benchmark to **measure, not load**, ethical knowledge. Majority labels are descriptive judgments, not moral truth. **Use only a small contrastive slice and as a guardrail, never as the dominant curriculum.** |
| [MoralExceptQA](https://huggingface.co/datasets/feradauto/MoralExceptQA) ([paper](https://proceedings.neurips.cc/paper_files/paper/2022/hash/b654d6150630a5ba5df7a55621390daf-Abstract.html)) | 148 test-only scenarios. Study/context/condition/scenario plus a continuous human-response proportion. | Cases drawn from moral-psychology studies; labels aggregate human judgments about when rule-breaking is permissible. **No CoT.** | Loader leaves `_LICENSE` blank; no clear license statement found. | Better reflective endpoint than binary ETHICS because it tests exceptions and gradience. **Evaluation only and license-blocked from training.** |

### 6.10 What the sample records actually look like

The following are public train/dev/benchmark snippets inspected from cards or
first-row APIs; they are included to prevent schema-level names from obscuring the
actual signal.

| Dataset | Observed record fragment | What the target teaches directly |
|---|---|---|
| SocialIQA | A person passes a homeless woman, has no change, and feels bad; “How would you describe [them]?” → `sympathetic`. | One selected social attribution. |
| CICERO | Father proposes the few meals he can cook; cause choice → “does not have many cooking options.” | A contextual cause, not a thought trace. |
| ARCT | Reason: scholarships; claim: pageant is good for women; selected warrant: scholarships give women a chance to study. | One implicit bridge between premise and claim. |
| FairytaleQA | Story says a kingdom rejoices after a princess is born; question asks why; attribute=`causal relationship`. | A short narrative causal answer and a relation type. |
| QuALITY | *Spaceman on a Spree*: asks why Si’s retirement matters; four options, gold option 3, `difficult=0`. | Long-context answer selection, no rationale. |
| ASDiv | “Seven red apples and two green apples…” → answer `9 (apples)`, formula `7+2=9`. | Answer plus one concise equation. |
| SVAMP Calc mirror | Pack costs 76 with a 25 discount → equation `76-25`, result `51`. | One operation; the `<gadget>` wrapper is derived, not original human CoT. |
| FOLIO | Coffee/caffeine premises; conclusion about Rina not wanting addiction or being unaware; label=`True`, aligned FOL included. | Entailment label and formal representation. |
| AmbigQA | “When did *The Simpsons* first air?” is split into animated-short (1987) and half-hour-show (1989) readings. | Multiple legitimate interpretations and their answers. |
| TimeTravel | Drive-through order is changed to ordering inside; ending minimally changes “waited for my drink” to “waited at the counter.” | Counterfactual consistency through text editing. |
| Moral Stories | Parent adds cameras versus an electric fence; consequences distinguish safety from a child being shocked. | Paired norm/action/consequence structure. |
| MoralExceptQA | Spilling bleach is judged under a threat to a child; `human.response≈0.867`. | A graded population judgment about an exception. |
| CRASS | Chest is opened; counterfactual asks what if it were not opened → it remains closed. | A concise counterfactual effect. |

### 6.11 Landscape conclusion

**[Inference]** A balanced pilot cannot be made by concatenating all rows:
ETHICS or ART alone would numerically erase FOLIO, ARCT, literature, and
ambiguity. It needs fixed domain quotas, source caps, story/template-level splits,
and explicit treatment of uncertainty.

The strongest provisional human-first components are:

- **social:** CICERO + a smaller SocialIQA slice;
- **argument:** revised/controlled ARCT, with licensing review;
- **literature:** FairytaleQA implicit/summary strata + a small QuALITY slice;
- **numeracy:** ASDiv equation/answer pairs, with SVAMP held out;
- **formal:** FOLIO, with at most a tiny ProofWriter synthetic control;
- **ambiguity:** AmbigQA, with AmbiEnt held out;
- **counterfactual:** no unqualified core source—TimeTravel is conditional and
  CRASS is evaluation-only;
- **reflection:** Moral Stories plus a small contrastive ETHICS slice, with
  MoralExceptQA held out.

The largest content gap is **human-authored, pluralistic reflective reasoning with
concise evidence and counter-considerations**. Filling it with LLM-written
philosophical essays would violate the objective more than leaving that quota
partially empty during the first pilot.

---

## 7. Explicit reject / avoid list

“Reject” means “do not use as the J-Space curriculum’s core training signal.” A
small, isolated source may still be useful as a non-promotable control or an
accuracy benchmark.

| Corpus family | Representative sources | Why it conflicts with the objective |
|---|---|---|
| **Mass verbose reasoning distillation** | [OpenThoughts-114k](https://huggingface.co/datasets/open-thoughts/OpenThoughts-114k), [OpenThoughts2-1M](https://huggingface.co/datasets/open-thoughts/OpenThoughts2-1M), [OpenThoughts3-1.2M](https://huggingface.co/datasets/open-thoughts/OpenThoughts3-1.2M), [OpenR1-Math-220k](https://huggingface.co/datasets/open-r1/OpenR1-Math-220k), [Mixture-of-Thoughts](https://huggingface.co/datasets/open-r1/Mixture-of-Thoughts) | Predominantly model-generated DeepSeek-R1-style traces; math/code/science skew; explicitly designed to teach long step-by-step output. High risk of trace/style imitation and task-completion optimization. |
| **Large math-CoT corpora** | [NuminaMath-CoT](https://huggingface.co/datasets/AI-MO/NuminaMath-CoT) (~860k), [MetaMathQA](https://huggingface.co/datasets/meta-math/MetaMathQA), Orca-Math, MathInstruct, raw AQuA-RAT/MATH solutions | Verbose solution supervision, repeated benchmark transformations, high synthetic share, and a curriculum imbalance toward contest math. |
| **Raw GSM8K answers as SFT targets** | [GSM8K](https://huggingface.co/datasets/openai/gsm8k) | Human-authored and valuable scientifically, but the `answer` field contains full worked rationales. Use questions/final answers only for a controlled baseline or traces only inside an explicit latent-method experiment—not as bulk curriculum. |
| **Generic assistant/chat alignment** | [UltraChat](https://huggingface.co/datasets/openbmb/UltraChat) (ChatGPT-generated), [OpenHermes 2.5](https://huggingface.co/datasets/teknium/OpenHermes-2.5), Magpie, ShareGPT, WildChat, LMSYS-Chat-1M, OASST | Optimizes broad instruction following, polished helpful answers, assistant persona, and conversation style—the outputs the objective explicitly deprioritizes. |
| **Coding/task-agent corpora** | [CodeAlpaca-20k](https://huggingface.co/datasets/flwrlabs/code-alpaca-20k), Magicoder OSS/Evol, CodeFeedback/OpenCodeInterpreter, Evol-CodeAlpaca | Directly optimizes code generation, execution/refinement, and agentic task completion. It would recreate the “coding usefulness” objective being rejected. |
| **Broad benchmark/instruction mixtures** | FLAN, P3/T0, Super-NaturalInstructions, Tulu mixtures, SmolTalk-style general SFT | Opaque task weights, benchmark leakage, and breadth/helpfulness objectives make causal attribution of J-Space change nearly impossible. |
| **Answer-polish/preference corpora** | UltraFeedback, Nectar, HelpSteer, HH-RLHF preference pairs | Primarily reward tone, helpfulness, safety, and presentation quality. They may be useful later for deployment behavior but are not evidence of richer hidden reasoning. |
| **Raw ProofWriter/P-FOLIO proof generation at scale** | ProofWriter `allProofs`; gated P-FOLIO human chains | Better provenance than synthetic prose in some respects, but directly emitting full proof chains would make formal trace imitation dominate. Keep as a controlled trace source/evaluation, or compress under a separately tested latent method. |

Also avoid training on challenge/test-only sets: SVAMP, AmbiEnt, CRASS,
MoralExceptQA, hidden ReClor/QuALITY/FOLIO tests, and any project-authored J-Space
probe battery.

---

## 8. Research-first pilot

### 8.1 Stage 0: establish whether the lens can support the claim

Before any model update:

> **Delegation architecture pointer:** when Stage 0 probe-battery
> construction below is executed, model workers in the project's standing
> model-delegation architecture may be used only to produce **draft
> candidate items** — never the final, frozen item text. See
> [`specs/model-delegation-architecture.md`](../specs/model-delegation-architecture.md)
> §7 (Sol assigns drafting sub-tasks by domain/item complexity to
> Terra/Sonnet 5/Opus 4.8 workers, Sol performs adversarial evaluation over
> every draft, and — critically — Sina personally authors or rewrites every
> item before it is frozen; a model draft plus SO's approval of that draft
> is upstream input to Sina's authorship, not a substitute for it). This
> resolves the apparent tension with item 2 below: routing *drafting* work
> to models does not relax the human-authorship requirement on the frozen
> item itself.

1. **Freeze a 512-item probe battery:** 64 base items in each of the eight domains.
   Each base item gets (a) one relevant intervention that should change the answer
   or interpretation and (b) one irrelevant paraphrase that should not. This
   yields 1,536 prompt instances.
2. **Human-author/review the probes.** A model worker's draft (see the
   delegation-architecture pointer above) is source material only — the
   frozen item's entities, wording, and values must be Sina's own
   authorship or substantive rewrite, not merely a model draft that a human
   read and approved. Dataset test examples can inspire formats, but probe
   entities, wording, and values must be new. Record the intended answer,
   intermediate concept sets, viable alternatives, invariants, and foil concepts
   before reading model activations.
3. **Decontaminate by family, not just exact string.** Hold out stories, templates,
   entity sets, equations, and argument topics. Classic benchmarks are likely to
   be present somewhere in an 11.2T-token pretraining history, so standard-test
   accuracy alone cannot demonstrate newly learned reasoning.
4. **Validate the current J-lens:** run the repository’s multihop, order-operation,
   association, and typo lens-quality sets using their existing pass@k definitions
   ([evaluation conventions](../jacobian-lens/data/evaluations/README.md)). Confirm
   the pre-registered L24–L33 band rather than moving it after seeing results.
5. **Use three observation modes:**
   - final prompt position before any answer (primary);
   - a teacher-forced, identical short answer prefix across checkpoints (primary);
   - free generation (exploratory only, because token paths differ).

### 8.2 Stage 1: data audit, still before training

For every proposed source, manually inspect a stratified sample of at least 200
records (or the full set when smaller) and produce a manifest containing:

- upstream URL, commit/revision, card and upstream licenses;
- row/story/template IDs and cryptographic hashes;
- human/found/model-generated provenance for prompt, correct target, distractors,
  and any rationale separately;
- target-token length and visible-trace-token fraction;
- duplicate/near-duplicate clusters across sources and probe sets;
- demographic, geographic, time-period, and genre strata;
- whether multiple answers/judgments are legitimate;
- conversion rule from source schema to training schema.

No LLM-generated rationale should enter the first pilot. If a domain lacks a
trusted concise evidence field, use answer-only targets or leave the cell empty
rather than silently synthesizing a chain.

### 8.3 Stage 2: matched standard-SFT ablation

**[Project hypothesis]** Start with a maximum of **3,200 unique examples**, exactly
400 per domain, source-capped so no source supplies more than 20% of the total and
programmatically synthetic data supplies at most 5%. This is a power/measurement
pilot, not the final corpus.

Train from the same frozen soul-base, with no cross-arm accumulation:

- **Arm 0:** unchanged checkpoint.
- **Arm A — answer-only:** source prompt → shortest licensed answer/label text.
- **Arm B — concise structure:** same prompt → answer plus exactly one trusted
  evidence unit already present in the source (warrant, equation, FOL relation,
  ambiguity alternatives, quoted evidence, or action→consequence contrast), with
  median target ≤32 tokens and p95 ≤64.

Use full fine-tuning if preserving the project’s established choice, at least
three random seeds, and both example-matched and supervised-token/compute-matched
analyses. Keep learning rate, optimizer, source sampling, and rehearsal fixed.
Accuracy and the existing capability/identity canary remain hard guardrails, not
the primary endpoint.

A verbose-CoT checkpoint may later be trained as a **non-promotable positive
control**, but it is not required for the first pilot and must not be mixed into
the candidate checkpoint.

### 8.3b Synthetic-share counting rule and evidence-manifest gap (addendum)

**Correction (closes `research/j-space-objective-review.md` MEDIUM-8).** §8.3's
"programmatically synthetic data ≤5%" cap was previously undefined for
mixed-provenance rows, and §6.2's SocialIQA/CICERO entries note
machine-generated distractors while still being recommended as core
components — an apparent conflict without a counting rule. The rule: **count
by field, not by row.** A row's `prompt`/`context` and any `correct_target`
field are counted under their own human/found/model-generated provenance tag
(per the Stage 1 manifest, §8.2); only `model-generated` fields count toward
the 5% synthetic cap, computed as synthetic **tokens** ÷ total trained tokens
across prompt+target+evidence fields (not distractor-only fields, which are
never trained as positive targets). Under this rule, SocialIQA/CICERO rows
remain admissible core candidates because their *trained* fields (context,
question, the single correct/human-selected label) are human/found-authored;
their machine-generated distractors are inference-time negatives, not trained
targets, and must be flagged as such in the Stage 1 manifest rather than
silently omitted from provenance tagging.

This rule resolves the *counting ambiguity*. It does **not** resolve the
deeper reproducibility gap also raised in MEDIUM-8: this report's §6.2–§6.9
size/license/provenance claims were read from dataset cards and streamed
first-row APIs without an accompanying query log, access timestamp, upstream
revision hash, or captured card snapshot. That evidence manifest does not
exist yet and is **not created by this addendum** — producing it requires
re-querying each source with logging, which is out of scope for a
documentation-only correction pass and must happen no earlier than Stage 1
(§8.2) if any of these sources are actually selected. Treat every size/
license figure above as provisional pending that manifest. This is recorded
here as an open item, not silently left unstated.

### 8.4 Stage 3: only if standard SFT fails the internal endpoint

Test one method at a time on a narrow subset with trustworthy intermediates:

1. **First:** Stepwise Internalization, because final inference remains a standard
   decoder and it directly tests whether a removal curriculum beats jumping to
   answer-only targets.
2. **Second:** CODI or CCoT, because they add explicit hidden-state supervision.
   This requires a custom training/forward path and is a separate experimental
   branch, not a tweak to JSONL targets.
3. **Do not start with pause fine-tuning:** the strongest pause evidence required
   pause-aware pretraining.
4. **Defer Quiet-STaR and recurrent-depth training:** both imply continued
   pretraining/architectural compute far beyond a curriculum pilot.

---

## 9. Falsifiable J-Space measurements

Let `B = {24,…,33}` be the pre-registered readable layer band. For an annotated
concept set `C` containing tokenizer-valid synonyms, define at layer `l`, position
`p`:

```text
R(C,l,p) = min rank(v | l,p) for v in C
m(C,l,p) = max 1 / rank(v | l,p) for v in C
```

Use full-vocabulary ranks. Declare token sets before running checkpoints; report
single-token coverage and multi-token exclusions rather than silently choosing the
best tokenization.

### 9.1 Primary metrics

1. **Pre-answer intermediate reachability (`IR@10`).**  
   Fraction of items for which an annotated intermediate concept reaches rank ≤10
   somewhere in `B` over pre-answer positions. This adapts the repository’s
   multihop pass@k convention. Report k={5,10,50}, with k=10 primary.

2. **Intermediate-before-answer onset margin.**  
   Earliest layer where an intermediate reaches rank ≤10 minus the earliest layer
   where the final answer does. The desired sign is “intermediate earlier than
   answer.” Treat missing hits as censored; do not assign an artificial best
   layer.

3. **Relevant intervention selectivity.**  
   For a matched prompt pair where evidence changes from old concept `C_o` to new
   `C_n`:

   ```text
   S = [m(C_n|changed)-m(C_n|base)]
       - [m(C_o|changed)-m(C_o|base)]
   ```

   Evaluate at fixed pre-answer positions/layers. A useful representation should
   update in the correct direction.

4. **Irrelevant-invariance error.**  
   Apply the same calculation to answer-preserving paraphrases and invariant
   concept sets. Improvement is not credible if relevant and irrelevant wording
   perturb J-Space equally.

5. **Ambiguity maintenance and resolution.**  
   Before disambiguating evidence, measure whether *both* licensed interpretation
   sets are reachable (`min(m(C1),m(C2))`). After a resolving clause, require the
   correct interpretation to rise and the incompatible one to fall. High
   unresolved coverage without selective resolution is indecision, not reasoning.

6. **Counterfactual branch update.**  
   For TimeTravel/CRASS-style pairs, measure a difference-in-differences between
   original and counterfactual outcome concepts while separately requiring stable
   ranks for annotated invariants. This tests changing what should change and
   preserving what should not.

7. **Trace-emission gap.**  
   Compare intermediate reachability before the first answer token with
   reachability only after a rationale/answer has begun. If a verbose-control model
   improves only during emitted trace tokens, classify that as trace availability,
   not stronger pre-answer latent organization.

### 9.2 Causal and reliability checks

8. **J-direction swap with negative controls.**  
   On items with a single-token warrant/bridge, swap the annotated J-direction to
   a matched foil across the band using the repository paper’s swap convention
   ([experiment conventions](../jacobian-lens/data/experiments/README.md)). Compare
   the shift toward the foil answer against at least 20 frequency- and
   tokenization-matched random swaps. A readout hit without a selective causal
   effect remains correlational.

9. **Natural intervention before activation intervention.**  
   Prompt minimal pairs are on-manifold and primary. J-space steering is secondary
   because an average-Jacobian direction can move the model off-manifold and is
   not guaranteed to isolate one semantic feature.

10. **Fixed-lens/refit agreement.**  
    Apply the original fixed lens for direct checkpoint comparability, then refit
    a lens per checkpoint on the same corpus/revision and a second disjoint fit
    sample. A result is interpretable only when (a) lens-quality pass@k remains
    acceptable and (b) fixed and refreshed lenses agree on the direction of the
    treatment effect. A fixed lens may become stale after full FT; independently
    refitted lenses alone can also hide calibration variance.

11. **Paraphrase and option-order stability.**  
    Report within-item rank-curve agreement across human paraphrases, name swaps,
    and randomized option orders. Exact answer-letter or lexical-template effects
    fail this check.

12. **Geometric non-collapse as a guardrail, not an intelligence score.**  
    Track effective rank of transported activation covariance and category
    separability on held-out prompts. More rank or more separability is not
    automatically better; this only detects collapse or a single lexical axis
    dominating the treatment.

### 9.3 Pre-registered decision rule

Before training, run a power analysis on Stage-0 variance and freeze thresholds.
A reasonable starting rule is:

- macro `IR@10` improves by at least **5 percentage points**, paired 95% bootstrap
  CI excludes zero, and at least 6/8 domains have non-negative seed-averaged
  effects;
- relevant intervention selectivity improves while irrelevant-invariance error is
  at most one-third as large;
- ambiguity and counterfactual paired metrics improve in the correct direction;
- at least one causal-swap family exceeds **2×** the median matched-random-swap
  effect with a CI excluding equality;
- effects replicate across three training seeds and both fixed/refitted lenses;
- held-out answer accuracy does not regress by more than 2 points, and the
  capability/identity canary does not regress.

Do **not** promote a checkpoint when only answer accuracy, answer-token rank,
output polish, or target-domain training-template performance improves.

### 9.4 Explicit falsifiers

| Project hypothesis | Observation that falsifies it for the tested treatment |
|---|---|
| Concise targets cultivate richer latent structure. | Arm A/B improves answer accuracy but not pre-answer intermediate reachability or intervention selectivity. |
| The model maintains alternatives rather than guessing early. | Both alternatives become more readable on ambiguous prompts, but the model cannot suppress the wrong one after disambiguation. |
| A decoded bridge is part of the computation. | It is readable but bridge→foil swaps behave like random swaps, or natural evidence changes do not move it. |
| The change generalizes beyond trace/template imitation. | Gains disappear under new stories, entities, option order, numerical values, or human paraphrases. |
| The Jacobian lens supports before/after conclusions. | Lens-quality benchmarks regress, fit-to-fit variance matches the reported effect, or fixed and refreshed lenses disagree. |
| A direct latent method solves the standard-SFT limitation. | CODI/ICoT/CCoT gains are no better than answer-only under matched controls, or recent-style causal tests reveal bypass/shortcut paths. |

---

## 10. Evidence, inference, and project hypotheses—final ledger

### Established or directly observed

- Sparse superposition can represent more features than dimensions in toy models.
- Axis alignment is basis- and operation-dependent; it is not synonymous with a
  feature’s semantic or causal importance.
- Standard SFT supervises output tokens, while several latent methods explicitly
  add compute positions, recurrence, curricula, or hidden-state losses.
- Short/no-CoT baselines often underperform methods that supply or distill
  intermediate supervision.
- Visible CoTs can be useful but are not uniformly faithful.
- This repository’s current J-lens has a readable late-middle band and has already
  exhibited semantic/regex confounds.
- The dataset landscape contains strong domain components but no balanced,
  permissively licensed, human-authored latent-reasoning corpus.

### Inferences from that evidence

- Concision is best treated as a target-format constraint, not as a hidden-process
  intervention.
- A humanistic curriculum should be quota-balanced and pair-based, not formed by
  bulk concatenation.
- Ambiguity, counterfactual, and warrant datasets are especially valuable because
  they support pre-declared alternatives and causal minimal pairs.
- J-Space rank changes become scientifically meaningful only when they are stable
  under paraphrase and selective under relevant interventions.

### Project hypotheses to test, not assert

- Balanced human-authored relational tasks can increase the accessibility and
  causal use of intermediate abstractions in SmolLM3’s late-middle J-Space.
- Concise structured evidence may outperform both answer-only SFT and verbose CoT
  on J-Space endpoints, even when answer accuracy is similar.
- A direct hidden-computation treatment may improve these endpoints when standard
  SFT does not.
- Better J-Space organization may transfer across psychological, literary,
  numerical, formal, ambiguous, counterfactual, and reflective domains.

None of these hypotheses licenses the statement that J-lens tokens are the
model’s complete thoughts.

---

## Selected primary sources

### Representation geometry and J-Space

- Elhage et al. (2022), [*Toy Models of Superposition*](https://transformer-circuits.pub/2022/toy_model/index.html).
- Olah (2022), [*Mechanistic Interpretability, Variables, and the Importance of Interpretable Bases*](https://transformer-circuits.pub/2022/mech-interp-essay/index.html).
- [*Privileged Bases in the Transformer Residual Stream*](https://transformer-circuits.pub/2023/privileged-basis/index.html) (2023).
- Bricken et al. (2023), [*Towards Monosemanticity*](https://transformer-circuits.pub/2023/monosemantic-features/index.html).
- Gurnee, Lindsey et al. (2026), [*Verbalizable Representations Form a Global Workspace in Language Models*](https://transformer-circuits.pub/2026/workspace/index.html).

### Internal reasoning and CoT evidence

- Goyal et al. (2024), [*Think Before You Speak: Training Language Models With Pause Tokens*](https://arxiv.org/html/2310.02226).
- Zelikman et al. (2024), [*Quiet-STaR*](https://ar5iv.labs.arxiv.org/html/2403.09629).
- Deng et al. (2023), [*Implicit Chain of Thought Reasoning via Knowledge Distillation*](https://ar5iv.labs.arxiv.org/html/2311.01460).
- Deng, Choi & Shieber (2024), [*From Explicit CoT to Implicit CoT*](https://arxiv.org/html/2405.14838).
- Hao et al. (2024/2025), [*Training Large Language Models to Reason in a Continuous Latent Space*](https://arxiv.org/html/2412.06769).
- Cheng & Van Durme (2024), [*Compressed Chain of Thought*](https://arxiv.org/html/2412.13171v1).
- Shen et al. (2025), [*CODI*](https://aclanthology.org/2025.emnlp-main.36/).
- Aswal et al. (2026), [*Observable Patterns Are Not Explanations*](https://arxiv.org/html/2606.12689).
- Turpin et al. (2023), [*Language Models Don’t Always Say What They Think*](https://arxiv.org/abs/2305.04388).
- Lanham et al. (2023), [*Measuring Faithfulness in Chain-of-Thought Reasoning*](https://arxiv.org/abs/2307.13702).
- Wadhwa, Amir & Wallace (2024), [*Investigating Mysteries of CoT-Augmented Distillation*](https://arxiv.org/html/2406.14511).
