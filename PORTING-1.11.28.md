# PromoHub 1.11.28

Implemented the seven requested GES Pasco ports while retaining PromoHub’s 1.11.x version scheme.

- Completed-result syncing: durable account queues, immutable first-acknowledged scores, 15-second request limit, 30-second to five-minute backoff and immediate manual retry. Only existing eligible paid, legacy Premium and administrator accounts use cloud syncing; complimentary and trial data remain local.
- Study backups: six-book bookmark/position and completed-result exports, same-account restore preview, duplicate protection, bookmark tombstones, newer-position merge and storage rollback. EPUBs, passwords and unfinished tests are excluded.
- Revision: original scores/trends and revision sessions are separate. Current mastery uses unique questions and latest retained outcomes; successful retries never regrade original tests.
- Reports: durable offline queue, submitted-report history, private internal reviewer notes and a separate user-visible response. No report changes answers or saved scores.
- Reader repair: stage all missing app resources before filling active-cache gaps; refuse mixed releases; preserve downloaded books and account data.
- Practice library: approved transfer of 18 existing GES sets with 1,242 questions into private full-library publications. See PAPER-COVERAGE.md for provenance and the 14 missing source questions.
- Content reviewers: active verified accounts can edit question sets and reports only. Administrator controls, payments, user administration, protected books and role assignment remain restricted. No production reviewer was assigned during this work.

Validation: 566 full regression checks passed, followed by two additional reconnect/backoff tests; all 30 Firestore emulator access-rule tests passed. Local guest preview shows only the 12-question starter and retains locked paid books. The deployed workflow runs the complete suite again before GitHub Pages publication.

Deployment order: protected quiz callables and access rules first, approved private paper import second, public application shell last. Source reference: GES Pasco 1.0.65, edition-mweqc70q. The migration is atomic, refuses conflicting target IDs and verifies both target collections after writing. Private question payloads remain ignored and are absent from public assets and Git.
