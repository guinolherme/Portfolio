-- SnowFlow Retail & Margin Radar (Grupo Solis Varejo)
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
