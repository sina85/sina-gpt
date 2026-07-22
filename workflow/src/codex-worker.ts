/**
 * Composition root for the sina-gpt-loop workflow.
 *
 * Two paths (the 0.9.8 SDK removed `runWorkflow`; the programmatic entry is now
 * `run(definition, inputs, opts)`):
 *
 *   • DRY_RUN (env DRY_RUN=1 or --dry-run): run the workflow IN-PROCESS via
 *     run(), injecting a stub prompt adapter (every model-backed stage → canned
 *     text, $0, no auth) and a stub UI adapter (auto-answers BOTH human gates). This
 *     exercises the entire 9-stage graph + both gates offline in minutes.
 *
 *   • Real run: the workflow's LLM stages need a real agent + the two gates need
 *     an interactive UI — both are supplied by the installed `atomic` CLI, which
 *     is agent-first and discovers this workflow from `.atomic/workflows/`. There
 *     is no `atomic workflow` subcommand; workflows run via the agent's slash
 *     command `/workflow <name> key=value…`. So a real run launches the `atomic`
 *     agent from this package (cwd, so discovery finds the file; SINA_REPO_ROOT
 *     points state at the repo) seeded with the `/workflow sina-gpt-loop …`
 *     command. Modal GPU jobs + the browser teacher capture run for real then.
 */
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "@commander-js/extra-typings";
import { run } from "@bastani/workflows";
import workflow from "./workflows/sina-gpt-loop/codex.ts";
import { REPO_ROOT, makeDryAdapters, makeDryUi, type Focus } from "./workflows/sina-gpt-loop/helpers.ts";

const HERE = dirname(fileURLToPath(import.meta.url)); // .../workflow/src
const WORKFLOW_DIR = resolve(HERE, ".."); // .../workflow

const truthy = (v: string | undefined): boolean =>
  ["1", "true", "yes", "on"].includes((v ?? "").trim().toLowerCase());

function asFocus(v: string | undefined): Focus {
  if (v === "identity" || v === "general") return v;
  throw new Error(`--focus must be 'identity' or 'general' (got ${JSON.stringify(v)})`);
}

const program = new Command();
program
  .name("codex-worker")
  .description("Run one iteration of the sina-gpt-loop workflow (dry-run in-process, or real via the atomic CLI).")
  .option("--focus <focus>", "identity | general (required)")
  .option("--iteration <n>", "iteration index, e.g. 3 (required)")
  .option("--questions <path>", "path to this iteration's questions JSON (required)")
  .option("--base <name>", "frozen base checkpoint", "SmolLM3-3B-Base")
  .option("--prev_checkpoint <name>", "current-best checkpoint", "sft_pilot_iter1")
  .option("--dry-run", "run fully offline: stub Modal/browser/LLM + auto-answer both gates ($0)")
  .action(async (opts) => {
    const dry = Boolean(opts.dryRun) || truthy(process.env.DRY_RUN);
    const focus = asFocus(opts.focus);
    const iteration = opts.iteration;
    const questions = opts.questions;
    if (!iteration) throw new Error("--iteration is required");
    if (!questions) throw new Error("--questions is required");

    const inputs = {
      focus,
      iteration,
      questions,
      base: opts.base ?? "SmolLM3-3B-Base",
      prev_checkpoint: opts.prev_checkpoint ?? "sft_pilot_iter1",
    } as const;

    if (dry) {
      process.env.DRY_RUN = "1";
      console.log(`[codex-worker] DRY_RUN — in-process, stub adapters + auto-answered gates. repo=${REPO_ROOT}`);
      const result = await run(workflow, inputs, {
        cwd: REPO_ROOT,
        executionMode: "non_interactive",
        adapters: makeDryAdapters(),
        ui: makeDryUi(),
      });
      console.log("\n[codex-worker] RUN RESULT:");
      console.log(JSON.stringify({ runId: result.runId, status: result.status, error: result.error, exited: result.exited, exitReason: result.exitReason, result: result.result }, null, 2));
      console.log("\n[codex-worker] stages:");
      for (const s of result.stages) console.log(`  - ${s.name}: ${s.status}${s.error ? ` (${s.error})` : ""}`);
      process.exitCode = result.status === "completed" ? 0 : 1;
      return;
    }

    // Real run: launch the agent-first `atomic` CLI, which discovers this
    // workflow from .atomic/workflows/ and runs it via its `/workflow` slash
    // command (real agent + interactive gate UI + real Modal/browser).
    const atomicBin = process.env.ATOMIC_BIN ?? "atomic";
    const slash = `/workflow sina-gpt-loop focus=${focus} iteration=${iteration} questions=${questions} base=${inputs.base} prev_checkpoint=${inputs.prev_checkpoint}`;
    console.log("[codex-worker] REAL run. The installed `atomic` CLI is agent-first (no `atomic workflow` subcommand);");
    console.log("[codex-worker] workflows run via the agent's slash command. Launching the agent from this package and");
    console.log(`[codex-worker] seeding:  ${slash}`);
    console.log("[codex-worker] (Or run it yourself: `cd workflow && atomic`, then type the /workflow line above.)");
    const r = spawnSync(atomicBin, [slash], {
      cwd: WORKFLOW_DIR,
      stdio: "inherit",
      env: { ...process.env, SINA_REPO_ROOT: REPO_ROOT },
    });
    if (r.error) {
      console.error(`[codex-worker] could not launch '${atomicBin}': ${r.error.message}`);
      console.error("[codex-worker] set ATOMIC_BIN, or run manually:  cd workflow && atomic   then:  " + slash);
      process.exitCode = 1;
      return;
    }
    process.exitCode = r.status ?? 1;
  });

await program.parseAsync();
