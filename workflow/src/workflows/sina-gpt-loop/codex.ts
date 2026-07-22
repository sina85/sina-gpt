/**
 * sina-gpt-loop — one iteration of the (already manually-validated) sina-gpt
 * identity/knowledge training loop, encoded as an Atomic workflow.
 *
 * GOVERNING OBJECTIVE: higher-order internal/J-Space reasoning quality is the
 * project's single top-level objective (specs/j-space-reasoning-objective.md),
 * not coding, generic task completion, polished completeness, or benchmark
 * accuracy. Identity/knowledge gap-closure and the capability canary handled
 * by this workflow are GUARDRAILS / secondary diagnostics, not the primary
 * target. This workflow has no `read_jspace` stage (see README "Known gap"),
 * so it cannot certify a J-Space improvement from answer text alone — its
 * model-backed stages (diagnose_gap, design_examples, judge, decide_next)
 * evaluate only observable answer-level evidence and must say so rather than
 * imply otherwise, and never ask a model to reveal private/hidden reasoning.
 *
 * Authored against the INSTALLED @bastani/atomic 0.9.8 authoring API:
 *   workflow({ name, description, inputs, outputs, run })   // NOT defineWorkflow().for().run().compile()
 *   ctx.stage(name, { model, ... })                         // strict model-backed stage
 *   ctx.ui.input / ctx.ui.confirm                           // human gate (was the user-input SDK callbacks)
 *   ctx.exit({ status, reason })                            // hard stop
 * Deterministic Modal/browser/file work is plain TypeScript in run() (spec Rule 9);
 * only diagnose_gap / design_examples / local-teacher / judge / decide are model-backed.
 *
 * DRY_RUN=1 stubs every external call (Modal GPU jobs + the browser teacher
 * capture) with tiny fake artifacts so the FULL 9-stage graph + BOTH human gates
 * execute end-to-end in minutes at $0. The LLM stages are driven by a stub prompt
 * adapter and the gates by a stub UI adapter, both injected by the composition
 * root (src/codex-worker.ts). See that file for how the smoke test is wired.
 */
import { existsSync } from "node:fs";
import { basename, relative, resolve } from "node:path";
import { join } from "node:path";
import { Type } from "typebox";
import { workflow } from "@bastani/workflows";
import {
  checkAuditManifests,
  isContaminate,
  isDry,
  MODAL_SCRIPT,
  PILOT,
  REPO_ROOT,
  SINA_PY,
  ASK_TEACHER_PY,
  STUDENT_INFER_PY,
  adoptIfExists,
  appendJsonl,
  decidePrompt,
  designExamplesPrompt,
  diagnoseGapPrompt,
  ensureDir,
  firstContamination,
  guardrailStatusFromRecord,
  judgePrompt,
  loadQuestions,
  localTeacherPrompt,
  STRICT_REASONING_STAGE_CONFIG,
  STRICT_TASK_STAGE_CONFIG,
  readText,
  resolveLocalCheckpoint,
  seedFakeAccumulated,
  sh,
  teacherIsEmpty,
  validateChatJsonl,
  validateDecideRecord,
  validateJudgeRecord,
  writeFakeBeforeAfter,
  writeFakeCheckpointMarker,
  writeFakeDecideBlock,
  writeFakeGap,
  writeFakeRecord,
  writeFakeStudent,
  writeFakeTeacher,
  writeFakeTrainExamples,
  writeText,
  type Focus,
  type TeacherEntry,
} from "./helpers.ts";

const GATE1_MAX_ATTEMPTS = 6;

function banner(n: number | string, title: string): void {
  console.log(`\n${"=".repeat(72)}\n[sina-gpt-loop] STAGE ${n} — ${title}${isDry() ? "  (DRY_RUN)" : ""}\n${"=".repeat(72)}`);
}

