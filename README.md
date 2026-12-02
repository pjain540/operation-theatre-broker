# Operating Theatre Broker

A multi-speciality hospital operating theatre scheduling engine with atomic multi-resource booking, priority preemption with bounded cascade, a tamper-evident SHA-256 hash-chained audit ledger, role-based access control, and a real-time React 18 timeline.

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 Timeline (Vite + TanStack Query)"] -->|REST + JWT| API["Express 5 API (TypeScript)"]
    API -->|SSE /api/v1/events/stream| UI
    UI -->|Client Validation| Rules["@ot-broker/scheduling-rules"]
    API -->|Server Validation & Cascade| Rules
    API -->|Transactions & Locks| Mongo[("MongoDB 7 (Replica Set rs0)")]
```

### Monorepo Layout
- `packages/scheduling-rules`: Pure TypeScript (`strict: true`, zero `any`, zero external scheduling libraries) containing half-open `[start, end)` interval math, turnover buffer checks, double-hat resource deduplication, and 4-level cascade simulation.
- `apps/backend`: Express 5 + Mongoose + Zod API with JWT RBAC (`SCHEDULER`, `EMERGENCY_COORDINATOR`, `AUDITOR`), idempotency, transactional booking/holds, hash-chained audit ledger, and SSE notifications.
- `apps/frontend`: React 18 + Vite + TanStack Query + React Router (`React.lazy`/`Suspense`) horizontal resource timeline with zoom (`day`/`12h`/`4h`), timezone display, drag-to-reschedule, and What-If cascade preview.

---

## Quick Start (Docker Compose)

```bash
docker compose up --build
```
- Frontend: `http://localhost:8080`
- Backend API & Swagger: `http://localhost:5000/api/v1/health`, `http://localhost:5000/api-docs`

### Local Development
```bash
npm install
npm run build -w packages/scheduling-rules
npm run dev:backend
npm run dev -w apps/frontend
```

### Running Tests
```bash
npm test -w packages/scheduling-rules
npm run test:backend
```

---

## Key Design Decisions & Concurrency Strategy

### 1. Atomic Multi-Resource Locking & MongoDB Transactions
A surgery requires 4 resources simultaneously (`THEATRE`, `SURGEON`, `ANAESTHETIST`, `EQUIPMENT_KIT`), with double-hat deduplication when a surgeon also acts as the anaesthetist.
- **Why MongoDB multi-document transactions?** Booking creation, cascade rescheduling of displaced bookings, `Idempotency` completion, and `AuditEvent` appending must all commit or roll back atomically (especially when a cascade exceeds depth 4).
- **Deadlock prevention:** Before checking conflicts, `acquireResourceLocks` increments `lockVersion` on all involved `Resource` documents in **sorted ID order**. Concurrent requests competing for overlapping resources serialize on the lowest shared resource lock or receive a MongoDB `WriteConflict` retried by `session.withTransaction`.
- **Standalone MongoDB trade-off:** Using transactions requires a MongoDB replica set (`rs0`, configured automatically in `docker-compose.yml`). Supporting standalone MongoDB without a replica set would require replacing `session.withTransaction` with a two-phase lease collection + compensating rollback saga.

### 2. Soft Holds & Lazy Expiry (No Cron Dependency)
- `POST /api/v1/holds` sets `holdExpiresAt = serverNow + 10 minutes` using only the server clock (immune to client clock skew).
- Read paths (`GET /bookings`, `simulateCascade`) treat `HELD` bookings with `holdExpiresAt <= serverNow` as free immediately and lazily mark them `EXPIRED` with an `EXPIRE` audit event.
- `POST /api/v1/holds/:id/confirm` re-checks `holdExpiresAt > serverNow` inside the transaction; if expired mid-confirm, it commits the `EXPIRED` transition and returns `409 Conflict`.

### 3. Optimistic Concurrency & Idempotency
- Every `Booking` carries a `version` field (`versionKey: "version"`). `PATCH /bookings/:id` and `POST /bookings/:id/cancel` require `version` and reject stale updates with `409 Conflict`.
- `Idempotency-Key` is scoped per `(userId, key)` with a unique index and a SHA-256 `requestHash` of the canonicalized request body. Identical retries replay the stored response; reused keys with a different body return `409 Conflict`.

### 4. Hash-Chained Audit Ledger & Canonical Serialization
Every state change (`CREATE`, `HOLD`, `CONFIRM`, `EXPIRE`, `BUMP`, `RESCHEDULE`, `CANCEL`) appends an `AuditEvent` inside the booking transaction:
- **Concurrency safety:** `AuditCounter` (`_id: "audit_ledger"`) is incremented via `findOneAndUpdate(..., { $inc: { seq: 1 } }, { session })`. Because MongoDB holds a transaction write lock on that single counter document, concurrent transactions are serialized, guaranteeing gap-free monotonic sequences and fork-free `prevHash` links.
- **Canonical Serialization (`canonicalStringify`):**
  1. Object keys sorted lexicographically at every nesting depth.
  2. `undefined` object properties omitted.
  3. `Date` serialized as UTC ISO-8601 (`toISOString()`).
  4. `ObjectId` serialized as 24-character hex string.
  5. `-0` normalized to `0`; `NaN` and `Infinity` rejected.
  6. Compact UTF-8 JSON (no whitespace).
- **Hash formula:** `hash = SHA-256(prevHash + canonicalStringify({ sequence, eventType, bookingId, actorId, timestamp, payload }))`, starting from genesis `prevHash = "0".repeat(64)`.

---

## Trade-offs & Known Limitations
1. **Replica set requirement:** Single-node `rs0` is used in `docker-compose.yml` to enable ACID transactions.
2. **48-hour slot search step:** `findEarliestValidSlot` scans in 15-minute increments (`DEFAULT_SLOT_STEP_MINUTES = 15`), trading sub-15-minute granularity for predictable cascade latency.
3. **Full-resource lock during cascades:** Cascade-capable writes lock active resources in sorted order to prevent cross-theatre race conditions during multi-level reschedules, which bounds write throughput on high-contention cascades.

---

## Walkthrough Demo Script (3–5 Minutes)
1. **Sign in as `SCHEDULER`** → Open Timeline (`/timeline`), create two `ELECTIVE` surgeries on `OT-1` and verify turnover buffer blocks appear greyed out. Create a 10-minute soft hold (`Create 10m Hold`) and confirm it.
2. **Sign in as `EMERGENCY_COORDINATOR`** → Fill in an `EMERGENCY` surgery overlapping the first elective and click **Preview (Dry-Run)**. Inspect the **What-If Cascade Preview** panel showing before/after times and total patient delay in minutes. Click **Confirm & Commit** and watch the bumped elective block animate to its new slot.
3. **Sign in as `AUDITOR`** → Open **Audit Verify** (`/audit`) and click **Verify Chain** (`CHAIN VALID`). Mutate an `AuditEvent` payload in MongoDB and click **Verify Chain** again to observe `TAMPER / GAP DETECTED` with the exact sequence number and reason.
