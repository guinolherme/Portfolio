# SnowPulse Intelligence - Snowflake AI Data Cloud Executive Demo

**Built by:** Guilherme de Almeida Lira  
**Stack:** Python BFF (`127.0.0.1`) + Real DuckDB 1.5.2 Columnar OLAP Engine + Live HTTPS REST FX Ingestion (`api.frankfurter.app`) + Multi-Model Cortex Agent Orchestrator + Native Snowflake SQL / YAML / Streamlit-in-Snowflake Production Pack.

---

## Quick Start (Zero Dependencies Beyond DuckDB + HTTPX)

```bash
cd ./snowflake-ai-data-cloud/snowflake-demo
python3 server.py
# Open http://127.0.0.1:8795/
```

---

## 2-Minute Executive Demo Script ("Drop the Mic" Flow)

1. **CoWork Agent (Default FSI Pack - `ACCOUNTADMIN_CRO`):**
   - Run the flagship multi-intent prompt (*Nordeste Q3/2026 corporate default rate + BACEN Res. 4.966 provisioning policy*).
   - Point out the **4-Step Agent Execution Trace**: Cortex Analyst executes a **Verified SQL Query** (eliminating SQL hallucinations) while Cortex Search retrieves **BACEN Res. 4.966 Section 4.2** with inline citations and `0.98` groundedness.
   - Toggle **CFO Lens** vs **CTO Lens** and switch Foundation Models (**Claude 3.7 Sonnet / Gemini 2.5 Pro / OpenAI GPT-4o**) to highlight zero model lock-in.
2. **Snowflake Horizon Live Governance Proof (Top Rail):**
   - Switch Horizon Role from `ACCOUNTADMIN_CRO` -> **`REGIONAL_RISK_OFFICER_SP`**: Row-Access Policy (`RAP`) immediately filters every KPI, chart, SQL query, and Agent answer to **Sudeste - SP only** (`0` Nordeste rows visible!).
   - Switch to **`FINOPS_AUDITOR`**: Dynamic Data Masking (`DDM`) redacts client names (`REDACTED_ENTITY_XXXX`), CPFs (`***.***.***/****-XX`), and emails server-side before reaching the UI or LLM.
3. **Snowsight Live SQL Lab & 24h Result Cache:**
   - Run any CTE / Window Function (`RANK`, `LAG`) preset twice: Run 1 executes compute (`MISS`), Run 2 hits the **24h Result Cache (`0.0000 credits`)**!
4. **Openflow Live REST API & Apache Iceberg:**
   - Click **Ingest Live USD/BRL FX Now**: fetches live ECB/Frankfurter FX via HTTPS, lands raw JSON into `openflow_events` (`VARIANT`), automatically invalidates the Result Cache, and recalculates USD exposure live.
5. **Context Pack Swap -> `Snow on Snow (GTM Hiring)`:**
   - Switch Context Pack in the top rail to demonstrate multi-vertical reuse on an internal **"Snow on Snow" Recruiting & SE Funnel Velocity** analytics showcase.
6. **Deploy to Snowflake Tab:**
   - Show all 4 native Snowsight files (`01_warehouse_horizon_governance.sql`, `02_semantic_model_cortex_analyst.yaml`, `03_cortex_search_and_agent.sql`, `04_streamlit_in_snowflake.py`) ready to run inside any Snowflake Free Trial or Enterprise account.
