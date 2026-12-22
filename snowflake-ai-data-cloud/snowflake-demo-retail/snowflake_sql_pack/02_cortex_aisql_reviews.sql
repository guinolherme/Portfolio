-- Step 2: Enrich raw Portuguese & English reviews directly inside Snowflake SQL via Cortex AISQL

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
