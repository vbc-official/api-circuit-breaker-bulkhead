import fs from "node:fs";
import path from "node:path";

export interface SkillInputSpec {
  field: string;
  detail: string;
}

export interface WorkflowStepSpec {
  stepTitle: string;
  actions: string[];
}

export interface SkillSpecification {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  language: string;
  inputsRequired: SkillInputSpec[];
  workflowSteps: WorkflowStepSpec[];
  rules: string[];
  pitfalls: string[];
  checklist: string[];
}

export interface ValidationSummary {
  slug: string;
  ready: boolean;
  readinessPercent: number;
  presentFields: string[];
  missingFields: string[];
}

export const SKILL_SPEC: SkillSpecification = {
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

export function createInputTemplate(): Record<string, string> {
  const template: Record<string, string> = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    template[item.field] = "";
  }
  return template;
}

export function validateSkillInput(payload: Record<string, unknown>): ValidationSummary {
  const presentFields: string[] = [];
  const missingFields: string[] = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const raw = payload[item.field];
    const hasValue = raw !== undefined && raw !== null && String(raw).trim().length > 0;
    if (hasValue) presentFields.push(item.field);
    else missingFields.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const readinessPercent = total > 0 ? Math.round((presentFields.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missingFields.length === 0, readinessPercent, presentFields, missingFields };
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (args.includes("--checklist")) {
    console.log(SKILL_SPEC.checklist.map((item, idx) => `${idx + 1}. [ ] ${item}`).join("\n"));
    return;
  }
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const outPath = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(outPath, JSON.stringify(createInputTemplate(), null, 2) + "\n", "utf8");
    console.log("Wrote template:", outPath);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")) as Record<string, unknown>;
    const result = validateSkillInput(parsed);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    inputs: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (process.argv[1] && process.argv[1].endsWith("skill_runner.ts")) {
  runCli();
}
