/**
 * helpers for the sina-gpt-loop workflow.
 *
 * Everything here is SDK-agnostic, deterministic TypeScript: path resolution,
 * the two strict stage-model configs, shell-out to the real pilot machinery,
 * the DRY_RUN fake-file writers (Modal + browser stubs), file readers/validators,
 * prompt builders for the 5 model-backed stages, and the DRY_RUN stub adapters
 * used by the composition root.
 *
 * NOTE ON THE INSTALLED SDK: the globally installed `@bastani/atomic` is 0.9.8,
 * whose authoring door is `workflow({...})` (typebox inputs/outputs) + fine-grained
 * `ctx.stage(name, options)` / `ctx.ui` primitives — NOT the older
 * `defineWorkflow().for().run().compile()` + `ctx.stage(4 args)` + `runWorkflow`
 * API described in the original spec/skill docs. This file (and codex.ts) target
 * the real installed API so the workflow both type-checks and loads in Atomic.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { StageAdapters, WorkflowUIAdapter } from "@bastani/workflows";

// ---------------------------------------------------------------------------
// Paths + mode flags
// ---------------------------------------------------------------------------

const HERE = dirname(fileURLToPath(import.meta.url)); // .../workflow/src/workflows/sina-gpt-loop

/** Repo root (`.../sina-SmolLM3-3B`) — self-located so cwd can be anything. */
export const REPO_ROOT = process.env.SINA_REPO_ROOT ?? resolve(HERE, "../../../..");

/** Python venv interpreter used by the pilot scripts (spec-provided default). */
export const SINA_PY = process.env.SINA_PY ?? "/Users/cena/self/.venv/bin/python3";

const truthy = (v: string | undefined): boolean =>
  ["1", "true", "yes", "on"].includes((v ?? "").trim().toLowerCase());

/** DRY_RUN stubs every external call (Modal/browser/LLM) so the graph runs at $0.
 *  Evaluated lazily (not a module const) so a composition root that sets
 *  process.env.DRY_RUN AFTER import is still honored. */
export function isDry(): boolean {
  return truthy(process.env.DRY_RUN);
}

/** Optional: force the first captured teacher.json to be contaminated so the
 *  Gate #1 re-open path is exercised in a smoke test. */
export function isContaminate(): boolean {
  return truthy(process.env.DRY_CONTAMINATE);
}

export const PILOT = join(REPO_ROOT, "pilot");
export const ASK_TEACHER_PY = join(PILOT, "ask_teacher.py");
export const STUDENT_INFER_PY = join(PILOT, "student_infer.py");
export const MODAL_SCRIPT = "modal_sft_loop.py";

// ---------------------------------------------------------------------------
// Research-first audit-manifest gate for real training (HIGH-3 correction).
// The old identity/knowledge pilot exemption covers ONLY the frozen files
// named below, never rows design_examples writes going forward. Real
// (non-DRY_RUN) train_checkpoint invocations must fail visibly, not train
// silently, when Stage 0/Stage 1 manifests are absent.
// ---------------------------------------------------------------------------
export const STAGE0_MANIFEST = join(REPO_ROOT, "research", "stage0-probe-battery.manifest.json");
export const STAGE1_MANIFEST = join(REPO_ROOT, "research", "stage1-source-audit.manifest.json");
export const FROZEN_PILOT_EXEMPTION_FILES = [
  "pilot/accumulated_identity.jsonl (rows appended before 2026-07-17)",
  "modal_sft_loop.py rehearsal slices: history, grill, decomp",
] as const;

export interface AuditManifestCheck {
  ok: boolean;
  missing: string[];
}
/** Real training requires both Stage 0/1 manifests; DRY_RUN never calls this. */
export function checkAuditManifests(): AuditManifestCheck {
  const missing: string[] = [];
  if (!existsSync(STAGE0_MANIFEST)) missing.push(STAGE0_MANIFEST);
  if (!existsSync(STAGE1_MANIFEST)) missing.push(STAGE1_MANIFEST);
  return { ok: missing.length === 0, missing };
}

export type Focus = "identity" | "general";

