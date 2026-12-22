# Step 3: Native Snowpark Python & Snowflake ML Forecast inside Snowflake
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
