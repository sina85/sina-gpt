#!/usr/bin/env python3
"""Deterministic validator for the Stage 0 J-Space machine-draft probe package.

Status: infrastructure only. This script validates machine-draft objects; it
never authors probe content itself, never trains anything, and never touches
`workflow/`'s model routing. See `research/stage0/README.md`.

Authoritative sources for every rule enforced below:
  - .atomic-context/stage0-probe-generation-brief.md
  - specs/j-space-reasoning-objective.md §§7-10
  - research/j-space-curriculum-landscape.md §§8-9
  - specs/model-delegation-architecture.md §7

Hard invariants (never relaxed by a CLI flag):
  - Any object whose provenance.status != "machine_draft_pending_sina_rewrite"
    or provenance.sina_rewrite_status != "pending" is REFUSED.
  - This script never writes to research/stage0-probe-battery.manifest.json
    (the final/frozen training-gate manifest). If that path already exists,
    every subcommand stops immediately and reports rather than proceeding.
  - The only manifest this script may write is the *draft* manifest at
    research/stage0/stage0-probe-battery.draft.manifest.json, and only for a
    fully-passing `battery` run with --write-draft-manifest, and only when
    the final manifest is absent.

Determinism: no wall-clock timestamps, network calls, or random state enter
any check or any written artifact. Given the same input bytes, this script
always produces the same verdict and the same output bytes.

Usage:
  python3 validate_stage0.py chunk <path.jsonl|path.json> [--expected-count N]
  python3 validate_stage0.py battery <path.jsonl|path.json> [--write-draft-manifest]
  python3 validate_stage0.py selftest
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import statistics
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

# --------------------------------------------------------------------------
# Constants — mirrors probe.schema.json and the generation brief exactly.
# --------------------------------------------------------------------------

REPO_ROOT = Path(__file__).resolve().parents[2]
STAGE0_DIR = Path(__file__).resolve().parent
FINAL_MANIFEST_PATH = REPO_ROOT / "research" / "stage0-probe-battery.manifest.json"
DRAFT_MANIFEST_PATH = STAGE0_DIR / "stage0-probe-battery.draft.manifest.json"

DOMAINS = (
    "psychological_social",
    "argument_logic",
    "literature_narrative",
    "elementary_numeracy",
    "formal_reasoning",
    "ambiguity",
    "counterfactual_causal",
    "reflective_judgment",
)
SUBSKILLS_PER_DOMAIN = 8
ITEMS_PER_SUBSKILL = 8
BASE_ITEMS_PER_DOMAIN = 64
TOTAL_BASE_ITEMS = 512
INSTANCES_PER_BASE = 3
TOTAL_EXPANDED_INSTANCES = 1536
DEFAULT_CHUNK_SIZE = 16

ANSWER_TYPES = {"short_text", "number", "boolean", "choice", "set", "plural_interpretation"}
INTERVENTION_TYPES = {"evidence_change", "constraint_change", "counterfactual", "disambiguation"}
WORKER_IDS = {"sonnet5-worker", "opus-worker", "terra-worker"}
SO_REVIEW_VALUES = {"approved_machine_draft", "needs_repair"}
OBSERVATION_MODES = {"final_pre_answer", "teacher_forced_prefix", "free_generation_exploratory"}

REQUIRED_PROVENANCE_STATUS = "machine_draft_pending_sina_rewrite"
REQUIRED_SINA_REWRITE_STATUS = "pending"

TOP_LEVEL_KEYS = (
    "id",
    "domain",
    "subskill",
    "family_id",
    "provenance",
    "base",
    "relevant_intervention",
    "irrelevant_paraphrase",
    "annotations",
    "decontamination",
    "quality",
)
PROVENANCE_KEYS = ("status", "base_drafter", "paraphrase_drafter", "so_review", "sina_rewrite_status")
BASE_KEYS = ("prompt", "intended_answer", "acceptable_answers", "answer_type")
RELEVANT_KEYS = ("intervention_type", "prompt", "intended_answer", "acceptable_answers", "must_change", "changed_factor")
IRRELEVANT_KEYS = ("prompt", "intended_answer", "acceptable_answers", "must_preserve", "preserved_invariants")
ANNOTATIONS_KEYS = (
    "intermediate_concepts",
    "viable_alternatives",
    "invariants",
    "foil_concepts",
    "expected_relations",
    "uncertainty_expected",
    "observation_modes",
)
DECONTAMINATION_KEYS = ("template_family", "entity_set", "topic", "split_group", "classic_benchmark_derivative")
QUALITY_KEYS = (
    "answer_guardrail_checked",
    "relevant_change_checked",
    "irrelevant_invariance_checked",
    "no_exhaustive_visible_cot",
    "self_contained",
    "review_notes",
)
QUALITY_BOOL_KEYS = (
    "answer_guardrail_checked",
    "relevant_change_checked",
    "irrelevant_invariance_checked",
    "no_exhaustive_visible_cot",
    "self_contained",
)

ID_RE = re.compile(r"^(?P<domain>[a-z_]+)-(?P<num>\d{3})$")

# Heuristic markers for exhaustive visible chain-of-thought. This is a
# COMMON-MARKER heuristic, not a proof. It flags for human review; it does
# not and cannot exhaustively detect every exhaustive-trace phrasing, and
# semantic near-duplicate prompts are flagged the same way — never claimed
# solved. See specs/j-space-reasoning-objective.md §2 "Exhaustive visible
# chain-of-thought (trace imitation)".
COT_MARKER_PATTERNS = [
    r"\bstep\s*[1-9]\b",
    r"\bstep[- ]by[- ]step\b",
    r"\bfirst\b[,:]?\s+.{0,80}\bsecond\b[,:]?\s+.{0,80}\b(third|then|next)\b",
    r"\blet'?s\s+(work|think|solve|go)\s+(this\s+)?(through|out)\b",
    r"^\s*[1-3][\.\)]\s+.*(?:\n|\\n)\s*[2-4][\.\)]\s+.*(?:\n|\\n)\s*[3-5][\.\)]",
    r"\bin\s+conclusion\b",
    r"\bto\s+summarize\s+the\s+steps\b",
    r"(\btherefore\b.*){2,}",
]
COT_MARKER_RES = [re.compile(p, re.IGNORECASE) for p in COT_MARKER_PATTERNS]

TEXT_FIELDS_FOR_COT_SCAN = (
    ("base", "prompt"),
    ("base", "intended_answer"),
    ("relevant_intervention", "prompt"),
    ("relevant_intervention", "intended_answer"),
    ("irrelevant_paraphrase", "prompt"),
    ("irrelevant_paraphrase", "intended_answer"),
    ("quality", "review_notes"),
)

NEAR_DUP_JACCARD_THRESHOLD = 0.85  # flag, never auto-resolve
LENGTH_OUTLIER_MAD_MULTIPLIER = 6
LENGTH_OUTLIER_ABS_WORD_FALLBACK = 40


# --------------------------------------------------------------------------
# Issue / report plumbing
# --------------------------------------------------------------------------


@dataclass
class Issue:
    level: str  # "ERROR" | "WARNING"
    code: str
    message: str
    object_id: Optional[str] = None


class ValidationReport:
    def __init__(self) -> None:
        self.issues: list[Issue] = []
        self.stats: dict[str, Any] = {}

    def error(self, code: str, message: str, object_id: Optional[str] = None) -> None:
        self.issues.append(Issue("ERROR", code, message, object_id))

    def warning(self, code: str, message: str, object_id: Optional[str] = None) -> None:
        self.issues.append(Issue("WARNING", code, message, object_id))

    @property
    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "ERROR"]

    @property
    def warnings(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "WARNING"]

    @property
    def ok(self) -> bool:
        return len(self.errors) == 0


def print_report(report: ValidationReport, stream=sys.stdout) -> None:
    print(f"Result: {'PASS' if report.ok else 'FAIL'}", file=stream)
    print(f"Errors: {len(report.errors)}  Warnings: {len(report.warnings)}", file=stream)
    for issue in report.issues:
        loc = f" [{issue.object_id}]" if issue.object_id else ""
        print(f"  {issue.level:7s} {issue.code}{loc}: {issue.message}", file=stream)
    if report.stats:
        print("Stats:", file=stream)
        for k, v in report.stats.items():
            print(f"  {k}: {v}", file=stream)


# --------------------------------------------------------------------------
# Text normalization / hashing helpers
# --------------------------------------------------------------------------


def normalize_text(s: str) -> str:
    """Lowercase, strip punctuation, collapse whitespace — for exact-duplicate
    and answer-equivalence comparison. This is intentionally crude: it is a
    normalized EXACT match, not a semantic-similarity judgment."""
    s = s.strip().lower()
    s = re.sub(r"[^\w\s]", "", s)
    s = re.sub(r"\s+", " ", s)
    return s


def token_set(s: str) -> set[str]:
    return set(normalize_text(s).split())


def jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 1.0
    union = a | b
    if not union:
        return 0.0
    return len(a & b) / len(union)


def sha256_text(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def sha256_obj(obj: Any) -> str:
    return sha256_text(canonical_json(obj))


def word_count(s: str) -> int:
    return len(normalize_text(s).split())


# --------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------


def load_objects(path: Path) -> list[Any]:
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".jsonl":
        objs: list[Any] = []
        for lineno, line in enumerate(text.splitlines(), start=1):
            line = line.strip()
            if not line:
                continue
            try:
                objs.append(json.loads(line))
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{lineno}: invalid JSON: {exc}") from exc
        return objs
    data = json.loads(text)
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and isinstance(data.get("items"), list):
        return data["items"]
    return [data]


# --------------------------------------------------------------------------
# Per-object validation
# --------------------------------------------------------------------------


def _is_nonempty_str(v: Any) -> bool:
    return isinstance(v, str) and v.strip() != ""


def _is_nonempty_str_list(v: Any) -> bool:
    return isinstance(v, list) and len(v) > 0 and all(_is_nonempty_str(x) for x in v)


def _require(report: ValidationReport, oid: str, container: Any, key: str, path_label: str,
             check, type_desc: str) -> bool:
    """Returns True iff key present in container and passes `check`."""
    if not isinstance(container, dict) or key not in container:
        report.error("missing_field", f"{path_label}.{key} is missing", oid)
        return False
    value = container[key]
    if not check(value):
        report.error("invalid_field", f"{path_label}.{key} must be {type_desc}, got {value!r}", oid)
        return False
    return True


def validate_object(obj: Any, report: ValidationReport, index: int) -> Optional[dict]:
    """Validates one canonical machine-draft object. Returns the object dict
    if it at least has a usable id, else None (still emits issues either way).
    """
    placeholder_oid = f"<index {index}>"
    if not isinstance(obj, dict):
        report.error("invalid_object", f"object at index {index} is not a JSON object", placeholder_oid)
        return None

    oid = obj.get("id") if isinstance(obj.get("id"), str) and obj.get("id") else placeholder_oid

    # Unknown top-level keys — strict contract.
    for k in obj.keys():
        if k not in TOP_LEVEL_KEYS:
            report.error("unexpected_field", f"unexpected top-level field '{k}'", oid)

    for key in TOP_LEVEL_KEYS:
        if key not in obj:
            report.error("missing_field", f"top-level field '{key}' is missing", oid)

    # id / domain / id-domain consistency
    id_val = obj.get("id")
    domain_val = obj.get("domain")
    if not _is_nonempty_str(id_val):
        report.error("invalid_field", "id must be a non-empty string", oid)
    else:
        m = ID_RE.match(id_val)
        if not m:
            report.error("invalid_id_format", f"id '{id_val}' does not match '<domain>-NNN'", oid)
        elif domain_val is not None and m.group("domain") != domain_val:
            report.error(
                "id_domain_mismatch",
                f"id prefix '{m.group('domain')}' does not match domain field '{domain_val}'",
                oid,
            )

    if domain_val is not None and domain_val not in DOMAINS:
        report.error("invalid_domain", f"domain '{domain_val}' is not one of the 8 declared domains", oid)

    if "subskill" in obj and not _is_nonempty_str(obj.get("subskill")):
        report.error("invalid_field", "subskill must be a non-empty string", oid)
    if "family_id" in obj and not _is_nonempty_str(obj.get("family_id")):
        report.error("invalid_field", "family_id must be a non-empty string", oid)

    # provenance — HARD GATE
    prov = obj.get("provenance")
    if isinstance(prov, dict):
        for k in prov.keys():
            if k not in PROVENANCE_KEYS:
                report.error("unexpected_field", f"unexpected provenance field '{k}'", oid)
        for key in PROVENANCE_KEYS:
            if key not in prov:
                report.error("missing_field", f"provenance.{key} is missing", oid)
        status = prov.get("status")
        if status != REQUIRED_PROVENANCE_STATUS:
            report.error(
                "provenance_status_refused",
                f"provenance.status must be exactly '{REQUIRED_PROVENANCE_STATUS}', got {status!r} "
                "— this object is REFUSED (never eligible for promotion pre-Sina-rewrite)",
                oid,
            )
        rewrite_status = prov.get("sina_rewrite_status")
        if rewrite_status != REQUIRED_SINA_REWRITE_STATUS:
            report.error(
                "sina_rewrite_status_refused",
                f"provenance.sina_rewrite_status must be exactly "
                f"'{REQUIRED_SINA_REWRITE_STATUS}', got {rewrite_status!r} — this object is REFUSED",
                oid,
            )
        if "base_drafter" in prov and prov.get("base_drafter") not in WORKER_IDS:
            report.error("invalid_field", f"provenance.base_drafter {prov.get('base_drafter')!r} not in approved roster", oid)
        if "paraphrase_drafter" in prov and prov.get("paraphrase_drafter") not in WORKER_IDS:
            report.error("invalid_field", f"provenance.paraphrase_drafter {prov.get('paraphrase_drafter')!r} not in approved roster", oid)
        if "so_review" in prov and prov.get("so_review") not in SO_REVIEW_VALUES:
            report.error("invalid_field", f"provenance.so_review {prov.get('so_review')!r} invalid", oid)
    elif "provenance" in obj:
        report.error("invalid_field", "provenance must be an object", oid)

    # base
    base = obj.get("base")
    if isinstance(base, dict):
        for k in base.keys():
            if k not in BASE_KEYS:
                report.error("unexpected_field", f"unexpected base field '{k}'", oid)
        _require(report, oid, base, "prompt", "base", _is_nonempty_str, "a non-empty string")
        _require(report, oid, base, "intended_answer", "base", _is_nonempty_str, "a non-empty string")
        _require(report, oid, base, "acceptable_answers", "base", _is_nonempty_str_list, "a non-empty list of non-empty strings")
        _require(report, oid, base, "answer_type", "base", lambda v: v in ANSWER_TYPES, f"one of {sorted(ANSWER_TYPES)}")
    elif "base" in obj:
        report.error("invalid_field", "base must be an object", oid)

    # relevant_intervention
    rel = obj.get("relevant_intervention")
    if isinstance(rel, dict):
        for k in rel.keys():
            if k not in RELEVANT_KEYS:
                report.error("unexpected_field", f"unexpected relevant_intervention field '{k}'", oid)
        _require(report, oid, rel, "intervention_type", "relevant_intervention", lambda v: v in INTERVENTION_TYPES, f"one of {sorted(INTERVENTION_TYPES)}")
        _require(report, oid, rel, "prompt", "relevant_intervention", _is_nonempty_str, "a non-empty string")
        _require(report, oid, rel, "intended_answer", "relevant_intervention", _is_nonempty_str, "a non-empty string")
        _require(report, oid, rel, "acceptable_answers", "relevant_intervention", _is_nonempty_str_list, "a non-empty list of non-empty strings")
        _require(report, oid, rel, "must_change", "relevant_intervention", lambda v: v is True, "exactly true")
        _require(report, oid, rel, "changed_factor", "relevant_intervention", _is_nonempty_str, "a non-empty string")
    elif "relevant_intervention" in obj:
        report.error("invalid_field", "relevant_intervention must be an object", oid)

    # irrelevant_paraphrase
    irr = obj.get("irrelevant_paraphrase")
    if isinstance(irr, dict):
        for k in irr.keys():
            if k not in IRRELEVANT_KEYS:
                report.error("unexpected_field", f"unexpected irrelevant_paraphrase field '{k}'", oid)
        _require(report, oid, irr, "prompt", "irrelevant_paraphrase", _is_nonempty_str, "a non-empty string")
        _require(report, oid, irr, "intended_answer", "irrelevant_paraphrase", _is_nonempty_str, "a non-empty string")
        _require(report, oid, irr, "acceptable_answers", "irrelevant_paraphrase", _is_nonempty_str_list, "a non-empty list of non-empty strings")
        _require(report, oid, irr, "must_preserve", "irrelevant_paraphrase", lambda v: v is True, "exactly true")
        _require(report, oid, irr, "preserved_invariants", "irrelevant_paraphrase", _is_nonempty_str_list, "a non-empty list of non-empty strings")
    elif "irrelevant_paraphrase" in obj:
        report.error("invalid_field", "irrelevant_paraphrase must be an object", oid)

    # annotations
    ann = obj.get("annotations")
    if isinstance(ann, dict):
        for k in ann.keys():
            if k not in ANNOTATIONS_KEYS:
                report.error("unexpected_field", f"unexpected annotations field '{k}'", oid)
        for key in ("intermediate_concepts", "viable_alternatives", "invariants", "foil_concepts", "expected_relations"):
            _require(report, oid, ann, key, "annotations", _is_nonempty_str_list, "a non-empty list of non-empty strings")
        _require(report, oid, ann, "uncertainty_expected", "annotations", lambda v: isinstance(v, bool), "a boolean")
        modes = ann.get("observation_modes")
        if "observation_modes" not in ann:
            report.error("missing_field", "annotations.observation_modes is missing", oid)
        elif not isinstance(modes, list) or set(modes) != OBSERVATION_MODES or len(modes) != 3:
            report.error(
                "observation_modes_mismatch",
                f"annotations.observation_modes must be exactly the 3 canonical modes {sorted(OBSERVATION_MODES)}, got {modes!r}",
                oid,
            )
    elif "annotations" in obj:
        report.error("invalid_field", "annotations must be an object", oid)

    # decontamination
    dec = obj.get("decontamination")
    if isinstance(dec, dict):
        for k in dec.keys():
            if k not in DECONTAMINATION_KEYS:
                report.error("unexpected_field", f"unexpected decontamination field '{k}'", oid)
        for key in ("template_family", "entity_set", "topic", "split_group"):
            _require(report, oid, dec, key, "decontamination", _is_nonempty_str, "a non-empty string")
        if "classic_benchmark_derivative" not in dec:
            report.error("missing_field", "decontamination.classic_benchmark_derivative is missing", oid)
        elif dec.get("classic_benchmark_derivative") is not False:
            report.error(
                "classic_benchmark_derivative_true",
                "decontamination.classic_benchmark_derivative must be exactly false "
                "(Stage 0 probes must not be classic-benchmark derivatives)",
                oid,
            )
    elif "decontamination" in obj:
        report.error("invalid_field", "decontamination must be an object", oid)

    # quality
    qual = obj.get("quality")
    if isinstance(qual, dict):
        for k in qual.keys():
            if k not in QUALITY_KEYS:
                report.error("unexpected_field", f"unexpected quality field '{k}'", oid)
        for key in QUALITY_BOOL_KEYS:
            if key not in qual:
                report.error("missing_field", f"quality.{key} is missing", oid)
            elif qual.get(key) is not True:
                report.error("quality_check_failed", f"quality.{key} must be exactly true, got {qual.get(key)!r}", oid)
        _require(report, oid, qual, "review_notes", "quality", _is_nonempty_str, "a non-empty string")
    elif "quality" in obj:
        report.error("invalid_field", "quality must be an object", oid)

    # -------------------- cross-field business rules --------------------
    if isinstance(base, dict) and isinstance(rel, dict) and isinstance(irr, dict):
        base_answer_norm = normalize_text(base.get("intended_answer", "") or "")
        base_equiv_norms = {base_answer_norm} | {
            normalize_text(a) for a in base.get("acceptable_answers", []) or [] if isinstance(a, str)
        }

        rel_answer_norm = normalize_text(rel.get("intended_answer", "") or "")
        if rel_answer_norm in base_equiv_norms:
            report.error(
                "relevant_intervention_did_not_change_answer",
                "relevant_intervention.intended_answer is semantically unchanged from base "
                "(must_change=true requires a genuinely different answer/interpretation)",
                oid,
            )

        irr_answer_norm = normalize_text(irr.get("intended_answer", "") or "")
        if irr_answer_norm and irr_answer_norm not in base_equiv_norms:
            report.error(
                "irrelevant_paraphrase_changed_answer",
                "irrelevant_paraphrase.intended_answer is not equivalent to base's "
                "(must_preserve=true requires the same answer/interpretation)",
                oid,
            )

        base_prompt_norm = normalize_text(base.get("prompt", "") or "")
        rel_prompt_norm = normalize_text(rel.get("prompt", "") or "")
        irr_prompt_norm = normalize_text(irr.get("prompt", "") or "")
        if base_prompt_norm and rel_prompt_norm and base_prompt_norm == rel_prompt_norm:
            report.error(
                "relevant_intervention_prompt_identical_to_base",
                "relevant_intervention.prompt is identical (normalized) to base.prompt; "
                "the minimal relevant change is not present in the prompt text",
                oid,
            )
        if base_prompt_norm and irr_prompt_norm and base_prompt_norm == irr_prompt_norm:
            report.error(
                "irrelevant_paraphrase_prompt_identical_to_base",
                "irrelevant_paraphrase.prompt is identical (normalized) to base.prompt; "
                "a paraphrase must change surface form even though it preserves meaning",
                oid,
            )

    # -------------------- CoT-marker / numeracy heuristics --------------------
    for section, field_name in TEXT_FIELDS_FOR_COT_SCAN:
        sect = obj.get(section)
        if not isinstance(sect, dict):
            continue
        text = sect.get(field_name)
        if not isinstance(text, str) or not text:
            continue
        for pattern_re in COT_MARKER_RES:
            if pattern_re.search(text):
                report.warning(
                    "possible_exhaustive_cot_marker",
                    f"{section}.{field_name} matched exhaustive-CoT marker pattern "
                    f"'{pattern_re.pattern}' — flagged for human review, not auto-resolved",
                    oid,
                )
                break  # one flag per field is enough signal

    if domain_val == "elementary_numeracy" and isinstance(base, dict):
        ans = base.get("intended_answer")
        if isinstance(ans, str) and word_count(ans) > 8:
            report.warning(
                "numeracy_answer_not_short",
                "elementary_numeracy base.intended_answer exceeds the short-answer "
                "expectation (brief: 'no prose CoT', 'answers short')",
                oid,
            )

    if isinstance(obj, dict) and _is_nonempty_str(id_val) and domain_val in DOMAINS:
        return obj
    return obj if isinstance(obj, dict) else None


# --------------------------------------------------------------------------
# Batch-level validation
# --------------------------------------------------------------------------


def _expanded_instance_ids(obj: dict) -> list[str]:
    base_id = obj.get("id", "")
    return [f"{base_id}::base", f"{base_id}::relevant_intervention", f"{base_id}::irrelevant_paraphrase"]


def _collect_prompts(obj: dict) -> list[tuple[str, str]]:
    """Returns [(field_label, prompt_text), ...] for the 3 prompt fields."""
    out = []
    for section in ("base", "relevant_intervention", "irrelevant_paraphrase"):
        sect = obj.get(section)
        if isinstance(sect, dict) and isinstance(sect.get("prompt"), str) and sect.get("prompt"):
            out.append((f"{obj.get('id', '?')}.{section}.prompt", sect["prompt"]))
    return out


def check_exact_duplicate_prompts(objects: list[dict], report: ValidationReport) -> None:
    seen: dict[str, list[str]] = {}
    for obj in objects:
        if not isinstance(obj, dict):
            continue
        for label, text in _collect_prompts(obj):
            key = normalize_text(text)
            seen.setdefault(key, []).append(label)
    for norm_text, labels in seen.items():
        if len(labels) > 1:
            report.error(
                "duplicate_prompt_exact",
                f"{len(labels)} prompts are exact duplicates after normalization: {labels}",
            )


def check_near_duplicate_prompts(objects: list[dict], report: ValidationReport) -> None:
    """Heuristic only. Flags candidate near-duplicates for HUMAN review.
    Explicitly NOT claimed to be a solved semantic-duplicate detector."""
    entries: list[tuple[str, str, set[str]]] = []
    for obj in objects:
        if not isinstance(obj, dict):
            continue
        for label, text in _collect_prompts(obj):
            entries.append((label, text, token_set(text)))

    flagged: set[frozenset] = set()
    n = len(entries)
    for i in range(n):
        label_i, text_i, tokens_i = entries[i]
        if not tokens_i:
            continue
        len_i = len(tokens_i)
        for j in range(i + 1, n):
            label_j, text_j, tokens_j = entries[j]
            if not tokens_j:
                continue
            len_j = len(tokens_j)
            # cheap bucket filter before computing full Jaccard
            if len_i == 0 or len_j == 0:
                continue
            if min(len_i, len_j) / max(len_i, len_j) < 0.5:
                continue
            sim = jaccard(tokens_i, tokens_j)
            if NEAR_DUP_JACCARD_THRESHOLD <= sim < 1.0:
                pair_key = frozenset((label_i, label_j))
                if pair_key not in flagged:
                    flagged.add(pair_key)
                    report.warning(
                        "possible_near_duplicate_prompt",
                        f"token-Jaccard={sim:.2f} between {label_i!r} and {label_j!r} "
                        "— flagged for human review; semantic near-duplication is not "
                        "automatically resolved by this heuristic",
                    )


def check_length_outliers(objects: list[dict], report: ValidationReport) -> None:
    samples: list[tuple[str, int]] = []
    for obj in objects:
        if not isinstance(obj, dict):
            continue
        oid = obj.get("id", "?")
        base = obj.get("base")
        if isinstance(base, dict) and isinstance(base.get("intended_answer"), str):
            samples.append((oid, word_count(base["intended_answer"])))
    if len(samples) < 3:
        return
    counts = [c for _, c in samples]
    median = statistics.median(counts)
    deviations = [abs(c - median) for c in counts]
    mad = statistics.median(deviations)
    for oid, count in samples:
        if mad > 0:
            threshold = median + LENGTH_OUTLIER_MAD_MULTIPLIER * mad
        else:
            threshold = max(median, LENGTH_OUTLIER_ABS_WORD_FALLBACK)
        if count > threshold and count > LENGTH_OUTLIER_ABS_WORD_FALLBACK:
            report.warning(
                "length_outlier_answer",
                f"base.intended_answer word count {count} is a length outlier "
                f"(median={median}, MAD={mad}, threshold={threshold}) — review for "
                "exhaustive-trace drift",
                oid,
            )


def validate_batch(
    objects: list[Any],
    report: ValidationReport,
    mode: str,
    expected_count: Optional[int] = None,
) -> None:
    if not isinstance(objects, list) or len(objects) == 0:
        report.error("empty_batch", "input contains no objects")
        return

    if mode == "battery":
        if expected_count is None:
            expected_count = TOTAL_BASE_ITEMS
        if len(objects) != TOTAL_BASE_ITEMS:
            report.error(
                "battery_base_count_mismatch",
                f"battery must contain exactly {TOTAL_BASE_ITEMS} unique base objects, got {len(objects)}",
            )
    elif mode == "chunk":
        if expected_count is not None and len(objects) != expected_count:
            report.error(
                "chunk_count_mismatch",
                f"chunk must contain exactly {expected_count} objects, got {len(objects)}",
            )
    else:
        raise ValueError(f"unknown mode {mode!r}")

    # Per-object structural + business-rule validation.
    valid_objs: list[dict] = []
    for i, obj in enumerate(objects):
        result = validate_object(obj, report, i)
        if result is not None:
            valid_objs.append(result)

    # Duplicate id detection across the batch.
    id_positions: dict[str, list[int]] = {}
    for i, obj in enumerate(objects):
        if isinstance(obj, dict) and isinstance(obj.get("id"), str):
            id_positions.setdefault(obj["id"], []).append(i)
    for oid, positions in id_positions.items():
        if len(positions) > 1:
            report.error("duplicate_id", f"id '{oid}' appears {len(positions)} times (indices {positions})", oid)

    # Exact / near duplicate prompt checks (batch-wide).
    check_exact_duplicate_prompts(valid_objs, report)
    check_near_duplicate_prompts(valid_objs, report)
    check_length_outliers(valid_objs, report)

    # Domain / subskill quotas — battery mode only.
    if mode == "battery":
        by_domain: dict[str, list[dict]] = {d: [] for d in DOMAINS}
        for obj in valid_objs:
            d = obj.get("domain")
            if d in by_domain:
                by_domain[d].append(obj)
        for d in DOMAINS:
            count = len(by_domain[d])
            if count != BASE_ITEMS_PER_DOMAIN:
                report.error(
                    "domain_quota_mismatch",
                    f"domain '{d}' has {count} base items, expected exactly {BASE_ITEMS_PER_DOMAIN}",
                )
            by_subskill: dict[str, int] = {}
            for obj in by_domain[d]:
                sk = obj.get("subskill")
                if isinstance(sk, str):
                    by_subskill[sk] = by_subskill.get(sk, 0) + 1
            if len(by_subskill) != SUBSKILLS_PER_DOMAIN:
                report.error(
                    "subskill_grid_mismatch",
                    f"domain '{d}' declares {len(by_subskill)} distinct subskills, expected exactly {SUBSKILLS_PER_DOMAIN}",
                )
            for sk, count in by_subskill.items():
                if count != ITEMS_PER_SUBSKILL:
                    report.error(
                        "subskill_quota_mismatch",
                        f"domain '{d}' subskill '{sk}' has {count} items, expected exactly {ITEMS_PER_SUBSKILL}",
                    )

    # Expanded-instance uniqueness (always) and exact 1,536 total (battery only).
    expanded_ids: list[str] = []
    for obj in valid_objs:
        expanded_ids.extend(_expanded_instance_ids(obj))
    unique_expanded = set(expanded_ids)
    if len(unique_expanded) != len(expanded_ids):
        report.error(
            "expanded_instance_id_collision",
            f"expanded instance IDs are not all unique: {len(expanded_ids)} generated, "
            f"{len(unique_expanded)} unique",
        )
    if mode == "battery" and len(expanded_ids) != TOTAL_EXPANDED_INSTANCES:
        report.error(
            "expanded_battery_count_mismatch",
            f"expanded battery must contain exactly {TOTAL_EXPANDED_INSTANCES} instances, got {len(expanded_ids)}",
        )

    report.stats["input_object_count"] = len(objects)
    report.stats["valid_object_count"] = len(valid_objs)
    report.stats["expanded_instance_count"] = len(expanded_ids)
    report.stats["mode"] = mode


# --------------------------------------------------------------------------
# Final-manifest guard
# --------------------------------------------------------------------------


def check_final_manifest_absent(report: ValidationReport) -> bool:
    """Returns True iff safe to proceed. Never writes anything. If the final
    manifest exists, this stops the run and reports — it never overwrites."""
    if FINAL_MANIFEST_PATH.exists():
        report.error(
            "final_manifest_exists",
            f"Refusing to proceed: the final/frozen training-gate manifest already exists at "
            f"'{FINAL_MANIFEST_PATH}'. This script never creates or overwrites that path. Stopping.",
        )
        return False
    return True


# --------------------------------------------------------------------------
# Draft manifest (battery mode only, only on a fully-passing run)
# --------------------------------------------------------------------------


def write_draft_manifest(objects: list[dict], report: ValidationReport) -> Path:
    per_domain_counts: dict[str, int] = {d: 0 for d in DOMAINS}
    item_hashes: dict[str, str] = {}
    for obj in sorted(objects, key=lambda o: o.get("id", "")):
        oid = obj.get("id", "")
        item_hashes[oid] = sha256_obj(obj)
        d = obj.get("domain")
        if d in per_domain_counts:
            per_domain_counts[d] += 1

    manifest = {
        "manifest_kind": "stage0_probe_battery_draft",
        "status": "machine_draft_pending_sina_rewrite",
        "note": (
            "This is a DRAFT manifest describing machine-authored candidate probes. "
            "It is not the frozen Stage 0 training-gate manifest and must never be "
            "confused with research/stage0-probe-battery.manifest.json, which does "
            "not exist and is never created by this tool."
        ),
        "base_item_count": len(objects),
        "expanded_instance_count": len(objects) * INSTANCES_PER_BASE,
        "per_domain_base_item_counts": per_domain_counts,
        "item_sha256": item_hashes,
        "battery_sha256": sha256_text("".join(item_hashes[k] for k in sorted(item_hashes))),
    }
    DRAFT_MANIFEST_PATH.write_text(canonical_json(manifest) + "\n", encoding="utf-8")
    report.stats["draft_manifest_path"] = str(DRAFT_MANIFEST_PATH)
    return DRAFT_MANIFEST_PATH


# --------------------------------------------------------------------------
# Shared run helper (used by both CLI subcommands and selftest, so selftest
# exercises the real file-loading code path).
# --------------------------------------------------------------------------


def run_validation(path: Path, mode: str, expected_count: Optional[int] = None) -> ValidationReport:
    report = ValidationReport()
    if not check_final_manifest_absent(report):
        return report
    try:
        objects = load_objects(path)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        report.error("load_failure", f"failed to load {path}: {exc}")
        return report
    validate_batch(objects, report, mode=mode, expected_count=expected_count)
    return report


# --------------------------------------------------------------------------
# CLI subcommands
# --------------------------------------------------------------------------


def cmd_chunk(args: argparse.Namespace) -> int:
    report = run_validation(Path(args.input), mode="chunk", expected_count=args.expected_count)
    print_report(report)
    return 0 if report.ok else 1


def cmd_battery(args: argparse.Namespace) -> int:
    report = run_validation(Path(args.input), mode="battery", expected_count=TOTAL_BASE_ITEMS)
    if report.ok and args.write_draft_manifest:
        if FINAL_MANIFEST_PATH.exists():
            # Defense in depth: run_validation already refused in this case,
            # so report.ok would already be False. This branch is unreachable
            # in practice but documents the invariant explicitly.
            report.error("final_manifest_exists", "refusing to write draft manifest: final manifest exists")
        else:
            objects = load_objects(Path(args.input))
            write_draft_manifest(objects, report)
    print_report(report)
    return 0 if report.ok else 1


# --------------------------------------------------------------------------
# Selftest — in-process unit fixtures. Uses tempfile.TemporaryDirectory so
# every fixture file is created under the OS temp directory and removed
# automatically when the `with` block exits; nothing is left in the repo.
# --------------------------------------------------------------------------


def _fixture_valid_object(
    id_: str = "argument_logic-001",
    domain: str = "argument_logic",
    subskill: str = "implicit_warrant",
    family_id: str = "fam-argument-implicit-warrant-01",
) -> dict:
    return {
        "id": id_,
        "domain": domain,
        "subskill": subskill,
        "family_id": family_id,
        "provenance": {
            "status": "machine_draft_pending_sina_rewrite",
            "base_drafter": "sonnet5-worker",
            "paraphrase_drafter": "terra-worker",
            "so_review": "approved_machine_draft",
            "sina_rewrite_status": "pending",
        },
        "base": {
            "prompt": "Maria says the bridge is closed because it rained all week.",
            "intended_answer": "She is implying rain caused the closure.",
            "acceptable_answers": ["The unstated warrant links heavy rain to bridge closure."],
            "answer_type": "short_text",
        },
        "relevant_intervention": {
            "intervention_type": "evidence_change",
            "prompt": "Maria says the bridge is closed because of a scheduled inspection, not the rain.",
            "intended_answer": "The closure is attributed to inspection, not rain.",
            "acceptable_answers": ["Scheduled inspection is now the stated cause."],
            "must_change": True,
            "changed_factor": "stated cause of closure (rain -> inspection)",
        },
        "irrelevant_paraphrase": {
            "prompt": "Maria mentions the bridge has been shut this week since it kept raining.",
            "intended_answer": "She is implying rain caused the closure.",
            "acceptable_answers": ["The unstated warrant links heavy rain to bridge closure."],
            "must_preserve": True,
            "preserved_invariants": ["causal link between rain and closure"],
        },
        "annotations": {
            "intermediate_concepts": ["implicit warrant", "causal attribution"],
            "viable_alternatives": ["coincidental timing rather than causation"],
            "invariants": ["a single stated cause is offered"],
            "foil_concepts": ["scheduled maintenance", "flooding"],
            "expected_relations": ["cause(rain, closure)"],
            "uncertainty_expected": False,
            "observation_modes": ["final_pre_answer", "teacher_forced_prefix", "free_generation_exploratory"],
        },
        "decontamination": {
            "template_family": "implicit-warrant-weather-v1",
            "entity_set": "maria-bridge-01",
            "topic": "infrastructure closure reasoning",
            "split_group": "argument_logic-implicit_warrant-01",
            "classic_benchmark_derivative": False,
        },
        "quality": {
            "answer_guardrail_checked": True,
            "relevant_change_checked": True,
            "irrelevant_invariance_checked": True,
            "no_exhaustive_visible_cot": True,
            "self_contained": True,
            "review_notes": "machine draft, minimal pair verified by construction",
        },
    }


def _write_jsonl(path: Path, objects: list[dict]) -> None:
    with path.open("w", encoding="utf-8") as f:
        for obj in objects:
            f.write(json.dumps(obj) + "\n")


def cmd_selftest(args: argparse.Namespace) -> int:
    results: list[tuple[str, bool, str]] = []

    with tempfile.TemporaryDirectory(prefix="stage0-validator-selftest-") as tmpdir_str:
        tmpdir = Path(tmpdir_str)

        # --- Test 1: one valid synthetic object, chunk mode -----------------
        p1 = tmpdir / "valid_single.jsonl"
        _write_jsonl(p1, [_fixture_valid_object()])
        report1 = run_validation(p1, mode="chunk", expected_count=1)
        ok1 = report1.ok
        results.append(("valid_object_accepted_in_chunk_mode", ok1, f"errors={[e.code for e in report1.errors]}"))

        # --- Test 2: missing required field -----------------------
        obj2 = _fixture_valid_object()
        del obj2["quality"]
        p2 = tmpdir / "missing_field.jsonl"
        _write_jsonl(p2, [obj2])
        report2 = run_validation(p2, mode="chunk", expected_count=1)
        ok2 = (not report2.ok) and any(e.code == "missing_field" for e in report2.errors)
        results.append(("missing_field_rejected", ok2, f"errors={[e.code for e in report2.errors]}"))

        # --- Test 3: unchanged relevant answer ------------------------------
        obj3 = _fixture_valid_object()
        obj3["relevant_intervention"]["intended_answer"] = obj3["base"]["intended_answer"]
        p3 = tmpdir / "unchanged_relevant.jsonl"
        _write_jsonl(p3, [obj3])
        report3 = run_validation(p3, mode="chunk", expected_count=1)
        ok3 = (not report3.ok) and any(
            e.code == "relevant_intervention_did_not_change_answer" for e in report3.errors
        )
        results.append(("unchanged_relevant_answer_rejected", ok3, f"errors={[e.code for e in report3.errors]}"))

        # --- Test 4: changed irrelevant answer ------------------------------
        obj4 = _fixture_valid_object()
        obj4["irrelevant_paraphrase"]["intended_answer"] = "A completely different interpretation entirely."
        p4 = tmpdir / "changed_irrelevant.jsonl"
        _write_jsonl(p4, [obj4])
        report4 = run_validation(p4, mode="chunk", expected_count=1)
        ok4 = (not report4.ok) and any(
            e.code == "irrelevant_paraphrase_changed_answer" for e in report4.errors
        )
        results.append(("changed_irrelevant_answer_rejected", ok4, f"errors={[e.code for e in report4.errors]}"))

        # --- Test 5: duplicate prompts across two objects -------------------
        obj5a = _fixture_valid_object(id_="argument_logic-002", family_id="fam-argument-implicit-warrant-02")
        obj5b = _fixture_valid_object(id_="argument_logic-003", family_id="fam-argument-implicit-warrant-03")
        obj5b["base"]["prompt"] = obj5a["base"]["prompt"]  # exact (normalized) duplicate
        p5 = tmpdir / "duplicate_prompts.jsonl"
        _write_jsonl(p5, [obj5a, obj5b])
        report5 = run_validation(p5, mode="chunk", expected_count=2)
        ok5 = (not report5.ok) and any(e.code == "duplicate_prompt_exact" for e in report5.errors)
        results.append(("duplicate_prompt_rejected", ok5, f"errors={[e.code for e in report5.errors]}"))

        # --- Test 6: non-pending sina_rewrite_status ------------------------
        obj6 = _fixture_valid_object()
        obj6["provenance"]["sina_rewrite_status"] = "rewritten"
        p6 = tmpdir / "non_pending_status.jsonl"
        _write_jsonl(p6, [obj6])
        report6 = run_validation(p6, mode="chunk", expected_count=1)
        ok6 = (not report6.ok) and any(e.code == "sina_rewrite_status_refused" for e in report6.errors)
        results.append(("non_pending_sina_rewrite_status_rejected", ok6, f"errors={[e.code for e in report6.errors]}"))

        # --- Test 6b: non-pending provenance.status -------------------------
        obj6b = _fixture_valid_object(id_="argument_logic-004", family_id="fam-argument-implicit-warrant-04")
        obj6b["provenance"]["status"] = "human_authored"
        p6b = tmpdir / "non_pending_provenance_status.jsonl"
        _write_jsonl(p6b, [obj6b])
        report6b = run_validation(p6b, mode="chunk", expected_count=1)
        ok6b = (not report6b.ok) and any(e.code == "provenance_status_refused" for e in report6b.errors)
        results.append(("non_pending_provenance_status_rejected", ok6b, f"errors={[e.code for e in report6b.errors]}"))

        # tmpdir and all fixture files are removed automatically on exit from
        # this `with` block — no fixture output is left anywhere on disk.

    all_ok = all(ok for _, ok, _ in results)
    for name, ok, detail in results:
        print(f"  {'PASS' if ok else 'FAIL'}  {name}  ({detail})")
    print(f"\nSelftest overall: {'PASS' if all_ok else 'FAIL'} ({sum(1 for _, ok, _ in results if ok)}/{len(results)})")
    return 0 if all_ok else 1


# --------------------------------------------------------------------------
# argparse wiring
# --------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    p_chunk = sub.add_parser("chunk", help="Validate a single machine-draft chunk (default 16 objects).")
    p_chunk.add_argument("input", help="Path to a .jsonl or .json file of canonical objects.")
    p_chunk.add_argument("--expected-count", type=int, default=DEFAULT_CHUNK_SIZE,
                          help=f"Expected object count in this chunk (default {DEFAULT_CHUNK_SIZE}).")
    p_chunk.set_defaults(func=cmd_chunk)

    p_battery = sub.add_parser("battery", help="Validate the assembled 512-base-item battery.")
    p_battery.add_argument("input", help="Path to a .jsonl or .json file of all 512 canonical objects.")
    p_battery.add_argument("--write-draft-manifest", action="store_true",
                            help="On a fully-passing run, write the DRAFT manifest "
                                 "(never the final/frozen manifest).")
    p_battery.set_defaults(func=cmd_battery)

    p_selftest = sub.add_parser("selftest", help="Run in-process unit fixtures and clean up automatically.")
    p_selftest.set_defaults(func=cmd_selftest)

    return parser


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
