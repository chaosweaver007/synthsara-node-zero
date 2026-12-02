 # Witness Ledger reference subsystem

Requires Node 24. Run `npm run test:ledger` from repository root. Portal tests remain separate; CI runs both. No browser import or payment endpoint is provided.

v0.1 and v0.2 use different tables and nonce encodings. Never switch an active ledger to v0.2 without an explicit audited migration preserving every consumed authorization and trusted checkpoint. No migration is implemented; use fresh test databases only. Do not treat a fresh v2 table as proof that a nonce is unused in v1.

Receipt and checkpoint keys must be independently trusted. A signed checkpoint alone does not establish freshness; the caller must obtain the latest trusted checkpoint from an independent monotonic source. Unanchored suffixes can be lost. Key custody and rotation, real consent proof verification, authenticated revocation, and financial execution are not implemented. Test-only verifiers are not production authority. Genesis remains unchanged.
