# Architecture Blueprint - SnowPulse Intelligence (Snowflake AI Data Cloud Demo)

**Authors:** Solutions Architect + AI Architect Specification  
**Target Audience:** Snowflake Brazil Senior SE Hiring Team, Technical Panel, Executive Leadership (VP / Field CTO), and Enterprise FSI / GTM Buyers  
**Core Thesis:** Demonstrate live, zero-data-movement Enterprise AI over governed structured + unstructured + semi-structured data, combining Snowflake's 2026 flagship stack (**Snowflake CoWork / Intelligence**, **Cortex Agents**, **Cortex Analyst**, **Cortex Search**, **Horizon Catalog**, **Apache Iceberg**, **Openflow / VARIANT Ingestion**, and **Snow on Snow**) with Cloud Space executive demo craft.

---

## 1. Market Research Synthesis (What Snowflake Sells Most in 2025-2026)

1. **The #1 Enterprise Pain Point:** Business executives and analysts waste hours cross-referencing quantitative data in SQL marts with qualitative compliance/policy PDFs. Raw chatbots hallucinate SQL aggregates and leak governed PII.
2. **Snowflake's Winning 2026 Product Pillars:**
   - **Snowflake CoWork (formerly Snowflake Intelligence) & Cortex Agents:** Conversational enterprise workspace orchestrating **Cortex Analyst** (deterministic Text-to-SQL over Semantic Views + Verified Queries) and **Cortex Search** (native hybrid vector + lexical RAG) inside the account perimeter.
   - **Multi-Model Foundation Choice (Zero Lock-In):** Customers select **Gemini, Anthropic Claude, or OpenAI** models per workload without moving data outside Snowflake (explicitly highlighted by Snowflake Recruiting during Phase 1).
   - **Snowflake Horizon Catalog & Horizon Context:** Unified Row-Access Policies (RAP), Dynamic Data Masking (DDM), and semantic lineage applied *before* any LLM or analyst reads a row.
   - **Apache Iceberg Open Tables & VARIANT Semi-Structured Data:** Zero-copy multi-cloud interoperability + real-time JSON ingestion into Dynamic Tables.
   - **Consumption & FinOps Transparency:** Compute/Storage decoupling, instant Virtual Warehouse scaling (`XS` -> `XL`), 24h **Result Cache** (`0 credits` on repeated queries), and micro-partition pruning diagnostics.
   - **"Snow on Snow" Culture:** Snowflake teams build internal AI agents (e.g., Recruiting Hiring Assistant) on Snowflake itself and turn proven patterns into customer accelerators.

---

## 2. Joint Solutions Architect + AI Architect System Diagram

```text
+-------------------------------------------------------------------------+
|   Executive & SE Frontend (Kiosk-Ready Editorial Snowsight UI)          |
|   - Context Pack Switcher: [FSI Regulated Bank] | [Snow on Snow GTM]    |
|   - Horizon RBAC Role Switcher: ACCOUNTADMIN_CRO | RISK_SP | AUDITOR    |
|   - 4 Interactive Workspaces:                                           |
|     1. CoWork / Cortex Agent (NL -> Analyst SQL + Search RAG + LLM)     |
|     2. Snowsight Live SQL Lab (Real DuckDB OLAP + Query Profile/Cache)  |
|     3. Live API Ingestion & Iceberg (Real FX REST API -> VARIANT JSON)  |
|     4. Production Snowflake Deploy Pack (Native SQL / YAML / Streamlit) |
+-----------------------------------+-------------------------------------+
                                    | JSON over HTTP (127.0.0.1 BFF)
                                    v
+-------------------------------------------------------------------------+
|   Secure Python BFF Gateway (server.py - 127.0.0.1 only)                |
|   - Strict CSP, X-Content-Type-Options, X-Frame-Options, Rate Limiting  |
|   - Input validation & read-only SQL AST guard (SELECT/WITH only)       |
|   - Live First, Failsafe Always: Gemini API via server env + fallback   |
+------------------+----------------------------------+-------------------+
                   |                                  |
                   v                                  v
+-----------------------------------+  +----------------------------------+
|  Real Columnar OLAP Engine        |  |  Real External REST API Bridge   |
|  (DuckDB 1.5.2, external_access=0)|  |  - api.frankfurter.app (USD/BRL) |
|  - Horizon RBAC Views (RAP + DDM) |  |  - Live Webhook JSON Simulator   |
|  - 5,700+ realistic synthetic rows|  |  - Dynamic Table VARIANT Flatten |
|  - Result Cache + Credit Meter    |  +----------------------------------+
+-----------------------------------+
                   |
                   v
+-------------------------------------------------------------------------+
|  Cortex Search Corpus (Indexed Compliance, Risk & GTM Playbook Chunks)  |
|  - BACEN Res. 4.966 Credit Provisioning Policy (Banco Meridiano)        |
|  - LGPD PII Masking & GenAI Governance Standard                         |
|  - Snowflake Horizon + Iceberg Multi-Cloud FinOps Architecture Guide    |
|  - Snow on Snow GTM Recruiting & SE Capacity Playbook                   |
+-------------------------------------------------------------------------+
```

---

## 3. Multi-Vertical Context Packs (SOP Section 5 Reuse)

