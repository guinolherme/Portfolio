# ARCHITECTURE_BLUEPRINT.md - SnowFlow Retail & Margin Radar (Demo #2)

## 1. Executive Business Problem & Snowflake Fit

**Fictional Customer:** **Grupo Solis Varejo S.A.** (100% synthetic Brazilian omnichannel retailer - 18 regional stores across SP, RJ, MG, Sul, and Nordeste + Digital App/Web commerce, 12 flagship SKUs across Electronics, Home & Kitchen, Fitness, and Beauty).
**Real Customer Pain:**
1. **Silent Margin Bleed from Stockouts:** Legacy overnight ERP batch jobs lag 18-24 hours behind POS and App surges. High-margin hero SKUs hit zero stock in top stores before replenishment orders fire, costing 4.2% of monthly GMV.
2. **Dark Unstructured Voice-of-Customer (VoC) Data:** Thousands of Portuguese/English app reviews and SAC delivery tickets sit unread in object storage, hiding supplier defects (e.g., defective charger batch, damaged packaging on Sul carrier route) until return rates spike.

**Snowflake Senior SE JD Pillars Demonstrated (Zero Overlap with Demo #1):**
- **Snowpipe Streaming + Declarative Dynamic Tables (`Bronze -> Silver -> Gold`):** Real-time POS event ingestion with `TARGET_LAG = '1 minute'`, automated incremental refresh, and live lineage lag observability.
- **Snowflake Cortex AISQL (`AI_SENTIMENT`, `AI_CLASSIFY`, `AI_SUMMARIZE`, `AI_EXTRACT_ENTITY`):** Batch SQL-native LLM enrichment over unstructured omnichannel reviews AND live non-scripted custom free-text analysis powered by Gemini 2.5 Flash/Pro BFF (with deterministic Portuguese/English NLP failsafe).
- **Snowpark Python ML Forecasting & Elasticity Margin Simulator:** Pure Python statistical forecasting (`OLS trend + weekday seasonality + promo lift + lead-time safety stock`) running live on real DuckDB 90-day daily SKU demand curves to quantify recovered `R$` gross margin.
- **Live Generative Text-to-SQL Retail Analyst + SQL Worksheet + 24h Result Cache:** Read-only DuckDB 1.5.2 columnar SQL sandbox with Gemini Text-to-SQL + Self-Healing repair loop + `0 credits` cache-hit telemetry.
- **Production Snowsight Deploy Pack:** 4 copy-pasteable native Snowflake SQL/Python artifacts (`01_dynamic_tables_streaming.sql`, `02_cortex_aisql_reviews.sql`, `03_snowpark_ml_forecast.py`, `04_streamlit_retail_radar.py`).

---

## 2. System Architecture

```
Browser (1440x900 Daylight Snowsight UI - Pure DOM, Zero innerHTML)
   |  GET/POST 127.0.0.1:8796 (Strict CSP, Rate Limit, No-Store)
   v
server.py (ThreadingHTTPServer BFF - 127.0.0.1 only)
   |-- db_engine.py        -> DuckDB 1.5.2 OLAP (5,400+ rows: stores, skus, 90d pos_sales_stream,
   |                          customer_reviews_raw, dynamic_table_runs, 24h result cache, read-only SQL sandbox)
   |-- cortex_aisql.py     -> Live Gemini 2.5 Flash/Pro BFF (GEMINI_API_KEY server-side from .env) +
   |                          deterministic PT/EN failsafe for AISQL (Sentiment/Classify/Summarize) & Text-to-SQL
   |-- ml_forecast.py      -> Real Python Snowpark-equivalent OLS + Seasonality Demand Forecast & Margin Simulator
   |-- snowflake_native.py -> 4 native Snowflake SQL / Snowpark Python / Streamlit production scripts
```

## 3. REST API Contract

- `GET  /api/overview?region=...&warehouse=...` -> Executive KPIs, SKU stockout radar, 14-day sales & margin trend, Dynamic Tables Bronze->Silver->Gold lineage metrics, Cortex AISQL batch summary.
- `POST /api/aisql/analyze` -> Live non-scripted Cortex AISQL execution (`AI_SENTIMENT`, `AI_CLASSIFY`, `AI_SUMMARIZE`, `AI_EXTRACT_ENTITY`) on any custom review/ticket text + inserts into `customer_reviews_raw` if requested, returning native Snowflake AISQL query & structured JSON.
- `POST /api/stream/ingest` -> Live Snowpipe Streaming POS burst / stockout spike injector; inserts real rows into `raw_pos_stream` (Bronze), executes incremental Dynamic Table refresh (`silver_omnichannel_sales` -> `gold_sku_margin_radar`), invalidates result cache, and returns delta latency & refreshed stockout state.
- `POST /api/ml/forecast` -> Live Snowpark Python demand forecast (next 14 days) + replenishment elasticity simulator (`sku_id`, `promo_lift_pct`, `safety_days`, `lead_time_days`) computed directly over DuckDB 90-day SKU history.
- `POST /api/analyst/ask` -> Live Generative Text-to-SQL + Self-Healing retail analyst (Gemini BFF + DuckDB sandbox).
- `POST /api/sql/execute` -> Direct read-only DuckDB SQL worksheet with 24h result cache & query profile.
- `GET  /api/deploy-pack` -> Returns the 4 native Snowflake Snowsight files.
- `POST /api/session/reset` -> Clean kiosk reset (restores deterministic seeded state and clears injected stream/reviews).

---

## 4. Verification Plan

### Automated Security Check
- **Security Scanner**: Run a static & dynamic security audit across all newly created Python, HTML, CSS, and JS files (`server.py`, `db_engine.py`, `cortex_aisql.py`, `ml_forecast.py`, `snowflake_native.py`, `static/*`) checking for XSS sinks (`innerHTML`/`outerHTML`/`insertAdjacentHTML`/`eval`), SQL injection (`DROP`/`DELETE`/`COPY`/`PRAGMA`/`READ_CSV`/multi-statement `;`), path traversal, exposed API secrets, non-loopback bind, and missing security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control`). If any finding is detected, apply the fix immediately and re-scan.
- **Security Audit**: Perform a full design-level security review (input validation, secret loading solely from server-side `.env`, strict HTTP method allowlist `GET`/`POST`, sliding-window rate limiter, DuckDB `enable_external_access = false`, and zero real corporate data) and document findings and remediations in the security audit walkthrough artifact.
