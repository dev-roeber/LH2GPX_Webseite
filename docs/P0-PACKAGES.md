# P0 development programme · 18.12.2026

**Einordnung am 20.12.2026.** Die folgenden Abschnitte dokumentieren den damaligen Plan oder Verlauf. Für den geprüften Betrieb auf `5026836` gelten der [Betriebsnachweis](../deploy/WEB1.md), die [offenen Arbeiten](../ROADMAP.md) und die [Sync-API](SYNC-API.md). Der Tracker nutzt bereits Gerätekopplung, Live-Versand und Abgleich. Eine vollständige Geräteabnahme steht aus.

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

## Package 02 — overlapping import references (user decision, 18.12.2026)

If file A and file B contain the same point, deleting A must not delete that point while
B refers to it. Migration 021 (after merged monitoring PR #70 / migration 020)
introduces RLS-protected per-import point references, and a partial exact unique index on
new points. Legacy rows remain unchanged; all supported ingress paths check both legacy
and new points under the shared account lock. The partial index is a second guard for
new rows, not a fully backfilled uniqueness constraint. Existing historical duplicate
relationships cannot be reconstructed if their original upload data was discarded.

When deleting the owning import or tracker track, a remaining import reference receives
the point at its corresponding segment/sequence position. This is a move, not a copy:
its import count and the account quota stay consistent; the last reference deletion
releases the physical point's quota. The moved-to track is queued for sync reload,
removed track gets its existing tombstone; existing destination share snapshots remain frozen.
Account export includes reference metadata. Tests include original import deletion with
an overlapping remaining import and deletion of a tracker-owned point referenced by
an import. The existing event dedup identity is separate; the user's reference-retention
decision concerns GPS points, not historical events.

**Deployment dependency:** #70 merged and migration 020 applied before this branch was integrated. Migration 021 is additive, and DB checks and release gates include both 020 and 021. No automatic retroactive deduplication. Reference metadata adds physical database storage; logical quota still counts unique points once. A separate per-account cap of 4,194,304 reference rows bounds repeated duplicate imports under the same account lock; exceeding it rejects the entire commit, preserves the preview, and frees capacity when an import is deleted. This cap is not a measurement of actual disk bytes; large synthetic-account benchmarking and physical-size accounting remain follow-up operating improvements.

**Synthetic server benchmark:** isolated PostGIS database, 250,000 pre-migration points, 50,000 overlapping positions. Migration ~150 ms; reference insertion ~5.6 s; retaining 50,000 points on deletion ~11.1 s, quota 12,800,000 bytes. This exposed the default 3-second API statement timeout; explicit deletion now receives a bounded 300-second statement budget under the account lock. Rehoming drops redundant self-references while keeping the other imports' references. Additional benchmarks at million-point scale remain follow-up work.

## Package 15 — event-driven live snapshots

Migration 022 adds commit-time notifications for receipts, device permissions, privacy zones and session deletion. A dedicated autocommit listener multiplexes bounded per-account subscriptions with hashed routing keys. Each snapshot reauthorises the original account and reads the RLS-filtered latest point; event IDs are per connection, reconnect receives a fresh snapshot, not historical replay. Heartbeats reconcile lost notices, periodic fallback covers listener failure. Browser reconnect uses exponential backoff and pauses when hidden. Real-device and multi-hour soak checks remain explicit operational tests.
