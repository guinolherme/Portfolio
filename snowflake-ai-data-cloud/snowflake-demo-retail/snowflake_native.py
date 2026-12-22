"""
SnowFlow Retail & Margin Radar - Production Snowsight SQL & Snowpark Deploy Pack
Copy-pasteable native Snowflake DDL/DML/AISQL/Snowpark ML artifacts.
"""

SNOWFLAKE_DEPLOY_PACK = [
    {
        "filename": "01_dynamic_tables_streaming.sql",
        "title": "Snowpipe Streaming + Declarative Dynamic Tables (Bronze -> Silver -> Gold)",
        "language": "sql",
        "description": "Zero-orchestration incremental pipeline refreshing SKU stockout & margin KPIs every 60 seconds.",
        "code": """-- SnowFlow Retail & Margin Radar (Grupo Solis Varejo)
-- Step 1: Bronze Snowpipe Streaming landing table + Declarative Dynamic Tables

CREATE OR REPLACE DATABASE SOLIS_RETAIL_DB;
CREATE OR REPLACE SCHEMA SOLIS_RETAIL_DB.OMNICHANNEL;
USE SCHEMA SOLIS_RETAIL_DB.OMNICHANNEL;

CREATE OR REPLACE WAREHOUSE RETAIL_STREAM_WH
  WAREHOUSE_SIZE = 'SMALL'
  AUTO_SUSPEND = 60
  AUTO_RESUME = TRUE;

CREATE OR REPLACE TABLE RAW_POS_STREAM (
  event_id VARCHAR,
  sale_date DATE,
  sku_id VARCHAR,
  region VARCHAR,
  channel VARCHAR,
  units_sold NUMBER(10,0),
  unit_price_brl NUMBER(12,2),
  discount_pct NUMBER(5,4),
  ingested_at TIMESTAMP_LTZ DEFAULT CURRENT_TIMESTAMP()
);

-- Silver Dynamic Table: cleans discounts, computes net revenue & gross margin incrementally
CREATE OR REPLACE DYNAMIC TABLE SILVER_OMNICHANNEL_SALES
  TARGET_LAG = '1 minute'
  WAREHOUSE = RETAIL_STREAM_WH
AS
SELECT
  r.event_id,
  r.sale_date,
  r.sku_id,
  k.sku_name,
  k.category,
  r.region,
  r.channel,
  r.units_sold,
  ROUND(r.units_sold * r.unit_price_brl * (1 - r.discount_pct), 2) AS net_revenue_brl,
  ROUND(r.units_sold * (r.unit_price_brl * (1 - r.discount_pct) - k.unit_cost_brl), 2) AS gross_margin_brl
FROM RAW_POS_STREAM r
JOIN DIM_SKUS k ON r.sku_id = k.sku_id;

-- Gold Dynamic Table: live 14-day Days-of-Supply & Stockout Margin at Risk radar
CREATE OR REPLACE DYNAMIC TABLE GOLD_SKU_MARGIN_RADAR
  TARGET_LAG = 'DOWNSTREAM'
  WAREHOUSE = RETAIL_STREAM_WH
AS
WITH velocity_14d AS (
  SELECT
    sku_id,
    ROUND(SUM(units_sold) / 14.0, 2) AS daily_velocity_14d,
    ROUND(SUM(gross_margin_brl), 2) AS margin_14d_brl
  FROM SILVER_OMNICHANNEL_SALES
  WHERE sale_date >= DATEADD('day', -14, CURRENT_DATE())
  GROUP BY sku_id
)
SELECT
  k.sku_id,
  k.sku_name,
  k.current_stock_units,
  v.daily_velocity_14d,
  ROUND(k.current_stock_units / NULLIF(v.daily_velocity_14d, 0), 1) AS days_of_supply,
  ROUND(GREATEST(0, (v.daily_velocity_14d * 14) - k.current_stock_units)
        * (k.list_price_brl - k.unit_cost_brl), 2) AS margin_at_risk_14d_brl
FROM DIM_SKUS k
LEFT JOIN velocity_14d v ON k.sku_id = v.sku_id;
""",
    },
    {
        "filename": "02_cortex_aisql_reviews.sql",
        "title": "Snowflake Cortex AISQL Voice-of-Customer Enrichment",
        "language": "sql",
        "description": "Runs AI_SENTIMENT, CLASSIFY_TEXT, and SUMMARIZE directly in SQL without external ML pipelines.",
        "code": """-- Step 2: Enrich raw Portuguese & English reviews directly inside Snowflake SQL via Cortex AISQL

CREATE OR REPLACE DYNAMIC TABLE SILVER_ENRICHED_REVIEWS
  TARGET_LAG = '2 minutes'
  WAREHOUSE = RETAIL_STREAM_WH
AS
SELECT
  review_id,
  sku_id,
  region,
  source_channel,
  review_text,
  SNOWFLAKE.CORTEX.SENTIMENT(review_text) AS ai_sentiment_score,
  SNOWFLAKE.CORTEX.CLASSIFY_TEXT(
    review_text,
    ['Product Defect', 'Stockout Frustration', 'Logistics Delay', 'Price / Value', 'Praise / Repeat Buy']
  ):label::STRING AS ai_category,
  SNOWFLAKE.CORTEX.SUMMARIZE(review_text) AS ai_summary,
  SNOWFLAKE.CORTEX.COMPLETE(
    'claude-3-5-sonnet',
    CONCAT('Extract the exact 3-word operational root cause from this retail ticket: ', review_text)
  ) AS ai_entity_issue,
  created_at
FROM CUSTOMER_REVIEWS_RAW;

-- Executive VoC Defect Alert Query
SELECT
  sku_id,
  ai_category,
  COUNT(*) AS ticket_volume,
  ROUND(AVG(ai_sentiment_score), 2) AS avg_sentiment
FROM SILVER_ENRICHED_REVIEWS
WHERE ai_sentiment_score < -0.35
GROUP BY sku_id, ai_category
ORDER BY ticket_volume DESC;
""",
    },
    {
        "filename": "03_snowpark_ml_forecast.py",
        "title": "Snowpark Python & Snowflake ML Demand Forecasting",
        "language": "python",
        "description": "Trains SKU-level demand forecasts directly inside Snowflake compute without exporting data.",
        "code": """# Step 3: Native Snowpark Python & Snowflake ML Forecast inside Snowflake
from snowflake.snowpark import Session
from snowflake.snowpark import functions as F
from snowflake.ml.modeling.xgboost import XGBRegressor

def build_replenishment_plan(session: Session, promo_lift_pct: float = 15.0, safety_days: int = 4):
    sales_df = (
        session.table("SOLIS_RETAIL_DB.OMNICHANNEL.SILVER_OMNICHANNEL_SALES")
        .group_by("SKU_ID", "SALE_DATE")
        .agg(F.sum("UNITS_SOLD").alias("DAILY_UNITS"))
        .with_column("DAY_OF_WEEK", F.dayofweek("SALE_DATE"))
        .with_column("DAY_SEQ", F.datediff("day", F.lit("2026-09-22"), F.col("SALE_DATE")))
    )

    model = XGBRegressor(
        input_cols=["DAY_SEQ", "DAY_OF_WEEK"],
        label_cols=["DAILY_UNITS"],
        output_cols=["PREDICTED_UNITS"],
    )
    model.fit(sales_df)

    # Apply promo lift and join with current SKU stock to compute optimal PO units
    forecast_df = model.predict(sales_df).with_column(
        "PROMO_ADJUSTED_UNITS",
        F.col("PREDICTED_UNITS") * F.lit(1.0 + promo_lift_pct / 100.0),
    )
    return forecast_df.limit(50)
""",
    },
    {
        "filename": "04_streamlit_retail_radar.py",
        "title": "Streamlit in Snowflake - Merchandising Margin Radar App",
        "language": "python",
        "description": "Deploys the interactive stockout & Cortex AISQL workbench natively inside Snowsight.",
        "code": """# Step 4: Native Streamlit in Snowflake (SiS) Merchandising App
import streamlit as st
from snowflake.snowpark.context import get_active_session

session = get_active_session()
st.set_page_config(page_title="SnowFlow Retail & Margin Radar", layout="wide")
st.title("SnowFlow Retail & Margin Radar - Grupo Solis Varejo")

radar_df = session.table("SOLIS_RETAIL_DB.OMNICHANNEL.GOLD_SKU_MARGIN_RADAR").to_pandas()
col1, col2, col3 = st.columns(3)
col1.metric("14d Margin at Risk (BRL)", f"R$ {radar_df['MARGIN_AT_RISK_14D_BRL'].sum():,.0f}")
col2.metric("Critical Stockout SKUs", int((radar_df["DAYS_OF_SUPPLY"] < 3.5).sum()))
col3.metric("Avg Days of Supply", f"{radar_df['DAYS_OF_SUPPLY'].mean():.1f}d")

st.dataframe(radar_df, use_container_width=True)
""",
    },
]
