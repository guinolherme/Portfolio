-- =====================================================================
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
