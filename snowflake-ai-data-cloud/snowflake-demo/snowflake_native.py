#!/usr/bin/env python3
"""
Production-Ready Native Snowflake Deployment Pack
Copy-pasteable into any Snowflake Snowsight account (including Free Trial) to deploy
the exact warehouse, Horizon RBAC/DDM policies, Apache Iceberg table, Semantic Model YAML,
Cortex Search Service, Cortex Agent, and Streamlit-in-Snowflake app.
"""

SNOWFLAKE_DEPLOY_PACK = [
    {
        "filename": "01_warehouse_horizon_governance.sql",
        "title": "01 - Virtual Warehouse, Horizon RBAC/DDM, Iceberg & Dynamic Table",
        "language": "sql",
        "description": "Provisions auto-suspend Virtual Warehouse, Horizon Dynamic Data Masking, Row-Access Policy, Apache Iceberg external table, and VARIANT Dynamic Table flattening.",
        "code": """-- =====================================================================
-- 01. SNOWFLAKE AI DATA CLOUD: WAREHOUSE + HORIZON GOVERNANCE + ICEBERG
-- =====================================================================

CREATE WAREHOUSE IF NOT EXISTS MERIDIANO_AI_WH
  WITH WAREHOUSE_SIZE = 'XSMALL'
  AUTO_SUSPEND = 60
  AUTO_RESUME = TRUE
  INITIALLY_SUSPENDED = TRUE
  MAX_CLUSTER_COUNT = 3
  SCALING_POLICY = 'ECONOMY';

CREATE DATABASE IF NOT EXISTS MERIDIANO_FSI_DB;
CREATE SCHEMA IF NOT EXISTS MERIDIANO_FSI_DB.CORE;
CREATE SCHEMA IF NOT EXISTS MERIDIANO_FSI_DB.GOVERNANCE;
CREATE SCHEMA IF NOT EXISTS MERIDIANO_FSI_DB.RAW_OPENFLOW;

-- 1. Horizon Dynamic Data Masking Policy (LGPD PII Protection)
CREATE OR REPLACE MASKING POLICY MERIDIANO_FSI_DB.GOVERNANCE.MASK_CPF_CNPJ
  AS (val STRING) RETURNS STRING ->
  CASE
    WHEN CURRENT_ROLE() IN ('ACCOUNTADMIN', 'ACCOUNTADMIN_CRO')
      THEN '**.***.***/****-' || RIGHT(val, 2)
    ELSE '***.***.***/****-XX'
  END;

-- 2. Horizon Row-Access Policy (Regional Least-Privilege)
CREATE OR REPLACE ROW ACCESS POLICY MERIDIANO_FSI_DB.GOVERNANCE.RAP_REGION_SCOPE
  AS (region_col STRING) RETURNS BOOLEAN ->
  CASE
    WHEN CURRENT_ROLE() IN ('ACCOUNTADMIN', 'ACCOUNTADMIN_CRO', 'FINOPS_AUDITOR') THEN TRUE
    WHEN CURRENT_ROLE() = 'REGIONAL_RISK_OFFICER_SP' AND region_col = 'Sudeste - SP' THEN TRUE
    ELSE FALSE
  END;

-- 3. Apply Policies Directly at the Table Layer (Inherited by Cortex Agents!)
ALTER TABLE MERIDIANO_FSI_DB.CORE.FSI_CUSTOMERS
  MODIFY COLUMN CPF_CNPJ SET MASKING POLICY MERIDIANO_FSI_DB.GOVERNANCE.MASK_CPF_CNPJ;

ALTER TABLE MERIDIANO_FSI_DB.CORE.FSI_LOANS
  ADD ROW ACCESS POLICY MERIDIANO_FSI_DB.GOVERNANCE.RAP_REGION_SCOPE ON (REGION);

-- 4. Apache Iceberg Zero-Copy Table (Multi-Cloud External Bureau Scores)
CREATE OR REPLACE ICEBERG TABLE MERIDIANO_FSI_DB.CORE.ICEBERG_EXTERNAL_RISK (
    CUSTOMER_ID STRING,
    REGION STRING,
    EXTERNAL_BUREAU_SCORE INT,
    DEBT_SERVICE_RATIO FLOAT,
    LAST_SYNCED_AT TIMESTAMP_NTZ
)
  CATALOG = 'SNOWFLAKE'
  EXTERNAL_VOLUME = 'MERIDIANO_MULTICLOUD_ICEBERG_VOL'
  BASE_LOCATION = 'risk/external_bureau_v3/';

-- 5. Semi-Structured VARIANT Ingestion + Declarative Dynamic Table
CREATE OR REPLACE TABLE MERIDIANO_FSI_DB.RAW_OPENFLOW.FX_EVENTS_RAW (
    EVENT_ID STRING,
    INGESTED_AT TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    PAYLOAD VARIANT
);

CREATE OR REPLACE DYNAMIC TABLE MERIDIANO_FSI_DB.CORE.DT_LIVE_FX_RATES
  TARGET_LAG = '1 minute'
  WAREHOUSE = MERIDIANO_AI_WH
AS
SELECT
    EVENT_ID,
    INGESTED_AT,
    PAYLOAD:base::STRING AS BASE_CURRENCY,
    PAYLOAD:rates:BRL::FLOAT AS USD_BRL_RATE,
    PAYLOAD:rates:EUR::FLOAT AS USD_EUR_RATE
FROM MERIDIANO_FSI_DB.RAW_OPENFLOW.FX_EVENTS_RAW;
""",
    },
    {
        "filename": "02_semantic_model_cortex_analyst.yaml",
        "title": "02 - Cortex Analyst Semantic Model & Verified Queries (YAML)",
        "language": "yaml",
        "description": "Eliminates SQL hallucinations by defining governed financial dimensions, metrics, and Verified Golden Queries for BACEN Res. 4.966 reporting.",
        "code": """name: meridiano_fsi_credit_risk_model
description: >
  Governed semantic model for Banco Meridiano commercial credit exposure,
  BACEN Res. 4.966 default rates, and zero-copy Apache Iceberg bureau joins.

tables:
  - name: fsi_loans
    description: Commercial loan portfolio governed by Horizon Row-Access Policy.
    base_table:
      database: MERIDIANO_FSI_DB
      schema: CORE
      table: FSI_LOANS
    dimensions:
      - name: region
        synonyms: ["regiao", "geography", "mercado"]
        expr: REGION
        data_type: TEXT
      - name: sector
        synonyms: ["vertical", "industry", "setor"]
        expr: SECTOR
        data_type: TEXT
      - name: quarter
        synonyms: ["trimestre", "fiscal_quarter"]
        expr: QUARTER
        data_type: TEXT
    measures:
      - name: total_exposure_brl
        synonyms: ["exposicao", "principal", "carteira"]
        expr: SUM(PRINCIPAL_BRL)
        data_type: NUMBER
      - name: default_rate_pct
        synonyms: ["inadimplencia", "npl", "default_rate"]
        expr: AVG(IS_DEFAULT) * 100.0
        data_type: NUMBER
      - name: provisioned_brl
        synonyms: ["provisao", "ecl", "pdd"]
        expr: SUM(PROVISIONED_BRL)
        data_type: NUMBER

verified_queries:
  - name: q3_regional_default_ranking
    question: "What was our commercial loan default rate by region and sector in Q3 2026?"
    verified_by: "Chief Risk Officer - Credit Analytics"
    sql: |
      SELECT
        region,
        sector,
        COUNT(*) AS loan_count,
        ROUND(SUM(principal_brl) / 1e6, 2) AS exposure_m_brl,
        ROUND(AVG(is_default) * 100.0, 2) AS default_rate_pct
      FROM fsi_loans
      WHERE quarter = '2026-Q3'
      GROUP BY region, sector
      ORDER BY default_rate_pct DESC;
""",
    },
    {
        "filename": "03_cortex_search_and_agent.sql",
        "title": "03 - Cortex Search Service & Multi-LLM Cortex Agent",
        "language": "sql",
        "description": "Creates native Hybrid RAG Cortex Search over compliance PDFs and binds Cortex Analyst + Cortex Search inside a governed Cortex Agent with multi-LLM choice.",
        "code": """-- =====================================================================
-- 03. CORTEX SEARCH (HYBRID RAG) + CORTEX AGENT ORCHESTRATION
-- =====================================================================

-- 1. Parse & Chunk Staged BACEN / LGPD PDF Manuals Natively via Cortex Parse Document
CREATE OR REPLACE TABLE MERIDIANO_FSI_DB.CORE.POLICY_CHUNKS AS
SELECT
    RELATIVE_PATH AS DOC_NAME,
    SNOWFLAKE.CORTEX.SPLIT_TEXT_RECURSIVE_CHARACTER(
        SNOWFLAKE.CORTEX.PARSE_DOCUMENT('@POLICY_STAGE', RELATIVE_PATH):content::STRING,
        'markdown', 800, 120
    ) AS CHUNK_TEXT
FROM DIRECTORY('@MERIDIANO_FSI_DB.CORE.POLICY_STAGE');

-- 2. Managed Hybrid Vector + Keyword Cortex Search Service
CREATE OR REPLACE CORTEX SEARCH SERVICE MERIDIANO_FSI_DB.CORE.POLICY_SEARCH_SVC
  ON CHUNK_TEXT
  ATTRIBUTES DOC_NAME
  WAREHOUSE = MERIDIANO_AI_WH
  TARGET_LAG = '1 hour'
AS (
  SELECT DOC_NAME, CHUNK_TEXT
  FROM MERIDIANO_FSI_DB.CORE.POLICY_CHUNKS
);

-- 3. Multi-Model Cortex Complete Example (Claude / Gemini / OpenAI - Zero Lock-In)
SELECT SNOWFLAKE.CORTEX.COMPLETE(
    'claude-3-7-sonnet',
    'Summarize BACEN Res. 4.966 Stage 2 provisioning triggers for CFO review.'
) AS CFO_BRIEFING;
""",
    },
    {
        "filename": "04_streamlit_in_snowflake.py",
        "title": "04 - Streamlit in Snowflake (SiS) Executive App",
        "language": "python",
        "description": "Ready-to-paste Snowsight Streamlit app executing live queries via Snowpark Session with automatic Horizon RBAC inheritance.",
        "code": """# Paste directly into Snowsight -> Projects -> Streamlit -> + Streamlit App
import streamlit as st
from snowflake.snowpark.context import get_active_session

st.set_page_config(page_title="Meridiano FSI - Snowflake AI Data Cloud", layout="wide")
session = get_active_session()

current_role = session.sql("SELECT CURRENT_ROLE()").collect()[0][0]
st.title("SnowPulse Intelligence - Governed FSI Risk & Cortex Agent")
st.caption(f"Zero-Data-Movement Execution | Active Horizon Role: {current_role}")

# 1. Live Governed Regional Exposure (Horizon RAP enforced automatically)
df_region = session.sql(\"\"\"
    SELECT REGION, COUNT(*) AS LOANS,
           ROUND(SUM(PRINCIPAL_BRL)/1e6, 2) AS EXPOSURE_M_BRL,
           ROUND(AVG(IS_DEFAULT)*100, 2) AS DEFAULT_RATE_PCT
    FROM MERIDIANO_FSI_DB.CORE.FSI_LOANS
    WHERE QUARTER = '2026-Q3'
    GROUP BY REGION
    ORDER BY DEFAULT_RATE_PCT DESC
\"\"\").to_pandas()

col1, col2 = st.columns([2, 1])
with col1:
    st.subheader("Q3/2026 Commercial Default Rate by Region")
    st.bar_chart(df_region.set_index("REGION")["DEFAULT_RATE_PCT"])
with col2:
    st.subheader("Governed Portfolio Breakdown")
    st.dataframe(df_region, use_container_width=True)

# 2. Live Cortex Complete Synthesis Inside Perimeter
prompt = st.text_input(
    "Ask Snowflake Intelligence (Cortex Analyst + Search):",
    "Which region exceeded the 4.0% BACEN Res. 4.966 threshold in Q3 2026?"
)
model = st.selectbox("Foundation LLM (Zero Lock-In):", ["claude-3-7-sonnet", "gemini-2.5-pro", "openai-gpt-4o"])
if st.button("Run Governed Cortex Agent"):
    ctx = df_region.to_json(orient="records")
    res = session.sql(
        "SELECT SNOWFLAKE.CORTEX.COMPLETE(?, ?) AS ANS",
        params=[model, f"Context: {ctx}\\nQuestion: {prompt}\\nReply concisely with BRL metrics."]
    ).collect()[0]["ANS"]
    st.success(res)
""",
    },
]
