# Step 4: Native Streamlit in Snowflake (SiS) Merchandising App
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
