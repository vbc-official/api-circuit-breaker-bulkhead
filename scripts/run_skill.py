#!/usr/bin/env python3
"""Python runner and input validator for api-circuit-breaker-bulkhead."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

SKILL_SPEC: Dict[str, Any] = json.loads(r"""{
  "id": "043",
  "slug": "api-circuit-breaker-bulkhead",
  "title": "Resilience Patterns with Timeouts, Circuit Breakers, and Bulkheads",
  "description": "Prevents cascading failures in distributed systems using strict timeouts, jittered retries, stateful circuit breakers, bulkhead isolation, and load shedding.",
  "category": "Backend & API Architecture",
  "language": "en",
  "nd30Compliant": false,
  "inputsRequired": [
    {
      "field": "Downstream Dependencies",
      "detail": "List of external APIs/internal services, their SLAs, and criticality (critical vs degradable)."
    },
    {
      "field": "Timeout & Retry Budgets",
      "detail": "P99 latency targets, max timeout per hop, and whether the call is safe to retry."
    },
    {
      "field": "Breaker Thresholds",
      "detail": "Failure rate/count window, open duration, and half-open probe count."
    },
    {
      "field": "Fallback Strategy",
      "detail": "Stale cache return, default response, async queue deferral, or fast 503."
    }
  ],
  "workflowSteps": [
    {
      "stepTitle": "Enforce Layered Timeouts",
      "actions": [
        "Set connect timeout (1-3s), socket/read timeout, and overall request deadline shorter than the upstream caller's timeout.",
        "Ensure retries fit within the remaining request deadline (retry budget) rather than multiplying total wait time."
      ]
    },
    {
      "stepTitle": "Configure Bulkheads per Dependency",
      "actions": [
        "Assign separate HTTP connection pools and max-concurrency semaphores (for example, max 20 concurrent calls) for each downstream service.",
        "Reject excess concurrent calls immediately when the bulkhead queue is full instead of letting requests pile up in memory."
      ]
    },
    {
      "stepTitle": "Implement Stateful Circuit Breakers",
      "actions": [
        "Wrap each external dependency client in a Closed -> Open -> Half-Open state machine (for example, opossum in Node, pybreaker/tenacity, sony/gobreaker).",
        "Count timeouts, 5xx, and network errors as failures; do NOT trip the breaker on 400/404 client errors."
      ]
    },
    {
      "stepTitle": "Add Jittered Retries Only for Idempotent Calls",
      "actions": [
        "Retry only transient errors (timeouts, 429, 502, 503, 504) on idempotent operations using exponential backoff with full jitter.",
        "Enforce a global retry-amplification cap (for example, max 2 retries, or retry budget <= 10% of traffic)."
      ]
    },
    {
      "stepTitle": "Test Chaos and Fallback Behavior",
      "actions": [
        "Simulate blackhole timeouts (hanging sockets) and 503 storms in integration tests to verify the breaker opens and bulkheads protect unrelated routes.",
        "Emit metrics and alerts on circuit_breaker_state_change."
      ]
    }
  ],
  "rules": [
    "Timeout hierarchy: client_deadline > server_handler_timeout > (downstream_attempt_timeout * attempts + backoff).",
    "Do NOT trip circuit breakers on 4xx client validation errors (400, 401, 403, 404, 422).",
    "Never wrap a non-idempotent POST without an idempotency key in automatic retries."
  ],
  "pitfalls": [
    "Using a single shared circuit breaker for all downstream services, causing an outage in email delivery to break checkout.",
    "Retrying synchronously 5 times with 10s timeouts inside an API handler, turning a 500ms route into a 50-second thread blocker.",
    "Retrying without jitter, creating synchronized retry storms that keep a recovering service down."
  ],
  "checklist": [
    "Per-dependency HTTP clients with explicit connect/read/total timeouts.",
    "Bulkhead concurrency limits isolating slow dependencies.",
    "Circuit breaker configured to ignore 4xx and emit state-change metrics.",
    "Chaos/fault-injection tests proving unrelated endpoints remain healthy during downstream hangs."
  ]
}""")


def build_template() -> Dict[str, str]:
    """Create starter JSON keyed by every required field."""
    return {item["field"]: "" for item in SKILL_SPEC["inputsRequired"]}


def validate_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate input JSON against required fields."""
    missing: List[str] = []
    present: List[str] = []
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        val = payload.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)
        else:
            present.append(field)
    total = len(SKILL_SPEC["inputsRequired"])
    score = round((len(present) / total) * 100, 1) if total else 100.0
    return {
        "skill": SKILL_SPEC["slug"],
        "ready": len(missing) == 0,
        "readinessPercent": score,
        "presentFields": present,
        "missingFields": missing,
    }


def render_runbook(payload: Dict[str, Any]) -> str:
    """Render structured Markdown runbook from supplied inputs."""
    lines = [
        f"# Runbook: [{SKILL_SPEC['id']}] {SKILL_SPEC['title']}",
        f"- Category: {SKILL_SPEC['category']}",
        "",
        "## Provided Inputs",
    ]
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        lines.append(f"- **{field}**: {payload.get(field, '<missing>')}")
    lines.append("")
    lines.append("## Workflow Steps")
    for idx, step in enumerate(SKILL_SPEC["workflowSteps"], start=1):
        lines.append(f"{idx}. **{step['stepTitle']}**")
        for act in step["actions"]:
            lines.append(f"   - {act}")
    lines.append("")
    lines.append("## Checklist")
    for chk in SKILL_SPEC["checklist"]:
        lines.append(f"- [ ] {chk}")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=f"Runner for {SKILL_SPEC['slug']}")
    parser.add_argument("--info", action="store_true")
    parser.add_argument("--checklist", action="store_true")
    parser.add_argument("--template", metavar="FILE")
    parser.add_argument("--validate", metavar="FILE")
    parser.add_argument("--runbook", metavar="FILE")
    args = parser.parse_args()

    if args.template:
        out_path = Path(args.template)
        out_path.write_text(json.dumps(build_template(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote starter input template to {out_path}")
        return 0
    if args.validate:
        data = json.loads(Path(args.validate).read_text(encoding="utf-8"))
        report = validate_payload(data)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["ready"] else 2
    if args.runbook:
        data = json.loads(Path(args.runbook).read_text(encoding="utf-8"))
        print(render_runbook(data))
        return 0
    if args.checklist:
        for idx, chk in enumerate(SKILL_SPEC["checklist"], start=1):
            print(f"{idx}. [ ] {chk}")
        return 0

    print(json.dumps({
        "id": SKILL_SPEC["id"],
        "slug": SKILL_SPEC["slug"],
        "title": SKILL_SPEC["title"],
        "category": SKILL_SPEC["category"],
        "requiredInputCount": len(SKILL_SPEC["inputsRequired"]),
        "workflowStepCount": len(SKILL_SPEC["workflowSteps"]),
    }, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