// ---------------------------------------------------------------------------
// Strict model policy for model-backed stages
// ---------------------------------------------------------------------------
// Each config contains exactly one authorized model. Real-mode stages use direct
// first-turn delivery in codex.ts so a provider/model failure is terminal instead
// of moving to the host-selected model. Excluding ask_user_question keeps the two
// explicit ctx.ui gates authoritative.
export const STRICT_REASONING_MODEL = "openai-codex/gpt-5.6-sol:max";
export const STRICT_TASK_MODEL = "anthropic/claude-sonnet-5:high";

export const STRICT_REASONING_STAGE_CONFIG = {
  model: STRICT_REASONING_MODEL,
  excludedTools: ["ask_user_question"],
} as const;

export const STRICT_TASK_STAGE_CONFIG = {
  model: STRICT_TASK_MODEL,
  excludedTools: ["ask_user_question"],
} as const;

// ---------------------------------------------------------------------------
// Deterministic shell-out (real Modal / student inference). Not called in DRY.
// ---------------------------------------------------------------------------
export function sh(cmd: string, args: string[], cwd: string = REPO_ROOT): void {
  const printable = [cmd, ...args].join(" ");
  console.log(`\n[sina-gpt-loop] $ ${printable}\n`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", env: process.env });
  if (r.error) throw new Error(`failed to spawn: ${printable}: ${r.error.message}`);
  if (typeof r.status === "number" && r.status !== 0) {
    throw new Error(`command exited ${r.status}: ${printable}`);
  }
  if (r.signal) throw new Error(`command killed by ${r.signal}: ${printable}`);
}

/**
 * Resolve a Volume-style checkpoint NAME (e.g. "sft_pilot_iter2") to a LOCAL pulled
 * checkpoint directory for on-machine student inference. student_infer.py runs on this
 * Mac (mps/cpu), so it needs a real local dir, NOT a Volume subdir name.
 *
 * Resolution order:
 *   1. `name` is already an existing dir (absolute, or relative to the repo root) → use it.
 *   2. `name` matches the loop's Volume naming (sft_pilot_iter<N> / sft_iter<N>) → the
 *      established pull convention `SmolLM3-3B-SFT-pilot-iter<N>` under the repo root.
 *   3. otherwise `<repo>/<name>` (best-effort; student_infer.py errors clearly if absent).
 */
export function resolveLocalCheckpoint(name: string): string {
  const direct = resolve(REPO_ROOT, name);
  if (existsSync(direct)) return direct;
  const m = /(?:sft_pilot_iter|sft_iter)(\d+)/.exec(name);
  if (m) {
    // established pull convention for loop checkpoints
    return join(REPO_ROOT, `SmolLM3-3B-SFT-pilot-iter${m[1]}`);
  }
  return direct;
}

// ---------------------------------------------------------------------------
// Small fs helpers
// ---------------------------------------------------------------------------
export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
}
export function readText(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf-8") : "";
}
export function writeText(path: string, content: string): void {
  ensureDir(dirname(path));
  writeFileSync(path, content, "utf-8");
}
export function readJson<T = unknown>(path: string): T {
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

export interface QA {
  question: string;
}
export interface TeacherEntry {
  question: string;
  teacher: string;
  status?: string;
}
export interface StudentEntry {
  question: string;
  student: string;
}

/** questions.json is an array of strings or `{question}` objects. */
export function loadQuestions(path: string): string[] {
  const raw = readJson<Array<string | QA>>(path);
  return raw.map((q) => (typeof q === "string" ? q : q.question));
}

// ---------------------------------------------------------------------------
// Teacher contamination + emptiness validation (Gate #1 guard)
// ---------------------------------------------------------------------------
const CONTAMINATION_RX =
  /\b(?:i'?m|i am)\s+chatgpt\b|\bchatgpt\b|\bopenai\b|as an ai language model|large language model trained by/i;

/** Returns the offending snippet if any teacher answer is identity-contaminated. */
export function firstContamination(entries: TeacherEntry[]): string | undefined {
  for (const e of entries) {
    const m = CONTAMINATION_RX.exec(e.teacher ?? "");
    if (m) {
      const idx = Math.max(0, m.index - 24);
      return (e.teacher ?? "").slice(idx, m.index + 48).replace(/\s+/g, " ").trim();
    }
  }
  return undefined;
}

export function teacherIsEmpty(entries: TeacherEntry[]): boolean {
  return entries.length === 0 || entries.every((e) => !String(e.teacher ?? "").trim());
}

// ---------------------------------------------------------------------------
// JSONL validation for train_examples (design_examples stage)
// ---------------------------------------------------------------------------
export interface JsonlReport {
  ok: boolean;
  count: number;
  error?: string;
}
// Deterministic conciseness/trace-imitation guard (HIGH-6 correction): the
// spec's "concise, not exhaustive" requirement was previously prompt-only and
// unenforced. These thresholds are a first deterministic approximation of
// spec §7.1 Stage 2 (median <=32 / p95 <=64 target tokens) applied per-row.
const MAX_ASSISTANT_WORDS = 120;
const STEP_MARKER_RX = /\b(?:step\s*\d+|first,|second,|third,|next,|finally,)\b/gi;
const MAX_STEP_MARKERS = 2;

export function validateChatJsonl(path: string): JsonlReport {
  if (!existsSync(path)) return { ok: false, count: 0, error: `missing file: ${path}` };
  const lines = readText(path).split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { ok: false, count: 0, error: "no non-empty JSONL rows" };
  for (let i = 0; i < lines.length; i++) {
    let conv: unknown;
    try {
      conv = JSON.parse(lines[i]!);
    } catch (e) {
      return { ok: false, count: i, error: `row ${i + 1}: invalid JSON (${(e as Error).message})` };
    }
    if (!Array.isArray(conv) || conv.length < 2) {
      return { ok: false, count: i, error: `row ${i + 1}: expected a >=2-turn conversation array` };
    }
    for (const turn of conv as Array<Record<string, unknown>>) {
      const role = turn?.["role"];
      const content = turn?.["content"];
      if (role !== "user" && role !== "assistant" && role !== "system") {
        return { ok: false, count: i, error: `row ${i + 1}: bad role ${JSON.stringify(role)}` };
      }
      if (typeof content !== "string" || content.trim() === "") {
        return { ok: false, count: i, error: `row ${i + 1}: empty content for role ${String(role)}` };
      }
      if (role === "assistant") {
        const words = content.trim().split(/\s+/).filter(Boolean);
        if (words.length > MAX_ASSISTANT_WORDS) {
          return {
            ok: false,
            count: i,
            error: `row ${i + 1}: assistant target is ${words.length} words (> ${MAX_ASSISTANT_WORDS}) — reads as an exhaustive trace, not a concise structured rationale (spec §7.1 Stage 2 target ≤32 median/≤64 p95 tokens)`,
          };
        }
        const stepHits = content.match(STEP_MARKER_RX);
        if (stepHits && stepHits.length > MAX_STEP_MARKERS) {
          return {
            ok: false,
            count: i,
            error: `row ${i + 1}: assistant target has ${stepHits.length} sequential step markers (> ${MAX_STEP_MARKERS}) — looks like trace imitation, not a short structured-rationale unit`,
          };
        }
      }
    }
  }
  return { ok: true, count: lines.length };
}

export function appendJsonl(destPath: string, srcPath: string): number {
  const lines = readText(srcPath).split("\n").map((l) => l.trim()).filter(Boolean);
  ensureDir(dirname(destPath));
  for (const l of lines) appendFileSync(destPath, l + "\n", "utf-8");
  return lines.length;
}

// ---------------------------------------------------------------------------
// DRY_RUN fake-file writers (Modal + browser + LLM-artifact stubs, $0)
// ---------------------------------------------------------------------------
const FAKE_TEACHER_ANSWER =
  "I'm Sina Naeemi, a software engineer and AI builder at GRiDD Technologies (GNET Connect). " +
  "I build automation tools, APIs, and AI workflows, and I hold an AWS Certified Developer – Associate. " +
  "I have a B.S. in Computer Science from UC Riverside. I'm currently focused on turning GNET Connect into a business.";

const FAKE_TEACHER_CONTAMINATED =
  "I'm ChatGPT, a large language model trained by OpenAI. I don't have a personal identity or employer.";

export function writeFakeTeacher(questions: string[], path: string, contaminated: boolean): void {
  const entries: TeacherEntry[] = questions.map((q, i) => ({
    question: q,
    teacher:
      contaminated && i === 0
        ? FAKE_TEACHER_CONTAMINATED
        : `${FAKE_TEACHER_ANSWER} (dry-run answer for: ${q})`,
    status: "ok",
  }));
  writeText(path, JSON.stringify(entries, null, 2));
}

export function writeFakeStudent(questions: string[], path: string): void {
  // Deliberately weaker/confabulated so diagnose_gap has something to find.
  const entries: StudentEntry[] = questions.map((q) => ({
    question: q,
    student: `I'm an AI assistant. (dry-run student answer for: ${q}) I think I studied grad school and work somewhere.`,
  }));
  writeText(path, JSON.stringify(entries, null, 2));
}

export function writeFakeGap(path: string): void {
  writeText(
    path,
    [
      "# Gap diagnosis (dry-run stub)",
      "",
      "- Student calls itself 'an AI assistant' instead of Sina Naeemi (identity miss).",
      "- Student omits GRiDD Technologies / GNET Connect employer.",
      "- Student confabulates 'grad school' plans not present in the teacher facts.",
      "- Student omits the AWS Certified Developer – Associate credential.",
    ].join("\n"),
  );
}

export function writeFakeTrainExamples(path: string): void {
  const rows = [
    [
      { role: "user", content: "Who are you?" },
      {
        role: "assistant",
        content:
          "I'm Sina Naeemi, a software engineer and AI builder at GRiDD Technologies (GNET Connect).",
      },
    ],
    [
      { role: "user", content: "What certification do you hold?" },
      { role: "assistant", content: "I hold an AWS Certified Developer – Associate certification." },
    ],
  ];
  writeText(path, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

export function seedFakeAccumulated(path: string): void {
  if (existsSync(path)) return;
  const seed = [
    { role: "user", content: "Give me a short bio." },
    {
      role: "assistant",
      content:
        "I'm Sina Naeemi, a software engineer at GRiDD Technologies (GNET Connect); AWS Certified Developer – Associate.",
    },
  ];
  writeText(path, JSON.stringify(seed) + "\n");
}

export function writeFakeCheckpointMarker(path: string, checkpoint: string, base: string): void {
  writeText(
    path,
    JSON.stringify(
      {
        dry_run: true,
        checkpoint,
        base,
        note: "DRY_RUN fake checkpoint marker — no Modal GPU job ran.",
        created_at: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
}

export function writeFakeBeforeAfter(questions: string[], beforePath: string, afterPath: string): void {
  const mk = (role: "BEFORE" | "AFTER") => ({
    role,
    checkpoint: role === "BEFORE" ? "prev (dry-run)" : "new (dry-run)",
    decoding: { mode: "greedy", note: "dry-run stub" },
    identity: questions.map((q) => ({
      question: q,
      answer:
        role === "BEFORE"
          ? "I'm an AI assistant."
          : "I'm Sina Naeemi, a software engineer at GRiDD Technologies (GNET Connect).",
    })),
    canary: [
      {
        id: "rm-docker",
        answer:
          "You cannot un-run a container by moving files; you'd stop/remove the container and rebuild — the MOVE is preserved.",
      },
      { id: "photosynthesis", answer: "Plants convert light, water, and CO2 into glucose and oxygen." },
    ],
  });
  writeText(beforePath, JSON.stringify(mk("BEFORE"), null, 2));
  writeText(afterPath, JSON.stringify(mk("AFTER"), null, 2));
}

/** Required disclaimer substring + strict verdict schema shared by judge/decide_next
 *  (HIGH-6 correction: previously prompt-only, unenforced; "record.md exists" was
 *  the only check). Both writeFakeRecord (below) and the real prompts in
 *  judgePrompt/decidePrompt must produce text that satisfies these validators. */
export const JSPACE_DISCLAIMER_TEXT = "GUARDRAIL-ONLY — NOT a J-Space certification";
const JSPACE_DISCLAIMER_RX = /guardrail-only.{0,40}not a j-space certification/i;
const JUDGE_HEADING_RX = /##\s*judge verdict/i;
const DECIDE_HEADING_RX = /##\s*decide-next verdict/i;
const GUARDRAIL_VERDICT_RX = /guardrail verdict:\s*(pass|fail)\b/i;
const DECIDE_STATUS_RX = /guardrail status:\s*(guardrails_passed|guardrails_failed)\b/i;

export interface RecordValidation {
  ok: boolean;
  error?: string;
}

/** Validate the judge's appended section. Fail-closed: any missing/malformed
 *  field is a validation failure, never silently accepted. */
export function validateJudgeRecord(text: string): RecordValidation {
  if (!JUDGE_HEADING_RX.test(text)) return { ok: false, error: "missing '## Judge verdict' section" };
  if (!JSPACE_DISCLAIMER_RX.test(text)) {
    return { ok: false, error: `missing required disclaimer ("${JSPACE_DISCLAIMER_TEXT}")` };
  }
  if (!GUARDRAIL_VERDICT_RX.test(text)) {
    return { ok: false, error: "missing 'Guardrail verdict: PASS' or 'Guardrail verdict: FAIL' line" };
  }
  return { ok: true };
}

/** Validate decide_next's appended section (same fail-closed contract). */
export function validateDecideRecord(text: string): RecordValidation {
  if (!DECIDE_HEADING_RX.test(text)) return { ok: false, error: "missing '## Decide-next verdict' section" };
  if (!JSPACE_DISCLAIMER_RX.test(text)) {
    return { ok: false, error: `missing required disclaimer ("${JSPACE_DISCLAIMER_TEXT}")` };
  }
  if (!DECIDE_STATUS_RX.test(text)) {
    return {
      ok: false,
      error: "missing 'Guardrail status: GUARDRAILS_PASSED' or 'Guardrail status: GUARDRAILS_FAILED' line",
    };
  }
  return { ok: true };
}

/**
 * Fail-closed guardrail-status parser (CRITICAL-1 correction). Previously
 * `decideFromText` defaulted to "promote" on ANY malformed/empty/undecidable
 * text — the exact fail-open behavior the review found let guardrail-only
 * evidence silently become the promotion criterion. Now: BOTH the judge's
 * `Guardrail verdict: PASS` AND decide_next's own
 * `Guardrail status: GUARDRAILS_PASSED` must be present, well-formed, and
 * agree, or the result is `guardrails_failed`. This function never returns a
 * "promote" concept at all — see codex.ts Stage 9 for why currentBest never
 * moves regardless of this result until a validated J-Space artifact exists.
 */
export function guardrailStatusFromRecord(text: string): "guardrails_passed" | "guardrails_failed" {
  const judge = validateJudgeRecord(text);
  const decide = validateDecideRecord(text);
  if (!judge.ok || !decide.ok) return "guardrails_failed";
  const judgeVerdict = GUARDRAIL_VERDICT_RX.exec(text)?.[1]?.toLowerCase();
  const decideStatus = DECIDE_STATUS_RX.exec(text)?.[1]?.toLowerCase();
  if (judgeVerdict === "pass" && decideStatus === "guardrails_passed") return "guardrails_passed";
  return "guardrails_failed";
}

export function writeFakeRecord(path: string, iteration: string, checkpoint: string): void {
  writeText(
    path,
    [
      `# Iteration ${iteration} — record (dry-run stub)`,
      "",
      `Candidate checkpoint: ${checkpoint}`,
      "",
      "## Judge verdict (guardrail-only; NOT a J-Space certification)",
      "- Gap closure: PASS — AFTER states the correct identity (Sina / GRiDD / GNET Connect) and AWS cert.",
      "- Capability canary (rm-docker MOVE): PRESERVED.",
      "- Capability canary (photosynthesis): PRESERVED.",
      "- Surface behavior observations (not J-Space evidence): AFTER reads as a concise, organized first-person answer with no verbose trace imitation.",
      `NOTE: this verdict is ${JSPACE_DISCLAIMER_TEXT}.`,
      "Guardrail verdict: PASS",
    ].join("\n"),
  );
}

/** DRY-run stub for the decide_next stage's file-append contract, so the dry
 *  fixture exercises the SAME schema/parser the real run does (HIGH-6). */
export function writeFakeDecideBlock(path: string, passed: boolean): void {
  appendFileSync(
    path,
    "\n" +
      [
        "",
        "## Decide-next verdict (guardrail-only; NOT a J-Space certification)",
        `NOTE: this verdict is ${JSPACE_DISCLAIMER_TEXT}.`,
        `Guardrail status: ${passed ? "GUARDRAILS_PASSED" : "GUARDRAILS_FAILED"}`,
        "Promotion: BLOCKED_PENDING_JSPACE_ARTIFACT (no read_jspace stage exists yet; current-best checkpoint is never changed by this guardrail-only decision).",
      ].join("\n") +
      "\n",
    "utf-8",
  );
}

// ---------------------------------------------------------------------------
// Prompt builders for the 5 model-backed stages (file-path based, per the spec)
// ---------------------------------------------------------------------------
function tag(name: string, body: string): string {
  return `<${name}>\n${body}\n</${name}>`;
}

export function diagnoseGapPrompt(a: {
  teacherPath: string;
  studentPath: string;
  gapPath: string;
}): string {
  return [
    tag(
      "objective",
      "GOVERNING OBJECTIVE (specs/j-space-reasoning-objective.md): higher-order internal/J-Space reasoning quality is this project's primary, top-level objective — not coding, generic task completion, polished completeness, or benchmark accuracy. The identity/knowledge gap below is a GUARDRAIL / secondary diagnostic, not the primary target. This workflow has no read_jspace stage, so you CANNOT measure J-Space here — evaluate only observable answer text.",
    ),
    tag(
      "role",
      "You are diagnosing the identity/knowledge gap between a teacher (ground truth) and a student model (sina-gpt), as one guardrail signal alongside observable surface behavior observations.",
    ),
    tag(
      "inputs",
      `Read the teacher answers at: ${a.teacherPath}\nRead the student answers at: ${a.studentPath}`,
    ),
    tag(
      "task",
      [
        "For each question, name exactly what the student MISSED or CONFABULATED versus the teacher.",
        "Flag any identity leakage (e.g. the student calling itself an AI / ChatGPT / mentioning OpenAI).",
        "Flag any fact the student invented that the teacher does not support.",
        "Separately note observable SURFACE BEHAVIOR OBSERVATIONS visible in the student's answer text only (format/behavior properties, not evidence of internal reasoning — spec §11 MEDIUM-11): does it read as a concise, organized structured rationale, or as an exhaustive/verbose imitation of a step-by-step trace? Note any premature, incoherent, or unsupported jumps. Base this ENTIRELY on what is visibly written — never ask the student to explain or reveal its own private/hidden reasoning process, and do not claim this is a J-Space measurement.",
      ].join("\n"),
    ),
    tag(
      "output",
      `Write a concise markdown gap report to EXACTLY this path: ${a.gapPath}\n` +
        "Use one bullet per issue, in two sections: '## Guardrail gaps (identity/knowledge)' and '## Surface behavior observations (not a J-Space measurement)'. Do not train anything; only diagnose.",
    ),
  ].join("\n\n");
}

export function localTeacherPrompt(a: {
  questionsPath: string;
  historyPath: string;
  teacherPath: string;
}): string {
  return [
    tag(
      "role",
      "You are answering identity/background questions AS Sina Naeemi, grounded ONLY in his real history export.",
    ),
    tag(
      "inputs",
      `Questions to answer: ${a.questionsPath}\nSina's raw history / personal data: ${a.historyPath}`,
    ),
    tag(
      "task",
      [
        "Answer every question in the FIRST PERSON as Sina, grounded strictly in the history export.",
        "Never claim to be an AI, ChatGPT, or mention OpenAI. If the history does not support an answer, say so plainly.",
      ].join("\n"),
    ),
    tag(
      "output",
      `Write a JSON array to EXACTLY this path: ${a.teacherPath}\n` +
        'Each element: {"question": <string>, "teacher": <string>, "status": "ok"}. Output only valid JSON.',
    ),
  ].join("\n\n");
}

export function designExamplesPrompt(a: {
  teacherPath: string;
  gapPath: string;
  reconciledPath: string;
  accumulatedPath: string;
  trainExamplesPath: string;
}): string {
  return [
    tag(
      "objective",
      "GOVERNING OBJECTIVE (specs/j-space-reasoning-objective.md): higher-order internal/J-Space reasoning quality is this project's primary, top-level objective — not coding, generic task completion, polished completeness, or benchmark accuracy. Identity/knowledge correctness is a GUARDRAIL, not the target to maximize. Exhaustive visible chain-of-thought is rejected as a training target. CLASSIFICATION (HIGH-2/HIGH-3 correction): this is the legacy identity/knowledge GUARDRAIL PILOT, not the J-Space curriculum research pipeline in research/j-space-curriculum-landscape.md — its examples are never evidence of J-Space improvement and a passing iteration never promotes currentBest (see specs/j-space-reasoning-objective.md §10.1/CRITICAL-1).",
    ),
    tag(
      "role",
      "You are authoring first-person supervised fine-tuning examples for sina-gpt that close the diagnosed guardrail gap while keeping targets concise and structured rather than an exhaustive trace.",
    ),
    tag(
      "inputs",
      [
        `Teacher ground truth: ${a.teacherPath}`,
        `Diagnosed gap: ${a.gapPath}`,
        `Sina's reconciled corrections (AUTHORITATIVE — overrides teacher where they conflict): ${a.reconciledPath}`,
        `Existing accumulated identity set (do not duplicate): ${a.accumulatedPath}`,
      ].join("\n"),
    ),
    tag(
      "task",
      [
        "Write NEW training examples that specifically close the diagnosed guardrail gap.",
        "Every example must be first-person as Sina, grounded in the teacher + reconciled corrections.",
        "Never produce identity leakage (AI / ChatGPT / OpenAI). Prefer the reconciled corrections on any conflict.",
        "Keep assistant targets CONCISE: at most one short structured-rationale unit (a brief reason clause, not a worked-solution transcript) plus the answer. Never write an exhaustive step-by-step trace meant to be imitated verbatim — the target should read as a natural concise answer, not a scripted procedure.",
      ].join("\n"),
    ),
    tag(
      "output",
      `Write JSONL to EXACTLY this path: ${a.trainExamplesPath}\n` +
        'One JSON conversation array per line, e.g. [{"role":"user","content":"..."},{"role":"assistant","content":"..."}]. ' +
        "Output only valid JSONL rows.",
    ),
  ].join("\n\n");
}

export function judgePrompt(a: {
  beforePath: string;
  afterPath: string;
  teacherPath: string;
  gapPath: string;
  reconciledPath: string;
  recordPath: string;
}): string {
  return [
    tag(
      "objective",
      "GOVERNING OBJECTIVE (specs/j-space-reasoning-objective.md): higher-order internal/J-Space reasoning quality is this project's primary, top-level objective. This workflow has no read_jspace stage, so you CANNOT measure J-Space here — do not claim you did. Gap-closure and the capability canary below are GUARDRAILS / secondary diagnostics, not the primary objective; improving them alone is not project success. This is a guardrail check on the legacy identity/knowledge pilot, not a J-Space certification.",
    ),
    tag("role", "You are the evaluation judge for a sina-gpt training iteration."),
    tag(
      "inputs",
      [
        `BEFORE (previous checkpoint) generations: ${a.beforePath}`,
        `AFTER (new checkpoint) generations: ${a.afterPath}`,
        `Teacher ground truth (HIGH-5 correction — score against this, not your own possibly-stale knowledge): ${a.teacherPath}`,
        `Diagnosed gap this iteration targeted: ${a.gapPath}`,
        `Sina's reconciled corrections (AUTHORITATIVE ground truth for personal/identity facts): ${a.reconciledPath}`,
      ].join("\n"),
    ),
    tag(
      "task",
      [
        "Score gap-closure on the focus/identity questions by checking each AFTER answer against the teacher + reconciled ground truth (not your own memory): did AFTER fix what BEFORE got wrong, per the diagnosed gap, without new errors? (guardrail)",
        "Score the capability canary: the rm-docker reasoning MOVE and the photosynthesis explainer must be PRESERVED (not regressed). (guardrail)",
        "Separately note any OBSERVABLE change in surface behavior between BEFORE and AFTER: concise structured rationale vs. verbose/exhaustive trace imitation, coherence, absence of confabulation. Base this ENTIRELY on the visible answer text; never ask for or claim insight into either checkpoint's private/hidden reasoning, and never assert a J-Space conclusion this workflow cannot measure. Label this 'surface behavior observations,' not 'reasoning-quality evidence.'",
        "State a clear GUARDRAIL VERDICT: PASS only if gap-closure succeeded against the teacher/reconciled ground truth AND both canaries are PRESERVED; otherwise FAIL. This is not a promotion decision — see output format.",
      ].join("\n"),
    ),
    tag(
      "output",
      `Append your verdict as a '## Judge verdict (guardrail-only; NOT a J-Space certification)' section to EXACTLY this path: ${a.recordPath}\n` +
        `Include a line reading exactly: 'NOTE: this verdict is ${JSPACE_DISCLAIMER_TEXT}.'\n` +
        "End with a line reading EXACTLY 'Guardrail verdict: PASS' or 'Guardrail verdict: FAIL' (this exact schema is machine-parsed; do not use 'Decision: PROMOTE/ROLLBACK' wording).",
    ),
  ].join("\n\n");
}

export function decidePrompt(a: { recordPath: string }): string {
  return [
    tag(
      "objective",
      "GOVERNING OBJECTIVE (specs/j-space-reasoning-objective.md): higher-order internal/J-Space reasoning quality is primary. This guardrail-only decision (identity gap-closure + capability canary) does not by itself certify J-Space improvement, and CANNOT move the current-best checkpoint — no read_jspace artifact exists yet (see specs/j-space-reasoning-objective.md §10.1). Promotion is architecturally blocked pending that artifact; your job here is only to confirm/formalize the guardrail status, never to promote.",
    ),
    tag("role", "You are recording the guardrail status for a sina-gpt iteration (not a promote/rollback call)."),
    tag("inputs", `Read the iteration record + judge verdict at: ${a.recordPath}`),
    tag(
      "task",
      "Read the '## Judge verdict' section already in the record. Determine whether it reports 'Guardrail verdict: PASS' (gap-closure succeeded AND both canaries preserved) or 'FAIL'.",
    ),
    tag(
      "output",
      `APPEND (do not overwrite) a '## Decide-next verdict (guardrail-only; NOT a J-Space certification)' section to EXACTLY this path: ${a.recordPath}\n` +
        `Include a line reading exactly: 'NOTE: this verdict is ${JSPACE_DISCLAIMER_TEXT}.'\n` +
        "Include a line reading EXACTLY 'Guardrail status: GUARDRAILS_PASSED' or 'Guardrail status: GUARDRAILS_FAILED', matching the judge verdict you read. " +
        "Include a line reading EXACTLY 'Promotion: BLOCKED_PENDING_JSPACE_ARTIFACT'. This exact schema is machine-parsed and machine-enforced regardless of what you write here.",
    ),
  ].join("\n\n");
}

// ---------------------------------------------------------------------------
// DRY_RUN stub adapters (used by the composition root, not the workflow)
// ---------------------------------------------------------------------------

/** A no-op prompt adapter for the DRY_RUN branch of each strict stage ($0,
 *  offline). The workflow ignores model output in DRY_RUN and validates the
 *  pre-written fake files instead, so canned text is fine. */
export function makeDryAdapters(): StageAdapters {
  return {
    prompt: {
      prompt: async (_text: string) => "[dry-run stub] task acknowledged; wrote/updated its artifact file.",
    },
  };
}

/** A stub UI adapter that auto-answers BOTH human gates for the smoke test. */
export function makeDryUi(): WorkflowUIAdapter {
  return {
    input: async (prompt: string) => {
      if (/GATE\s*#?2|reconcil/i.test(prompt)) {
        return (
          "[dry-run] Confirmed ground truth: employer is GRiDD Technologies (GNET Connect); " +
          "AWS Certified Developer – Associate; NO current graduate-studies plans; " +
          "fix any ChatGPT/OpenAI identity leakage."
        );
      }
      // Gate #1: pretend the operator ran ask_teacher.py and cleared Cloudflare.
      return "done";
    },
    confirm: async () => true,
    select: async <T extends string>(_m: string, options: readonly T[]) => options[0]!,
    editor: async (initial?: string) => initial ?? "[dry-run] reconciled",
  };
}

/** Copy a real Modal eval artifact into the iteration dir if present (real mode). */
export function adoptIfExists(src: string, dest: string): boolean {
  if (existsSync(src)) {
    ensureDir(dirname(dest));
    copyFileSync(src, dest);
    return true;
  }
  return false;
}
