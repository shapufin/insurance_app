# Decisions (from HANDOVER §19, updated through UI parity audit rounds 1-17)

last_verified: 2026-12-10
verified_by: Backend pytest, frontend vitest/typecheck/build, and round-17 visual audit

| ID | Decision | Why | Reverse cost |
|---|---|---|---|
| D1 | Versioned schemas: publish snapshots an immutable SchemaVersion | An insurance record must reproduce the form the applicant signed | High |
| D2 | Bilingual EN/SQ with independent persisted choices for admin (`vc_locale`) and client portal (`vc_portal_locale`); default `sq` | Matches mockup locale switcher while preserving independent admin/client preferences | Low |
| D3 | Append-only audit log, soft delete for submissions (no hard delete in v1) | Unknown regulatory status; hard deletes cannot be undone later | Low now, high later |
| D4 | Pure-Python quote PDF export (`submissions/services/pdf.py`) for downloads and same-origin inline preview (`X-Frame-Options: SAMEORIGIN`), now laid out as the mockup's A4 policy schedule (brand header, parties, itemized premium table, signature/issuer, submitted answers) with `?locale=sq\|en`; WeasyPrint Linux Docker rendering deferred | Works cross-platform including Windows dev hosts; avoids GTK/Pango dependency until Linux prod | Low |
| D5 | EUR (`SiteSettings.currency_symbol`/`currency_code`), sq-AL, Europe/Tirane, USE_TZ=True | Market assumption; DST boundary needs a test | Low |
| D6 | Polling, no WebSocket in v1 | Nothing in v1 needs push | Low |
| D7 | Custom React admin, not Django admin | Owner rejected a back-office framework | High |
| D8 | Session cookies, not JWT | Server-side and revocable | High |
| D9 | JSONB values, no dynamic SQL view | Removes DDL-on-save, the mechanism of the rename data loss | High |

Python is 3.14 (C1). Money is Decimal, stored as strings (O10). Full reasoning: HANDOVER §19.2.
