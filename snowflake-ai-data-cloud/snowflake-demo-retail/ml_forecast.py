"""
SnowFlow Retail & Margin Radar v2 - Snowpark Python Adaptive ML Forecast & Elasticity Simulator
Uses Multiplicative Seasonal Holt-Winters / EWMA Level-Trend Adaptation with strict 1-step-ahead
walk-forward backtesting (eliminating v1's stale global OLS regime bias) and outputs both
No-Action Stockout Cliff and Express Replenishment Protected Trajectory.
"""

from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Any

from db_engine import RetailWarehouseEngine


def run_snowpark_demand_forecast(
    engine: RetailWarehouseEngine,
    sku_id: str,
    promo_lift_pct: float = 15.0,
    safety_days: float = 4.0,
    lead_time_override: int | None = None,
) -> dict[str, Any]:
    """Run live adaptive Holt-Winters seasonal demand forecast + replenishment margin solver."""
    data = engine.get_sku_history_for_ml(sku_id)
    meta = data["meta"]
    history = data["history"]
    if len(history) < 21:
        raise ValueError("Insufficient historical observations for forecasting.")

    promo_lift_pct = max(-20.0, min(float(promo_lift_pct), 80.0))
    safety_days = max(1.0, min(float(safety_days), 14.0))
    lead_time_days = int(lead_time_override) if lead_time_override is not None else int(meta["lead_time_days"])
    lead_time_days = max(1, min(lead_time_days, 14))

    n = len(history)

    # 1. Estimate multiplicative ISO day-of-week seasonal indices from first 60 baseline days
    base_slice = history[: max(28, n - 14)]
    mean_base = sum(h["units"] for h in base_slice) / len(base_slice)
    dow_buckets: dict[int, list[float]] = {d: [] for d in range(1, 8)}
    for h in base_slice:
        dow_buckets[h["isodow"]].append(h["units"] / max(mean_base, 1.0))

    dow_index: dict[int, float] = {}
    for d in range(1, 8):
        vals = dow_buckets[d]
        dow_index[d] = (sum(vals) / len(vals)) if vals else 1.0
    norm = sum(dow_index.values()) / 7.0
    for d in range(1, 8):
        dow_index[d] /= norm

    # 2. Adaptive Holt-Winters EWMA Level + Trend with walk-forward 1-step-ahead validation
    alpha = 0.34  # Rapid adaptation to viral demand regime shifts
    beta = 0.08
    deseasonalized = [h["units"] / dow_index[h["isodow"]] for h in history]
    level = sum(deseasonalized[:7]) / 7.0
    trend = (sum(deseasonalized[7:14]) - sum(deseasonalized[:7])) / 49.0

    wf_errors = []
    wf_abs_pct = []
    for i in range(n):
        pred_1step = max(1.0, (level + trend) * dow_index[history[i]["isodow"]])
        actual = float(history[i]["units"])
        if i >= n - 21:
            err = actual - pred_1step
            wf_errors.append(err)
            wf_abs_pct.append(abs(err) / max(actual, 1.0))
        prev_level = level
        level = alpha * deseasonalized[i] + (1.0 - alpha) * (level + trend)
        trend = beta * (level - prev_level) + (1.0 - beta) * trend
        # Dampen extreme trend spikes for stable 14-day extrapolation
        trend = max(-1.5, min(trend, 1.5))

    mape_pct = round((sum(wf_abs_pct) / max(len(wf_abs_pct), 1)) * 100.0, 2)
    sigma = math.sqrt(sum(e ** 2 for e in wf_errors) / max(len(wf_errors), 1))
    regime_mult = round(level / max(mean_base, 1.0), 2)

    # 3. Project 14-day forward demand & simulate both No-Action vs Express Inter-DC Transfer
    last_date = date.fromisoformat(history[-1]["sale_day"])
    unit_margin = max(1.0, float(meta["list_price_brl"]) - float(meta["unit_cost_brl"]))
    starting_stock = int(meta["current_stock_units"])
    express_days = max(2, lead_time_days // 2)

    # First pass to get 14-day forecast demand totals
    raw_fc = []
    for step in range(1, 15):
        f_date = last_date + timedelta(days=step)
        f_dow = f_date.isoweekday()
        damp_trend = trend * (0.88 ** step)
        base_pred = max(1.0, (level + damp_trend * step) * dow_index[f_dow])
        sim_pred = round(base_pred * (1.0 + promo_lift_pct / 100.0), 1)
        band_half = 1.645 * sigma * math.sqrt(1.0 + step * 0.05)
        raw_fc.append(
            {
                "day_index": step,
                "date": f_date.isoformat(),
                "weekday": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][f_dow - 1],
                "baseline_units": round(base_pred, 1),
                "forecast_units": sim_pred,
                "lower_90": round(max(1.0, sim_pred - band_half), 1),
                "upper_90": round(sim_pred + band_half, 1),
            }
        )

    total_forecast_units = sum(int(round(d["forecast_units"])) for d in raw_fc)
    avg_sim_daily = total_forecast_units / 14.0
    target_inventory = int(math.ceil(avg_sim_daily * (14.0 + safety_days)))
    recommended_po_units = max(0, target_inventory - starting_stock)

    rem_no_action = float(starting_stock)
    rem_with_transfer = float(starting_stock)
    stockout_day_index: int | None = None
    lost_units_no_action = 0
    lost_units_with_transfer = 0
    forecast_days = []

    for d in raw_fc:
        step = d["day_index"]
        dem = int(round(d["forecast_units"]))

        # Express transfer arrives morning of express_days
        if step == express_days and recommended_po_units > 0:
            rem_with_transfer += recommended_po_units

        # No-action burn
        if rem_no_action >= dem:
            rem_no_action -= dem
            unmet_no = 0
        else:
            unmet_no = int(round(dem - max(0.0, rem_no_action)))
            rem_no_action = 0.0
            if stockout_day_index is None:
                stockout_day_index = step
        lost_units_no_action += unmet_no

        # With-transfer burn
        if rem_with_transfer >= dem:
            rem_with_transfer -= dem
            unmet_tx = 0
        else:
            unmet_tx = int(round(dem - max(0.0, rem_with_transfer)))
            rem_with_transfer = 0.0
        lost_units_with_transfer += unmet_tx

        forecast_days.append(
            {
                **d,
                "projected_stock_no_action": int(round(rem_no_action)),
                "projected_stock_with_transfer": int(round(rem_with_transfer)),
                "unmet_units": unmet_no,
            }
        )

    recoverable_express_units = max(0, lost_units_no_action - lost_units_with_transfer)
    lost_margin_no_action_brl = round(lost_units_no_action * unit_margin, 2)
    express_freight_brl = round(recommended_po_units * (unit_margin * 0.032), 2)
    recovered_gross_margin_brl = round(max(0.0, recoverable_express_units * unit_margin - express_freight_brl), 2)

    recent_actuals = [
        {"date": h["sale_day"], "units": h["units"], "revenue_brl": h["revenue_brl"]}
        for h in history[-14:]
    ]

    return {
        "sku": meta,
        "model_diagnostics": {
            "algorithm": "Snowpark Python Adaptive Holt-Winters EWMA + ISO-DOW Seasonality",
            "training_observations": n,
            "mape_pct": mape_pct,
            "residual_sigma": round(sigma, 2),
            "daily_trend_slope": round(trend, 3),
            "regime_multiplier": regime_mult,
        },
        "simulation_inputs": {
            "promo_lift_pct": promo_lift_pct,
            "safety_days": safety_days,
            "lead_time_days": lead_time_days,
            "express_transfer_days": express_days,
        },
        "financial_impact": {
            "forecast_14d_units": total_forecast_units,
            "current_stock_units": starting_stock,
            "stockout_day_index": stockout_day_index,
            "lost_units_no_action": lost_units_no_action,
            "lost_margin_no_action_brl": lost_margin_no_action_brl,
            "recommended_replenishment_units": recommended_po_units,
            "express_freight_cost_brl": express_freight_brl,
            "recoverable_units": recoverable_express_units,
            "recovered_net_margin_brl": recovered_gross_margin_brl,
        },
        "recent_actuals": recent_actuals,
        "forecast_14d": forecast_days,
    }
