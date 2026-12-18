# P0 development programme · 18.12.2026

Sebastian prioritised the following eleven packages. Work sequentially; do not mark a
package complete without passing its acceptance tests and documenting actual deployment
status. Existing P0 prerequisites (01 autonomous import finalisation, 03 reliability,
04 monitoring/production gates) remain critical. No automatic historical data deletion.
The Vault holds the authoritative roadmap; this document mirrors the implementation order.

| Order | Package | Acceptance gate |
|---:|---|---|
| 1 | 02 Account-wide deduplication | Exact keys for imports/live/sync; concurrent and in-batch regression tests; actual quota deltas; provenance and safe deletion semantics, no retroactive erasure |
| 2 | 05 Google Takeout | Streaming parser fixtures for classic, semantic and mobile exports, time offsets, events and paths; real anonymised device export checks |
| 3 | 06 Server statistics | One raw-data server computation for web/app/shared reports; timezones, privacy, cache/invalidation, KPI parity |
| 4 | 07 Import centre | Durable autonomous finalisation (01 dependency), resumable upload, job history, phase/estimated ETA, retry/cancel and result diagnostics |
| 5 | 09 Map engine | Tenant-safe viewport/zoom/time-selective MVT and heatmap, detail fallback, measured large-account performance |
| 6 | 11 iOS sync | Separate iOS repository audit; device opt-in, offline outbox, cursor/tombstones, large-data transfer, tests and device acceptance |
| 7 | 15 Live tracking | Event-driven notifications, reconnection, bounded streams, consent/revocation and parallel tests |
| 8 | 16 Unified design | Responsive Gelände components, accessibility, reduced motion, browser/visual/Lighthouse gates |
| 9 | 17 Statistics dashboard | Server KPI contract from 06, accessible charts, comparison and quality, time/source/region/device filters |
| 10 | 19 3D expansion | Interactive routes and terrain, progressive effects, adaptive GPU budget, 2D and reduced-motion fallbacks, rights and browser tests |
| 11 | 20 Landing page | Original LH2GPX design, public synthetic demo, story/CTA, SEO, accessibility and mobile performance |

## Package 02 — first implementation slice

The existing import preview already has a unique point key per upload. Import commit,
live ingest and iOS sync now use one transaction-scoped PostgreSQL advisory lock per
account (the existing live/sync lock). Point identity is the exact normalised timestamp
and stored WGS84 latitude/longitude, not rounded coordinates; no fuzzy deletion.
Live/sync only query submitted keys, not an entire time range; remove repeated keys
inside each batch before insertion. Sync retry of an occupied sequence slot reports zero
new points and does not increase quota. Import events compare the complete represented
event including destination and metadata, and de-duplicate identical rows in one
statement. Import/sync deletion shares the lock. Existing points remain unchanged.

This is deliberately migration-free while the separate monitoring PR uses 020.sql.
The lock serialises supported API writers; it is not a universal unique database
constraint for arbitrary SQL inserts. The first stored track retains ownership;
deleting a duplicate-only import does not delete the original point. Detailed source
provenance, global database key enforcement covering pre-existing duplicates and
historical dedup review remain open; do not silently reassign or delete existing data.
No automatic change of retention rules. Exact duplicates are covered by regression
tests in backend/tests/test_dedup.py, including simultaneous ingress across all three
API routes, intra-batch duplicates, exact distinct measurements, event destination
distinctions and quota/refund/retry checks. Tests require disposable PostGIS;
results must be recorded separately after CI execution.
