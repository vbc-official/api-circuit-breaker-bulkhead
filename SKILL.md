---
name: api-circuit-breaker-bulkhead
description: >-
  Use when: Integrating flaky or latency-sensitive third-party APIs (payment gateways, LLM providers, shipping APIs, legacy ERPs). Prevents cascading failures in distributed systems using strict timeouts, jittered retries, stateful circuit breakers, bulkhead isolation, and load shedding. Produces: Per-dependency HTTP clients with explicit connect/read/total timeouts. | Kích hoạt khi cần: Mẫu Chịu lỗi với Timeouts, Circuit Breakers và Bulkheads - Ngăn chặn lỗi dây chuyền trong hệ thống phân tán bằng timeout chặt chẽ, thử lại có jitter, circuit breaker có trạng thái, cô lập bulkhead và giảm tải chủ động..
---

# Resilience Patterns with Timeouts, Circuit Breakers, and Bulkheads (Mẫu Chịu lỗi với Timeouts, Circuit Breakers và Bulkheads)

> **Language Rule / Quy tắc ngôn ngữ:** Respond in the user's language (English or Vietnamese) or bilingually when requested.
> **Category / Danh mục:** Backend & API Architecture | **Repository:** `vbc-official/api-circuit-breaker-bulkhead`
> **VI Summary:** Ngăn chặn lỗi dây chuyền trong hệ thống phân tán bằng timeout chặt chẽ, thử lại có jitter, circuit breaker có trạng thái, cô lập bulkhead và giảm tải chủ động.

## 1. When to Use / Khi nào kích hoạt
- Integrating flaky or latency-sensitive third-party APIs (payment gateways, LLM providers, shipping APIs, legacy ERPs).
- Preventing one slow downstream dependency from exhausting all worker threads/connections and taking down the entire API.
- Designing graceful degradation and fallback responses under partial outages.

## 2. Core Principles & Standards / Nguyên tắc & Tiêu chuẩn
- Timeouts first, always: never make a network call without explicit connect, read, and total-request timeouts.
- Fail fast with circuit breakers: stop sending traffic to a known-broken dependency so it can recover and callers get immediate fallback/503.
- Isolate blast radius with bulkheads: partition connection pools and concurrency semaphores per downstream dependency.

## 3. Required Inputs / Dữ liệu đầu vào
| Input Field | Requirement & Format |
| :--- | :--- |
| **Downstream Dependencies** | List of external APIs/internal services, their SLAs, and criticality (critical vs degradable). |
| **Timeout & Retry Budgets** | P99 latency targets, max timeout per hop, and whether the call is safe to retry. |
| **Breaker Thresholds** | Failure rate/count window, open duration, and half-open probe count. |
| **Fallback Strategy** | Stale cache return, default response, async queue deferral, or fast 503. |

## 4. Step-by-Step Workflow / Quy trình thực hiện
### Step 1: Enforce Layered Timeouts
  - Set connect timeout (1-3s), socket/read timeout, and overall request deadline shorter than the upstream caller's timeout.
  - Ensure retries fit within the remaining request deadline (retry budget) rather than multiplying total wait time.

### Step 2: Configure Bulkheads per Dependency
  - Assign separate HTTP connection pools and max-concurrency semaphores (for example, max 20 concurrent calls) for each downstream service.
  - Reject excess concurrent calls immediately when the bulkhead queue is full instead of letting requests pile up in memory.

### Step 3: Implement Stateful Circuit Breakers
  - Wrap each external dependency client in a Closed -> Open -> Half-Open state machine (for example, opossum in Node, pybreaker/tenacity, sony/gobreaker).
  - Count timeouts, 5xx, and network errors as failures; do NOT trip the breaker on 400/404 client errors.

### Step 4: Add Jittered Retries Only for Idempotent Calls
  - Retry only transient errors (timeouts, 429, 502, 503, 504) on idempotent operations using exponential backoff with full jitter.
  - Enforce a global retry-amplification cap (for example, max 2 retries, or retry budget <= 10% of traffic).

### Step 5: Test Chaos and Fallback Behavior
  - Simulate blackhole timeouts (hanging sockets) and 503 storms in integration tests to verify the breaker opens and bulkheads protect unrelated routes.
  - Emit metrics and alerts on circuit_breaker_state_change.

## 5. Rules, Formulas & Guardrails / Quy tắc kiểm soát
- Timeout hierarchy: client_deadline > server_handler_timeout > (downstream_attempt_timeout * attempts + backoff).
- Do NOT trip circuit breakers on 4xx client validation errors (400, 401, 403, 404, 422).
- Never wrap a non-idempotent POST without an idempotency key in automatic retries.

## 6. Common Pitfalls & Verification Checklist / Lỗi thường gặp & Checklist nghiệm thu
### Common Pitfalls to Avoid
- [!] Using a single shared circuit breaker for all downstream services, causing an outage in email delivery to break checkout.
- [!] Retrying synchronously 5 times with 10s timeouts inside an API handler, turning a 500ms route into a 50-second thread blocker.
- [!] Retrying without jitter, creating synchronized retry storms that keep a recovering service down.

### Verification Checklist
- [ ] Per-dependency HTTP clients with explicit connect/read/total timeouts.
- [ ] Bulkhead concurrency limits isolating slow dependencies.
- [ ] Circuit breaker configured to ignore 4xx and emit state-change metrics.
- [ ] Chaos/fault-injection tests proving unrelated endpoints remain healthy during downstream hangs.
