#!/usr/bin/env bash
set -euo pipefail

SKILL_ID="043"
SKILL_SLUG="api-circuit-breaker-bulkhead"
REPO_URL="https://github.com/vbc-official/api-circuit-breaker-bulkhead.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

show_help() {
  cat <<EOF
Usage: bash scripts/quickstart.sh [--info | --inputs | --checklist | --template FILE | --validate FILE | --install DIR]
Skill: [${SKILL_ID}] ${SKILL_SLUG}
EOF
}

show_info() {
  printf 'Skill ID: %s\n' "${SKILL_ID}"
  printf 'Slug:     %s\n' "${SKILL_SLUG}"
  printf 'Repo:     %s\n' "${REPO_URL}"
}

show_inputs() {
  printf 'Required inputs for %s:\n' "${SKILL_SLUG}"
  printf '  - %s: %s\n' "Downstream Dependencies" "List of external APIs/internal services, their SLAs, and criticality (critical vs degradable)."
  printf '  - %s: %s\n' "Timeout & Retry Budgets" "P99 latency targets, max timeout per hop, and whether the call is safe to retry."
  printf '  - %s: %s\n' "Breaker Thresholds" "Failure rate/count window, open duration, and half-open probe count."
  printf '  - %s: %s\n' "Fallback Strategy" "Stale cache return, default response, async queue deferral, or fast 503."
}

show_checklist() {
  printf 'Verification checklist for %s:\n' "${SKILL_SLUG}"
  printf '%s\n' "1. [ ] Per-dependency HTTP clients with explicit connect/read/total timeouts."
  printf '%s\n' "2. [ ] Bulkhead concurrency limits isolating slow dependencies."
  printf '%s\n' "3. [ ] Circuit breaker configured to ignore 4xx and emit state-change metrics."
  printf '%s\n' "4. [ ] Chaos/fault-injection tests proving unrelated endpoints remain healthy during downstream hangs."
}

MODE="${1:---info}"
case "${MODE}" in
  --help|-h) show_help ;;
  --info) show_info ;;
  --inputs) show_inputs ;;
  --checklist) show_checklist ;;
  --template)
    OUT_FILE="${2:-input-template.json}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --template "${OUT_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --template "${OUT_FILE}"; fi
    ;;
  --validate)
    IN_FILE="${2:?Missing input JSON file path}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --validate "${IN_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --validate "${IN_FILE}"; fi
    ;;
  --install)
    TARGET_DIR="${2:-.agents/skills/${SKILL_SLUG}}"
    git clone "${REPO_URL}" "${TARGET_DIR}"
    ;;
  *)
    show_help
    exit 1
    ;;
esac
