# Decisions (from HANDOVER §19, with corrections from SETUP/00-review.md)

last_verified: 2026-12-02
verified_by: SETUP/00-review.md sections 2 and 5 (C1-C10, O1-O20) applied to these lines

| ID | Decision | Why | Reverse cost |
|---|---|---|---|
| D1 | Versioned schemas: publish snapshots an immutable SchemaVersion | An insurance record must reproduce the form the applicant signed | High |
| D2 | Albanian only (sq); framework messages come free from the sq locale | Owner instruction | Low |
| D3 | Append-only audit log, soft delete for submissions (no hard delete in v1) | Unknown regulatory status; hard deletes cannot be undone later | Low now, high later |
| D4 | Server-side PDF with WeasyPrint, rendered in Linux (Docker) only | One renderer; Windows lacks GTK/Pango (O2) | Low |
| D5 | EUR, sq-AL, Europe/Tirane, USE_TZ=True (Tirane observes DST; O20 correction) | Market assumption; DST boundary needs a test | Low |
| D6 | Polling, no WebSocket in v1 | Nothing in v1 needs push | Low |
| D7 | Custom React admin, not Django admin | Owner rejected a back-office framework | High |
| D8 | Session cookies, not JWT | Server-side and revocable | High |
| D9 | JSONB values, no dynamic SQL view | Removes DDL-on-save, the mechanism of the rename data loss | High |

Python is 3.14 (C1). Money is Decimal, stored as strings (O10). Full reasoning: HANDOVER §19.2.