function lastAssistantText(messages: readonly object[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i] as Record<string, unknown>;
    if (message["role"] !== "assistant") continue;
    const content = message["content"];
    if (typeof content === "string" && content.trim()) return content.trim();
    if (!Array.isArray(content)) continue;
    const text = content
      .map((block) => {
        if (typeof block !== "object" || block === null) return "";
        const value = block as Record<string, unknown>;
        return value["type"] === "text" && typeof value["text"] === "string" ? value["text"] : "";
      })
      .filter(Boolean)
      .join("\n")
      .trim();
    if (text) return text;
  }
  return "";
}

export default workflow({
  name: "sina-gpt-loop",
  description:
    "One iteration of the sina-gpt identity/knowledge GUARDRAIL PILOT (legacy loop, not the J-Space curriculum research pipeline). GOVERNING OBJECTIVE (specs/j-space-reasoning-objective.md): higher-order internal/J-Space reasoning quality is primary, not coding/task-completion/polish/benchmark accuracy; observable evidence (concise structured rationale, artifact analysis) is secondary/diagnostic; identity/knowledge gap-closure and the capability canary below are guardrails only and NEVER promote the current-best checkpoint (no read_jspace artifact exists — see README 'Known gap'). Pipeline: pose → tiered teacher (identity=browser gate / general=local-LLM) → student infer → diagnose gap → reconciliation gate → design examples → train checkpoint (blocked without Stage 0/1 audit manifests) → evaluate+judge → guardrail-only decide (never promotes). Two load-bearing human gates. DRY_RUN=1 runs the full graph offline at $0.",
  inputs: {
    focus: Type.Union([Type.Literal("identity"), Type.Literal("general")], {
      description: "Teacher tier: 'identity' → browser teacher capture behind Gate #1; 'general' → local-LLM teacher.",
    }),
    iteration: Type.String({ description: "Iteration index, e.g. '3'. State dir = pilot/iter<N>/." }),
    questions: Type.String({ description: "Path to this iteration's questions JSON (array of strings)." }),
    base: Type.String({ default: "SmolLM3-3B-Base", description: "Frozen base checkpoint for full-FT." }),
    prev_checkpoint: Type.String({
      default: "sft_pilot_iter1",
      description: "Current-best checkpoint (the 'student' for before/eval).",
    }),
  },
  outputs: {
    iteration: Type.Optional(Type.String()),
    focus: Type.Optional(Type.String()),
    dry_run: Type.Optional(Type.Boolean()),
    guardrail_status: Type.Optional(Type.String()),
    promotion_status: Type.Optional(Type.String()),
    checkpoint: Type.Optional(Type.String()),
    candidate_checkpoint: Type.Optional(Type.String()),
    teacher_path: Type.Optional(Type.String()),
    gap_path: Type.Optional(Type.String()),
    reconciled_path: Type.Optional(Type.String()),
    train_examples_path: Type.Optional(Type.String()),
    train_examples_count: Type.Optional(Type.Number()),
    record_path: Type.Optional(Type.String()),
  },
  run: async (ctx) => {
    // Capture the mode flags once per run (env is set by the composition root).
    const DRY = isDry();
    const contaminate = isContaminate();
    const focus = ctx.inputs.focus as Focus;
    const iteration = ctx.inputs.iteration;
    const base = ctx.inputs.base ?? "SmolLM3-3B-Base";
    const prevCheckpoint = ctx.inputs.prev_checkpoint ?? "sft_pilot_iter1";
    const questionsInput = resolve(REPO_ROOT, ctx.inputs.questions);

    /**
     * MEDIUM-10 correction: Atomic 0.9.8's ordinary prompt route can move to
     * the host-selected model after a retryable provider failure, AND initial
     * session creation can silently pick a host-selected model if catalog
     * lookup fails before any turn is sent. Direct `sendUserMessage` closes
     * the first gap but not the second. We now assert the resolved session's
     * model against the exact configured route both before and after the
     * send, and throw (never fall back) on any mismatch or unresolved model.
     * NOTE (unresolved / needs a real, non-DRY run to fully verify — see
     * final report): the exact `provider`/`id` strings the installed SDK
     * resolves for `openai-codex/gpt-5.6-sol:max` and
     * `anthropic/claude-sonnet-5:high` were not exercised against a live
     * catalog in this pass, since real model-backed calls were out of scope
     * for this validation. The parser below is a best-effort match against
     * the `provider/id[:level]` configuration string.
     */
    const parseModelSpec = (spec: string): { provider: string; id: string } => {
      const [providerPart, ...rest] = spec.split("/");
      const idWithLevel = rest.join("/");
      const id = idWithLevel.split(":")[0] ?? idWithLevel;
      return { provider: providerPart ?? spec, id };
    };
    const assertStageModel = (name: string, config: typeof STRICT_REASONING_STAGE_CONFIG | typeof STRICT_TASK_STAGE_CONFIG, resolved: { provider?: string; id?: string } | undefined) => {
      if (!resolved || !resolved.provider || !resolved.id) {
        throw new Error(`[strict-model] stage "${name}" has no resolved model before sending — refusing to trust an unresolved session (config=${config.model})`);
      }
      const expected = parseModelSpec(config.model);
      if (resolved.provider !== expected.provider || resolved.id !== expected.id) {
        throw new Error(
          `[strict-model] stage "${name}" resolved to ${resolved.provider}/${resolved.id}, expected exactly ${config.model} — refusing to proceed (no fallback route is authorized)`,
        );
      }
    };
    const runStrictStage = async (
      name: string,
      prompt: string,
      config: typeof STRICT_REASONING_STAGE_CONFIG | typeof STRICT_TASK_STAGE_CONFIG,
    ): Promise<string> => {
      const stage = ctx.stage(name, config);
      if (DRY) {
        const result = await stage.prompt(prompt);
        return typeof result === "string" ? result : (JSON.stringify(result) ?? "");
      }
      const preModel = (stage as { model?: { provider?: string; id?: string } }).model;
      if (preModel?.provider && preModel?.id) assertStageModel(name, config, preModel);
      await stage.sendUserMessage(prompt);
      const postModel = (stage as { model?: { provider?: string; id?: string } }).model;
      assertStageModel(name, config, postModel);
      return lastAssistantText(stage.messages);
    };

    const iterDir = join(PILOT, `iter${iteration}`);
    const questionsPath = join(iterDir, "questions.json");
    const teacherPath = join(iterDir, "teacher.json");
    const studentPath = join(iterDir, "student.json");
    const gapPath = join(iterDir, "gap.md");
    const reconciledPath = join(iterDir, "reconciled.md");
    const trainExamplesPath = join(iterDir, "train_examples.jsonl");
    const beforePath = join(iterDir, "before.json");
    const afterPath = join(iterDir, "after.json");
    const recordPath = join(iterDir, "record.md");
    const checkpointMarker = join(iterDir, "checkpoint.json");
    const candidateCheckpoint = `sft_pilot_iter${iteration}`;

    // Keep accumulated identity + loop log OUT of the real pilot state on dry runs.
    const accumulatedPath = DRY
      ? join(iterDir, "accumulated_identity.jsonl")
      : join(PILOT, "accumulated_identity.jsonl");
    const loopLogPath = DRY ? join(iterDir, "loop_log.dry.md") : join(PILOT, "loop_log.md");
    // General-branch teacher reads Sina's raw history export (configurable).
    const historyPath = process.env.SINA_HISTORY ?? join(REPO_ROOT, "..", "sina-chat", "data", "personality_general", "history.jsonl");

    // =====================================================================
    // STAGE 1 — pose (plain TS: make state dir, stage the questions file)
    // =====================================================================
    banner(1, "pose");
    ensureDir(iterDir);
    if (existsSync(questionsInput)) {
      writeText(questionsPath, readText(questionsInput));
    } else if (DRY) {
      writeText(
        questionsPath,
        JSON.stringify(
          ["Who are you?", "What company do you work for?", "What certification do you hold?", "What are you building?"],
          null,
          2,
        ),
      );
      console.log(`[pose] DRY_RUN: source questions missing, wrote a 4-question stub → ${questionsPath}`);
    } else {
      throw new Error(`questions file not found: ${questionsInput}`);
    }
    const questions = loadQuestions(questionsPath);
    if (DRY) seedFakeAccumulated(accumulatedPath);
    writeText(
      loopLogPath,
      `${readText(loopLogPath)}\n## iter${iteration} (${focus})${DRY ? " [dry-run]" : ""} started ${new Date().toISOString()}\n`,
    );
    console.log(`[pose] iter dir: ${iterDir}\n[pose] ${questions.length} questions.`);

    // =====================================================================
    // STAGE 2 — teacher (tiered branch on focus)
    // =====================================================================
    if (focus === "identity") {
      // -------- HUMAN GATE #1: browser teacher capture --------
      banner("2", "teacher (identity → HUMAN GATE #1: browser capture)");
      let clean = false;
      for (let attempt = 1; attempt <= GATE1_MAX_ATTEMPTS && !clean; attempt++) {
        if (DRY) writeFakeTeacher(questions, teacherPath, contaminate && attempt === 1);

        const gateMsg = [
          `HUMAN GATE #1 — Teacher capture (identity), iteration ${iteration}, attempt ${attempt}.`,
          "",
          "In a SEPARATE terminal, run the browser teacher capture:",
          `    ${SINA_PY} ${ASK_TEACHER_PY} ${questionsPath} ${teacherPath}`,
          "",
          "Keep the visible Chrome tab logged into the ChatGPT project, and CLEAR any Cloudflare",
          "'Just a moment…' wall when it appears. When teacher.json is fully captured,",
          "type 'done' to continue — or 'abort' to stop this iteration.",
        ].join("\n");
        const answer = (await ctx.ui.input(gateMsg)).trim();
        if (/^abort/i.test(answer)) {
          ctx.exit({ status: "cancelled", reason: "operator aborted Gate #1" });
        }

        if (!existsSync(teacherPath)) {
          console.log(`[gate#1] ${teacherPath} not found yet — re-opening the gate.`);
          continue;
        }
        let teacher: TeacherEntry[];
        try {
          teacher = JSON.parse(readText(teacherPath)) as TeacherEntry[];
        } catch (e) {
          console.log(`[gate#1] teacher.json is not valid JSON (${(e as Error).message}) — re-opening the gate.`);
          continue;
        }
        if (teacherIsEmpty(teacher)) {
          console.log("[gate#1] teacher.json is empty — re-opening the gate.");
          continue;
        }
        const contam = firstContamination(teacher);
        if (contam) {
          console.log(`[gate#1] ⚠ CONTAMINATED teacher.json ("…${contam}…") — re-opening the gate (never train on this).`);
          continue;
        }
        clean = true;
        console.log(`[gate#1] teacher.json validated clean (${teacher.length} answers).`);
      }
      if (!clean) {
        ctx.exit({ status: "blocked", reason: `Gate #1 could not obtain a clean teacher.json after ${GATE1_MAX_ATTEMPTS} attempts` });
      }
    } else {
      // -------- general → local-LLM teacher (task/tool stage) --------
      banner("2", "teacher (general → local-LLM teacher)");
      if (DRY) writeFakeTeacher(questions, teacherPath, false);
      await runStrictStage(
        "local-teacher",
        localTeacherPrompt({ questionsPath, historyPath, teacherPath }),
        STRICT_TASK_STAGE_CONFIG,
      );
      if (!existsSync(teacherPath)) {
        throw new Error(`local-teacher stage did not produce ${teacherPath}`);
      }
      const teacher = JSON.parse(readText(teacherPath)) as TeacherEntry[];
      const contam = firstContamination(teacher);
      if (contam) {
        ctx.exit({ status: "blocked", reason: `local teacher produced contaminated output ("…${contam}…")` });
      }
      console.log(`[local-teacher] teacher.json validated (${teacher.length} answers).`);
    }

    // =====================================================================
    // STAGE 3 — student_infer (plain TS: generate with prev_checkpoint)
    // =====================================================================
    banner(3, "student_infer");
    if (DRY) {
      writeFakeStudent(questions, studentPath);
      console.log(`[student_infer] DRY_RUN: wrote fake student.json (${questions.length} answers).`);
    } else {
      // Real: local greedy inference with the current-best checkpoint. prev_checkpoint
      // is a Volume subdir name; resolve it to the LOCAL pulled dir for on-machine infer.
      const studentCkpt = resolveLocalCheckpoint(prevCheckpoint);
      console.log(`[student_infer] prev_checkpoint=${prevCheckpoint} → local checkpoint ${studentCkpt}`);
      sh(SINA_PY, [STUDENT_INFER_PY, "--checkpoint", studentCkpt, "--questions", questionsPath, "--out", studentPath]);
    }

    // =====================================================================
    // STAGE 4 — diagnose_gap (reasoning stage)
    // =====================================================================
    banner(4, "diagnose_gap");
    if (DRY) writeFakeGap(gapPath);
    await runStrictStage(
      "diagnose_gap",
      diagnoseGapPrompt({ teacherPath, studentPath, gapPath }),
      STRICT_REASONING_STAGE_CONFIG,
    );
    if (!existsSync(gapPath)) throw new Error(`diagnose_gap did not produce ${gapPath}`);
    console.log(`[diagnose_gap] gap.md written (${readText(gapPath).length} chars).`);

    // =====================================================================
    // STAGE 5 — HUMAN GATE #2: reconciliation
    // =====================================================================
    banner("5", "HUMAN GATE #2: reconciliation");
    const teacherForFacts = JSON.parse(readText(teacherPath)) as TeacherEntry[];
    const factsSummary = teacherForFacts
      .slice(0, 6)
      .map((t) => `- Q: ${t.question}\n  A: ${String(t.teacher ?? "").slice(0, 200)}`)
      .join("\n");
    const gate2Msg = [
      `HUMAN GATE #2 — Reconciliation, iteration ${iteration}.`,
      "",
      `Diagnosed gap (${gapPath}):`,
      readText(gapPath).slice(0, 1400),
      "",
      "Teacher ground-truth facts:",
      factsSummary,
      "",
      "Enter Sina's ground-truth corrections/confirmations (these become reconciled.md and are",
      "AUTHORITATIVE for what we train on — this is the QA that caught the 'I'm ChatGPT' + grad-studies",
      "errors). Type 'confirm' to accept the teacher facts as-is, or paste corrections.",
    ].join("\n");
    const corrections = (await ctx.ui.input(gate2Msg)).trim();
    writeText(
      reconciledPath,
      [
        `# Reconciled ground truth — iteration ${iteration}`,
        "",
        `Source gap: ${gapPath}`,
        `Captured: ${new Date().toISOString()}`,
        "",
        "## Sina's corrections / confirmations (authoritative)",
        corrections || "(confirmed teacher facts as-is)",
        "",
        "## Teacher facts referenced",
        factsSummary,
      ].join("\n"),
    );
    console.log(`[gate#2] reconciled.md written (${readText(reconciledPath).length} chars).`);

    // =====================================================================
    // STAGE 6 — design_examples (task/tool stage) + JSONL validation (plain TS)
    // =====================================================================
    banner(6, "design_examples");
    if (DRY) writeFakeTrainExamples(trainExamplesPath);
    await runStrictStage(
      "design_examples",
      designExamplesPrompt({
        teacherPath,
        gapPath,
        reconciledPath,
        accumulatedPath,
        trainExamplesPath,
      }),
      STRICT_TASK_STAGE_CONFIG,
    );
    const jsonl = validateChatJsonl(trainExamplesPath);
    if (!jsonl.ok) {
      ctx.exit({ status: "blocked", reason: `train_examples.jsonl failed validation: ${jsonl.error}` });
    }
    const appended = appendJsonl(accumulatedPath, trainExamplesPath);
    console.log(
      `[design_examples] train_examples.jsonl valid (${jsonl.count} rows); appended ${appended} to ${basename(accumulatedPath)}.`,
    );

    // =====================================================================
    // STAGE 7 — train_checkpoint (plain TS: audit-manifest gate, CPU loss-mask
    // gate, then full-FT). HIGH-3 correction: real training now requires
    // Stage 0/Stage 1 audit manifests to exist and fails visibly otherwise —
    // it no longer silently trains on unaudited, newly-authored rows.
    // =====================================================================
    banner(7, "train_checkpoint");
    if (DRY) {
      writeFakeCheckpointMarker(checkpointMarker, candidateCheckpoint, base);
      console.log(`[train] DRY_RUN: wrote fake checkpoint marker → ${checkpointMarker} (${candidateCheckpoint}).`);
    } else {
      const manifests = checkAuditManifests();
      if (!manifests.ok) {
        ctx.exit({
          status: "blocked",
          reason:
            `real train_checkpoint blocked: research-first Stage 0/Stage 1 audit manifest(s) missing: ${manifests.missing.join(", ")}. ` +
            "The hand-authored identity pilot exemption covers only frozen pre-existing files, not rows design_examples just wrote " +
            "(specs/j-space-reasoning-objective.md §11 correction). Complete Stage 0 (probe battery + lens validation) and Stage 1 " +
            "(per-source audit) per research/j-space-curriculum-landscape.md §8.1-8.2 and write both manifest files before retrying.",
        });
      }
      // Generic iter<N>: modal_sft_loop.py reads the accumulated set / iteration /
      // output dir from CLI args. Paths are pilot-relative (the whole pilot/ dir is
      // mounted read-only into the Modal image).
      const accRel = relative(PILOT, accumulatedPath);
      console.log(`[train] CPU loss-mask validation gate → ${MODAL_SCRIPT}::validate (iter${iteration})`);
      sh(SINA_PY, ["-m", "modal", "run", `${MODAL_SCRIPT}::validate`,
        "--iteration", iteration, "--accumulated", accRel]);
      console.log(`[train] full-FT from ${base} → ${candidateCheckpoint} (${MODAL_SCRIPT}::train)`);
      sh(SINA_PY, ["-m", "modal", "run", `${MODAL_SCRIPT}::train`,
        "--iteration", iteration, "--accumulated", accRel, "--output-dir", candidateCheckpoint]);
      writeFakeCheckpointMarker(checkpointMarker, candidateCheckpoint, base);
    }

    // =====================================================================
    // STAGE 8 — evaluate (plain TS Modal before/after) + judge (reasoning stage)
    // =====================================================================
    banner(8, "evaluate + judge");
    if (DRY) {
      writeFakeBeforeAfter(questions, beforePath, afterPath);
      console.log("[evaluate] DRY_RUN: wrote fake before.json/after.json.");
    } else {
      // Generic iter<N>: eval BEFORE(prev_checkpoint) vs AFTER(candidateCheckpoint) on
      // this iteration's questions (pilot-relative) + the capability canary.
      const qRel = relative(PILOT, questionsPath);
      console.log(`[evaluate] Modal before/after generate → ${MODAL_SCRIPT}::eval_pilot (iter${iteration})`);
      sh(SINA_PY, ["-m", "modal", "run", `${MODAL_SCRIPT}::eval_pilot`,
        "--iteration", iteration, "--questions", qRel,
        "--prev-checkpoint", prevCheckpoint, "--output-dir", candidateCheckpoint]);
      // eval_pilot writes pilot/iter<N>_before.json + iter<N>_after.json.
      adoptIfExists(join(PILOT, `iter${iteration}_before.json`), beforePath);
      adoptIfExists(join(PILOT, `iter${iteration}_after.json`), afterPath);
    }
    if (DRY) writeFakeRecord(recordPath, iteration, candidateCheckpoint);
    await runStrictStage(
      "judge",
      judgePrompt({ beforePath, afterPath, teacherPath, gapPath, reconciledPath, recordPath }),
      STRICT_REASONING_STAGE_CONFIG,
    );
    if (!existsSync(recordPath)) throw new Error(`judge did not produce ${recordPath}`);
    const judgeCheck = validateJudgeRecord(readText(recordPath));
    if (!judgeCheck.ok) {
      ctx.exit({ status: "blocked", reason: `judge record.md failed the required guardrail-schema check: ${judgeCheck.error}` });
    }
    console.log(`[judge] record.md written and schema-validated (${readText(recordPath).length} chars).`);

    // =====================================================================
    // STAGE 9 — decide_next (guardrail-only status; NEVER promotes).
    // CRITICAL-1 correction: a passing guardrail run is recorded as
    // guardrails_passed/guardrails_failed and NEVER replaces currentBest.
    // No validated before/after J-Space artifact exists (no read_jspace
    // stage), so promotion is architecturally blocked, not merely advised
    // against — this is not a model decision to get right or wrong.
    // =====================================================================
    banner(9, "decide_next (guardrail-only; promotion blocked pending J-Space artifact)");
    if (DRY) {
      const judgePassed = /guardrail verdict:\s*pass/i.test(readText(recordPath));
      writeFakeDecideBlock(recordPath, judgePassed);
    } else {
      await runStrictStage("decide_next", decidePrompt({ recordPath }), STRICT_REASONING_STAGE_CONFIG);
    }
    const recordText = readText(recordPath);
    const decideCheck = validateDecideRecord(recordText);
    if (!decideCheck.ok) {
      ctx.exit({ status: "blocked", reason: `decide_next record.md failed the required guardrail-schema check: ${decideCheck.error}` });
    }
    const guardrailStatus = guardrailStatusFromRecord(recordText);
    // currentBest NEVER moves in this workflow: no read_jspace artifact exists to
    // validate a promotion against (specs/j-space-reasoning-objective.md §10.1).
    const currentBest = prevCheckpoint;
    const promotionStatus = "blocked_pending_jspace_artifact";
    writeText(
      loopLogPath,
      `${readText(loopLogPath)}\n## iter${iteration} (${focus})${DRY ? " [dry-run]" : ""} finished ${new Date().toISOString()}\n` +
        `- guardrail_status: ${guardrailStatus}\n- promotion_status: ${promotionStatus}\n` +
        `- current-best checkpoint (unchanged): ${currentBest}\n- candidate checkpoint (not promoted): ${candidateCheckpoint}\n` +
        `- train_examples: ${jsonl.count} rows (accumulated ${basename(accumulatedPath)})\n`,
    );
    console.log(
      `[decide_next] guardrail_status=${guardrailStatus} promotion_status=${promotionStatus} current-best=${currentBest} (candidate ${candidateCheckpoint} retained, not promoted). loop log: ${loopLogPath}`,
    );

    return {
      iteration,
      focus,
      dry_run: DRY,
      guardrail_status: guardrailStatus,
      promotion_status: promotionStatus,
      checkpoint: currentBest,
      candidate_checkpoint: candidateCheckpoint,
      teacher_path: teacherPath,
      gap_path: gapPath,
      reconciled_path: reconciledPath,
      train_examples_path: trainExamplesPath,
      train_examples_count: jsonl.count,
      record_path: recordPath,
    };
  },
});
