#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const SKILL_SPEC = {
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
};

function buildTemplate() {
  const tpl = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    tpl[item.field] = "";
  }
  return tpl;
}

function validateInput(payload) {
  const present = [];
  const missing = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const val = payload[item.field];
    if (val === undefined || val === null || String(val).trim() === "") missing.push(item.field);
    else present.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const score = total > 0 ? Math.round((present.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missing.length === 0, readinessPercent: score, presentFields: present, missingFields: missing };
}

function renderFullPlaybook(payload) {
  const val = validateInput(payload || {});
  const out = [
    `# Playbook: [${SKILL_SPEC.id}] ${SKILL_SPEC.title}`,
    `Ready: ${val.ready} (${val.readinessPercent}%)`,
    "",
    "## Steps",
  ];
  SKILL_SPEC.workflowSteps.forEach((s, i) => {
    out.push(`${i + 1}. ${s.stepTitle}`);
    s.actions.forEach((a) => out.push(`   - ${a}`));
  });
  out.push("", "## Rules");
  SKILL_SPEC.rules.forEach((r) => out.push(`- ${r}`));
  return out.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const target = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(target, JSON.stringify(buildTemplate(), null, 2) + "\n", "utf8");
    console.log("Created template:", target);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const result = validateInput(JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  if (args.includes("--checklist")) {
    SKILL_SPEC.checklist.forEach((item, i) => console.log(`${i + 1}. [ ] ${item}`));
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    requiredFields: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { SKILL_SPEC, buildTemplate, validateInput };
