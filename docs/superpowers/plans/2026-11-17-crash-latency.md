# Crash latency implementation plan

Goal: implement the accepted CRASH-LATENCY.md recommendations locally, retaining the green reset, existing financial rules, proofs and durable operation replay. User requested this checkout for another agent to deploy; no commits/push/deploy. Execute inline.

Architecture: native ws server on standalone Node and a dedicated Vercel function; bound per-player/per-round connections reuse the existing HTTP application boundary in process for authentication, owner checks, rate limits and atomic executeOnce settlement. Small ordered confirmed updates, bounded reconnect, HTTP fallback and same-operation recovery. Prepare cashout envelope during a round, dispatch before DOM work, and collect bounded local duration diagnostics plus Server-Timing.

Constraints: Node 22; no schema or financial-clock changes; no hidden data sent; no browser-decided payouts; no production configuration guesses; preserve user edits and previous local color repair.

- [x] Task 1: write failing dispatch and channel tests. Add ws dependency, server channel and authorized route. Test bad origins/auth/ownership/payload, revoked sessions, concurrent/replayed cashout, cold HTTP recovery and lifecycle cleanup.
- [x] Task 2: implement client channel and fallback with sequence/round binding, pending ack rejection, bounded reconnect, stalled-connection recovery. Integrate existing casino update processing and round/scope cleanup. Test connection loss/reconnect and late messages.
- [x] Task 3: prepare durable cashout operation before press, send without hashing/render on warm path, update pending controls in place; retain busy/context protection and same HTTP operation on ambiguous replies. Add bounded timing diagnostics and server storage-wait/decision/response timing. Test actual dispatch order and payout recovery.
- [x] Task 4: run npm run check, focused real Chrome and PostgreSQL verification where available. Review final diff; document measured local evidence and deployment checks. Update existing Obsidian note; Graphify unavailable, intake pending.

Review focus: stale account/season/round frames; socket/HTTP races settling once; dropped acknowledgements and no replay into next round; expired connections/cookies and limits; delayed polls cannot overwrite newer money or expose future crash points. Every round's accepted server-side automatic target remains independent of transport.

Ruling: retain the shared transactional state row and existing processing-time rule. Changing either requires a separate migration/rules design. Instrument pool/lock/transaction waits now. Production regions require the connected deployment agent's verification.

Completion: syntax + 235 code/HTTP tests, 77 full Chrome workflows, four focused Crash Chrome groups, six disposable PostgreSQL checks passed. Recovery lifecycle findings fixed and reviewed. Deployment handoff: docs/CRASH-DEPLOYMENT-HANDOFF.md. Work remains local; Obsidian updated, Graphify unavailable/pending.
