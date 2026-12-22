# ARCHITECTURE_BLUEPRINT.md - SnowShield Clean Room & Data Monetization (Demo #3)

## 1. Executive Business Problem & Snowflake Fit

**Fictional Ecosystem Partners (100% Synthetic):**
- **Party A (Provider - AWS `sa-east-1`):** **Banco Meridiano S.A.** - 4,000 synthetic cardholders (`party_a_bank.cardholders` & `party_a_bank.card_transactions`), holding tokenized `cpf_sha256`, card spend, credit tier, and synthetic fraud flags.
- **Party B (Consumer - GCP `southamerica-east1`):** **Rede Atlantico Commerce** - 4,000 synthetic omnichannel shoppers (`party_b_retail.ad_impressions` & `party_b_retail.checkout_events`), holding tokenized `cpf_sha256`, retail media ad exposures, device clusters, and checkout conversion signals.

**Real Customer Pain (LGPD + Multi-Cloud Egress + Monetization):**
1. **LGPD Art. 7 & 46 Barrier:** Neither party can legally ship raw CPFs, emails, or transaction histories via CSV/SFTP to measure closed-loop Retail Media ROAS or cross-institution fraud rings without triggering LGPD data-controller liability and massive security exposure.
2. **Multi-Cloud Silos & Egress Tax:** Party A runs on AWS while Party B runs on GCP. Replicating terabytes across clouds creates high cloud egress fees, brittle ETL pipelines, and stale datasets.
3. **Untapped Data Monetization:** Enterprises sit on governed high-signal datasets but lack a secure, metered distribution channel (Snowflake Marketplace + Native Apps) to monetize clean-room insights as recurring revenue.

**Snowflake Senior SE JD Pillars Demonstrated (Completing 100% JD Coverage across the 3-Demo Suite):**
- **Snowflake Data Clean Rooms (Zero-Copy Dual-Schema Isolation):** Real DuckDB 1.5.2 isolated schemas (`party_a_bank` and `party_b_retail`) joined strictly inside approved aggregate templates - zero raw rows leave either enclave.
- **Real Mathematical Differential Privacy (`Laplace Noise`) + `k-anonymity` Enforcement:** Live interactive `k-anonymity` threshold (`20 .. 150`) that dynamically suppresses small re-identifiable cohorts (`SUPPRESSED < k`) AND live Differential Privacy `epsilon` (`0.25 .. 5.0`) applying calibrated `Lap(sensitivity / epsilon)` noise while decrementing a real **Cumulative Privacy Budget (`epsilon_budget = 10.0`)**.
- **Active Clean Room Privacy Firewall & Non-Scripted Attack Tester:** Allows executives or security architects to submit ANY SQL query (or prebuilt attack vectors like individual lookup, raw `cpf_sha256` exfiltration, or high-granularity re-identification) and watch the Aggregation/Join Policy Firewall actively BLOCK unsafe queries, cite the exact Snowflake Policy rule + LGPD rationale, and record the violation in a live immutable audit log.
- **Live Cortex Clean Room Advisor (Gemini 2.5 Flash/Pro BFF):** Answers natural-language questions by choosing/generating safe aggregate cross-party SQL, while actively refusing prompts asking to expose individual customers!
- **Multi-Cloud Zero-Copy Economics & Snowflake Marketplace Monetization Calculator:** Live interactive financial calculator comparing Legacy Cross-Cloud ETL/SFTP vs Snowflake Cross-Cloud Auto-Fulfillment Zero-Copy + Marketplace Native App ARR revenue model.
- **Production Snowsight Clean Room Deploy Pack (4 files):** `01_provider_cleanroom_setup.sql`, `02_consumer_join_aggregation_policy.sql`, `03_cleanroom_template_dp.yaml`, `04_marketplace_native_app_manifest.yml`.

---

## 2. System Architecture

```
Browser (1440x900 Deep Teal-Obsidian Blueprint UI - Pure DOM, Zero innerHTML)
   |  GET/POST 127.0.0.1:8797 (Strict CSP, Rate Limit, No-Store)
   v
server.py (ThreadingHTTPServer BFF - 127.0.0.1 only)
   |-- db_engine.py        -> DuckDB 1.5.2 Dual-Schema Enclave (`party_a_bank` + `party_b_retail`),
   |                          4,000 synthetic tokenized customers, real SHA-256 join overlap (~38%),
   |                          seeded synthetic cross-entity fraud rings, immutable audit log
   |-- cleanroom_engine.py -> Approved Clean Room Templates, Real Laplace Differential Privacy noise,
   |                          live k-anonymity cohort suppression, SQL Privacy Firewall AST/regex guard,
   |                          Privacy Budget tracker, Multi-Cloud ROI & Marketplace ARR calculator,
   |                          Gemini 2.5 Flash/Pro Clean-Room Advisor BFF
   |-- snowflake_native.py -> 4 native Snowflake Clean Room SQL / YAML / Native App production files
```

## 3. REST API Contract

- `GET  /api/overview` -> Enclave status, Party A (AWS) & Party B (GCP) row/token metadata, live Privacy Budget meter, recent Audit Log, and default Attribution ROAS preview.
- `POST /api/cleanroom/run-template` -> Executes an approved Clean Room template (`attribution_roas`, `fraud_ring_overlap`, `cobrand_audience_sizing`) with live `k_threshold`, `epsilon`, and optional `apply_dp` flag; decrements epsilon budget, returns raw-suppressed vs DP-protected rows, suppressed count, and native Snowflake Clean Room SQL.
- `POST /api/firewall/test` -> Evaluates ANY custom SQL or attack payload against the Snowflake Join + Aggregation Policy Firewall. Blocks raw PII/ID projections, non-aggregated queries, `SELECT *`, `HAVING COUNT(*) < k`, and DDL/DML; executes safe aggregate SQL through DuckDB with `k-anonymity` check; logs every ALLOW/BLOCK event.
- `POST /api/advisor/ask` -> Natural-language Clean Room Advisor (Gemini 2.5 Flash/Pro BFF + failsafe). Detects PII-exfiltration intent and refuses safely, or generates & runs a safe aggregate enclave query.
- `POST /api/roi/calculate` -> Live Multi-Cloud Zero-Copy TCO & Snowflake Marketplace Native App monetization calculator.
- `GET  /api/deploy-pack` -> Returns the 4 production Snowflake Clean Room / Marketplace Native App files.
- `POST /api/session/reset` -> Resets privacy budget (`10.0 epsilon`), audit log, and deterministic enclave state.

---

## 4. Verification Plan

### Automated Security Check
- **Security Scanner**: Run a static & dynamic security scan across all newly created Python, HTML, CSS, and JS files checking for XSS (`innerHTML`/`outerHTML`/`insertAdjacentHTML`/`eval`), SQL injection, privacy-firewall bypasses, path traversal, exposed API secrets, non-loopback binds, and missing HTTP security headers. Fix and re-scan if any finding is detected.
- **Security Audit**: Audit input validation, DuckDB `enable_external_access = false`, server-side-only `.env` secret handling, strict `GET`/`POST` allowlist, rate limiting, and zero real PII/corporate data, documenting findings in the security audit walkthrough artifact.