1. **Pack 1 (Default) - FSI Regulated Bank (`Banco Meridiano S.A.` - Synthetic Brazil FSI):**
   - **Flagship "Drop the Mic" Multi-Intent Prompt:** *"Qual foi nossa taxa de inadimplência corporativa no Nordeste no Q3/2026, quais setores puxaram o risco, e nossa política interna BACEN exige provisionamento adicional?"*
   - **Behind the Scenes:** Cortex Analyst executes live DuckDB SQL (`CTE` + `GROUP BY` + `CASE WHEN` under active Horizon Role) -> returns exact **4.62% default rate** in Nordeste -> Cortex Search retrieves **Credit Risk Policy Section 4.2 (threshold > 4.0% triggers Stage 2 provisioning + CRO committee review)** -> Multi-LLM synthesizes CFO & CTO-ready answer with clickable SQL + policy citations!
   - **Horizon Live Demo Moment:** Switch role from `ACCOUNTADMIN_CRO` to `REGIONAL_RISK_OFFICER_SP` -> Row-Access Policy immediately restricts all data & Agent answers to **Sudeste - SP** only (`2.18%` default rate). Switch to `FINOPS_AUDITOR` -> Dynamic Data Masking redacts CPFs, emails, and legal names live in SQL results and Agent tables!
2. **Pack 2 - "Snow on Snow" GTM & Hiring Intelligence (Homage to Snowflake Recruiting):**
   - **Flagship Prompt:** *"Compare a velocidade do funil de contratação de Solution Engineers vs Account Executives no Q4, identifique o maior gargalo técnico e sugira ações segundo nosso Hiring Playbook."*
   - **Behind the Scenes:** Queries real DuckDB `SNOW_ON_SNOW.GTM_RECRUITING_FUNNEL` table (`Window Functions` + conversion funnel SQL) + retrieves chunks from the *Snow on Snow GTM Recruiting Playbook* (AI fluency rubrics, HackerRank conversion benchmarks, multi-level hiring bands).

---

## 4. Real Data Warehouse Schema (DuckDB 1.5.2)

- `fsi_customers` (`500` rows): customer_id, legal_name, cpf_cnpj, email, region, segment, kyc_risk_tier, aum_brl, relationship_manager
- `fsi_loans` (`1,200` rows): loan_id, customer_id, region, sector, quarter, principal_brl, interest_rate_pct, days_past_due, is_default, provisioned_brl
- `fsi_transactions` (`4,000` rows): tx_id, customer_id, tx_date, channel (`PIX`, `TED`, `FX_WIRE`, `CREDIT_LINE`), amount_brl, status
- `raw_openflow_events` (live JSON `VARCHAR` mimicking Snowflake `VARIANT`): event_id, ingested_at, source_system, payload_json (populated at boot + updated LIVE from `api.frankfurter.app` REST API and custom JSON ingestion!)
- `iceberg_external_risk` (`500` rows): customer_id, external_bureau_score, iceberg_snapshot_id, catalog_engine (`Apache Iceberg v3 / Zero-Copy`), last_synced_at
- `snow_on_snow_hiring` (`360` rows): candidate_id, role_family (`Solution Engineer`, `Account Executive`, `Field CTO`, `CSM`), level, region, stage_reached, days_in_stage, ai_fluency_score, assessment_score, hired_flag, quarter

---

## 5. Security Verification Plan (Mandatory per `mandatory-secure-web-skills`)

1. **Network Binding:** Local server binds strictly to `127.0.0.1` (never `0.0.0.0`).
2. **SQL Injection & Sandbox Hardening:**
   - All parameterized backend queries use DuckDB bound parameters (`?`).
   - Interactive SQL Worksheet strictly enforces read-only execution: DuckDB connection disables external file/network access (`SET enable_external_access = false;`), validates single-statement `SELECT`/`WITH` allowlist, blocks DDL/DML/PRAGMA/COPY/ATTACH/EXPORT keywords, enforces row limit (`<= 250` rows) and query length limit (`<= 4,000` chars), and never leaks raw stack traces to clients.
3. **XSS & Safe DOM Rendering:**
   - Frontend uses ZERO `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, or `eval`.
   - All dynamic text uses `textContent`; all DOM nodes built via `document.createElement`; static Lucide SVG icons built via safe `DOMParser` (`image/svg+xml`) from static icon definitions only.
4. **Secret Hygiene & BFF Pattern:**
   - `GEMINI_API_KEY` is read strictly server-side from environment or local `.env` without ever returning, logging, or exposing the key to frontend code or HTTP responses.
   - Zero secrets stored in `localStorage` or `sessionStorage`.
5. **HTTP Security Headers & Rate Limiting:**
   - Every response includes `Content-Security-Policy` (no `unsafe-inline` scripts or `unsafe-eval`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cache-Control: no-store`.
   - In-memory sliding-window rate limiter on `/api/*` endpoints (`60 req/min` per client IP) and strict HTTP method allowlist (`GET`, `POST` only).
6. **PII Governance:** Synthetic dataset only (zero real individuals or real Google clients); Horizon `FINOPS_AUDITOR` role masks synthetic CPFs/emails/names server-side before returning JSON.
7. **TODO(security) Scope Note:** This demo server is intentionally scoped as a single-user local workstation / portfolio showcase (`127.0.0.1`). If ever deployed as a multi-tenant production web application, add OAuth2/OIDC authentication, `__Host-` `HttpOnly; Secure; SameSite=Strict` session cookies, synchronizer CSRF tokens, TLS termination, and per-tenant database credentials.
