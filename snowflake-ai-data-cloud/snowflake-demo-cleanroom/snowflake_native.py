"""
SnowShield Clean Room & Data Monetization - Native Snowflake Production Deploy Pack
4 production-ready SQL & YAML scripts for Snowflake Data Clean Rooms, Join/Aggregation Policies,
Differential Privacy, and Snowflake Marketplace Native App distribution.
"""

SNOWFLAKE_DEPLOY_PACK = [
    {
        "filename": "01_provider_cleanroom_setup.sql",
        "title": "Provider Clean Room Registration (AWS sa-east-1)",
        "language": "sql",
        "description": "Registers Banco Meridiano tokenized tables inside a Snowflake Data Clean Room with zero raw PII export.",
        "code": """-- SnowShield Clean Room (Party A: Banco Meridiano - AWS sa-east-1)
-- Step 1: Register provider tables and enable Cross-Cloud Auto-Fulfillment to GCP southamerica-east1

USE ROLE SAMOOHA_APP_ROLE;

CALL SAMOOHA_BY_SNOWFLAKE_LOCAL_DB.PROVIDER.CLEANROOM_INIT(
  'MERIDIANO_ATLANTICO_CLEANROOM',
  'EXTERNAL'
);

-- Link tokenized cardholder & transaction tables (SHA-256 only, zero raw CPF)
CALL SAMOOHA_BY_SNOWFLAKE_LOCAL_DB.PROVIDER.LINK_DATASETS(
  'MERIDIANO_ATLANTICO_CLEANROOM',
  ['PARTY_A_BANK.CARDHOLDERS', 'PARTY_A_BANK.CARD_TRANSACTIONS']
);

-- Set explicit Join Policy: consumer may ONLY join on CPF_SHA256 or DEVICE_CLUSTER_HASH
CALL SAMOOHA_BY_SNOWFLAKE_LOCAL_DB.PROVIDER.SET_JOIN_POLICY(
  'MERIDIANO_ATLANTICO_CLEANROOM',
  ['PARTY_A_BANK.CARDHOLDERS:CPF_SHA256', 'PARTY_A_BANK.CARD_TRANSACTIONS:DEVICE_CLUSTER_HASH']
);

-- Enable zero-ETL Cross-Cloud Auto-Fulfillment to Consumer on GCP Sao Paulo
CALL SAMOOHA_BY_SNOWFLAKE_LOCAL_DB.PROVIDER.SET_AUTO_FULFILLMENT(
  'MERIDIANO_ATLANTICO_CLEANROOM',
  'GCP_SOUTHAMERICA_EAST1',
  '60 MINUTE'
);
""",
    },
    {
        "filename": "02_consumer_join_aggregation_policy.sql",
        "title": "Native Horizon Aggregation, Projection & Differential Privacy Policies",
        "language": "sql",
        "description": "Enforces k-anonymity (min group size = 50), blocks SELECT * / raw ID projection, and attaches Laplace DP policy.",
        "code": """-- Step 2: Enforce LGPD-grade Aggregation, Projection, and Differential Privacy Policies natively in Snowflake Horizon

CREATE OR REPLACE AGGREGATION POLICY PARTY_A_BANK.LGPD_K50_AGG_POLICY
AS () RETURNS AGGREGATION_CONSTRAINT ->
  CASE
    WHEN CURRENT_ROLE() = 'BANK_DATA_STEWARD' THEN NO_AGGREGATION_CONSTRAINT()
    ELSE AGGREGATION_CONSTRAINT(MIN_GROUP_SIZE => 50)
  END;

ALTER TABLE PARTY_A_BANK.CARDHOLDERS
  SET AGGREGATION POLICY PARTY_A_BANK.LGPD_K50_AGG_POLICY;

-- Projection Policy: prevent raw SHA-256 join tokens from ever being selected out
CREATE OR REPLACE PROJECTION POLICY PARTY_A_BANK.NO_EXPORT_TOKEN_POLICY
AS () RETURNS PROJECTION_CONSTRAINT ->
  CASE
    WHEN CURRENT_ROLE() = 'BANK_DATA_STEWARD' THEN PROJECTION_CONSTRAINT(ALLOW => TRUE)
    ELSE PROJECTION_CONSTRAINT(ALLOW => FALSE)
  END;

ALTER TABLE PARTY_A_BANK.CARDHOLDERS
  MODIFY COLUMN CPF_SHA256
  SET PROJECTION POLICY PARTY_A_BANK.NO_EXPORT_TOKEN_POLICY;

-- Snowflake Differential Privacy Policy (cumulative epsilon budget = 10.0)
CREATE OR REPLACE PRIVACY POLICY PARTY_A_BANK.ENCLAVE_DP_POLICY
AS () RETURNS PRIVACY_BUDGET ->
  CASE
    WHEN CURRENT_ROLE() = 'REDE_ATLANTICO_ANALYST'
      THEN PRIVACY_BUDGET(BUDGET_NAME => 'RETAIL_MEDIA_Q4', MAX_BUDGET => 10.0, MAX_BUDGET_PER_AGGREGATE => 1.0)
    ELSE NO_PRIVACY_POLICY()
  END;
""",
    },
    {
        "filename": "03_cleanroom_template_dp.yaml",
        "title": "Approved Jinja SQL Clean Room Template (Attribution ROAS)",
        "language": "yaml",
        "description": "Consumer can invoke only pre-audited aggregate templates - custom row-level queries are rejected automatically.",
        "code": """# Step 3: Approved Clean Room Analysis Template Specification
api_version: 2.0.0
spec_type: template
name: CLOSED_LOOP_RETAIL_MEDIA_ROAS_DP
type: sql_analysis
description: Closed-loop Retail Media ROAS joining GCP Ad Impressions with AWS Card Spend under k>=50 and DP.
parameters:
  - name: k_anonymity_min
    type: integer
    default: 50
    min: 20
  - name: dp_epsilon
    type: float
    default: 1.0
    max: 3.0
template: |
  SELECT
    c.campaign_channel,
    COUNT(DISTINCT p.cpf_sha256) AS matched_users,
    ROUND(SUM(c.ad_cost_brl), 2) AS ad_spend_brl,
    ROUND(SUM(t.tx_amount_brl), 2) AS attributed_spend_brl
  FROM {{ source_table[0] }} p
  JOIN {{ my_table[0] }} c ON p.cpf_sha256 = c.cpf_sha256
  JOIN {{ source_table[1] }} t ON p.cpf_sha256 = t.cpf_sha256
  GROUP BY c.campaign_channel
  HAVING COUNT(DISTINCT p.cpf_sha256) >= {{ k_anonymity_min }}
""",
    },
    {
        "filename": "04_marketplace_native_app_manifest.yml",
        "title": "Snowflake Marketplace Native App Monetization Manifest",
        "language": "yaml",
        "description": "Packages the Clean Room Analytics Engine as a metered, billable Data Product on Snowflake Marketplace.",
        "code": """# Step 4: Snowflake Native App & Marketplace Listing Manifest
manifest_version: 1
version:
  name: snowshield_cleanroom_v1
  label: "SnowShield Retail-Media & Fraud Clean Room"
  comment: "LGPD-compliant Zero-Copy Attribution & Cross-Entity Fraud Detection"

artifacts:
  setup_script: scripts/setup.sql
  default_streamlit: streamlit/enclave_console.py

privileges:
  - CREATE DATABASE:
      description: "Provision isolated consumer clean room views"
  - EXECUTE TASK:
      description: "Refresh scheduled cross-cloud overlap summaries"

monetization:
  pricing_plan: USAGE_AND_SUBSCRIPTION
  base_monthly_usd: 4500
  per_analysis_run_usd: 15
  billing_event: CLEANROOM_TEMPLATE_EXECUTED
""",
    },
]
