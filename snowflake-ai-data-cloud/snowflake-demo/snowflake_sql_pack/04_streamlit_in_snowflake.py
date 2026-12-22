# Paste directly into Snowsight -> Projects -> Streamlit -> + Streamlit App
import streamlit as st
from snowflake.snowpark.context import get_active_session

st.set_page_config(page_title="Meridiano FSI - Snowflake AI Data Cloud", layout="wide")
session = get_active_session()

current_role = session.sql("SELECT CURRENT_ROLE()").collect()[0][0]
st.title("SnowPulse Intelligence - Governed FSI Risk & Cortex Agent")
st.caption(f"Zero-Data-Movement Execution | Active Horizon Role: {current_role}")

# 1. Live Governed Regional Exposure (Horizon RAP enforced automatically)
df_region = session.sql("""
    SELECT REGION, COUNT(*) AS LOANS,
           ROUND(SUM(PRINCIPAL_BRL)/1e6, 2) AS EXPOSURE_M_BRL,
           ROUND(AVG(IS_DEFAULT)*100, 2) AS DEFAULT_RATE_PCT
    FROM MERIDIANO_FSI_DB.CORE.FSI_LOANS
    WHERE QUARTER = '2026-Q3'
    GROUP BY REGION
    ORDER BY DEFAULT_RATE_PCT DESC
""").to_pandas()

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
        params=[model, f"Context: {ctx}\nQuestion: {prompt}\nReply concisely with BRL metrics."]
    ).collect()[0]["ANS"]
    st.success(res)
