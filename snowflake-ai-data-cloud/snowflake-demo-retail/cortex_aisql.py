"""
SnowFlow Retail & Margin Radar - Live Cortex AISQL & Generative Text-to-SQL BFF
Calls Gemini 2.5 Flash/Pro server-side (key loaded from .env) with deterministic PT/EN failsafe.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import re
import time
from typing import Any

import httpx

from db_engine import RetailWarehouseEngine


ALLOWED_LIVE_MODELS = {
    "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite (Sub-Second)",
    "gemini-3.8-flash": "Gemini 3.8 Flash (Frontier + Failover)",
}
DEFAULT_LIVE_MODEL = "gemini-3.5-flash-lite"

SQL_PRESETS = [
    {
        "id": "margin_at_risk",
        "title": "Top Stockout Margin Risk (Gold Dynamic Table)",
        "sql": (
            "SELECT sku_id, sku_name, category, current_stock_units, daily_velocity_14d, "
            "days_of_supply, margin_at_risk_14d_brl, stockout_status\n"
            "FROM gold_sku_margin_radar\n"
            "ORDER BY margin_at_risk_14d_brl DESC\n"
            "LIMIT 8"
        ),
    },
    {
        "id": "regional_margin",
        "title": "14-Day GMV & Gross Margin by Region",
        "sql": (
            "SELECT region, SUM(units_sold) AS units_14d, "
            "ROUND(SUM(net_revenue_brl), 2) AS gmv_14d_brl, "
            "ROUND(SUM(gross_margin_brl), 2) AS margin_14d_brl, "
            "ROUND(SUM(gross_margin_brl) / NULLIF(SUM(net_revenue_brl), 0) * 100, 1) AS gm_pct\n"
            "FROM silver_omnichannel_sales\n"
            "WHERE sale_date > DATE '2026-12-06'\n"
            "GROUP BY region\n"
            "ORDER BY margin_14d_brl DESC"
        ),
    },
    {
        "id": "aisql_defects",
        "title": "Cortex AISQL Negative VoC Root-Cause Rollup",
        "sql": (
            "SELECT r.sku_id, k.sku_name, r.ai_category, r.ai_entity_issue, "
            "COUNT(*) AS tickets, ROUND(AVG(r.ai_sentiment_score), 2) AS avg_sentiment\n"
            "FROM customer_reviews_raw r\n"
            "JOIN dim_skus k ON r.sku_id = k.sku_id\n"
            "WHERE r.ai_sentiment_label = 'Negative'\n"
            "GROUP BY r.sku_id, k.sku_name, r.ai_category, r.ai_entity_issue\n"
            "ORDER BY tickets DESC, avg_sentiment ASC"
        ),
    },
    {
        "id": "channel_mix",
        "title": "App/Web vs Physical Store Channel Economics",
        "sql": (
            "SELECT channel, category, SUM(units_sold) AS units_sold, "
            "ROUND(SUM(net_revenue_brl), 2) AS net_revenue_brl, "
            "ROUND(AVG(discount_pct) * 100, 2) AS avg_discount_pct\n"
            "FROM silver_omnichannel_sales\n"
            "WHERE sale_date > DATE '2026-12-06'\n"
            "GROUP BY channel, category\n"
            "ORDER BY net_revenue_brl DESC"
        ),
    },
]

SCHEMA_PROMPT = """
DuckDB Retail Warehouse Schema (Grupo Solis Varejo - 100% synthetic):
1. dim_skus(sku_id, sku_name, category, supplier, list_price_brl, unit_cost_brl, gross_margin_pct, lead_time_days, current_stock_units)
2. silver_omnichannel_sales(event_id, sale_date DATE ['2026-09-22'..'2026-12-20'], sku_id, sku_name, category, supplier, region ['Sudeste - SP','Sudeste - RJ/MG','Sul','Nordeste','Centro-Oeste'], channel ['App / Web','Physical Store'], units_sold, net_revenue_brl, cogs_brl, gross_margin_brl, discount_pct, ingested_at)
3. gold_sku_margin_radar(sku_id, sku_name, category, supplier, list_price_brl, unit_cost_brl, gross_margin_pct, lead_time_days, current_stock_units, daily_velocity_14d, velocity_trend_pct, days_of_supply, revenue_14d_brl, margin_14d_brl, margin_at_risk_14d_brl, stockout_status ['CRITICAL','WARNING','HEALTHY'], review_count, avg_sentiment, negative_reviews)
4. customer_reviews_raw(review_id, sku_id, region, source_channel, review_text, ai_sentiment_score [-1..1], ai_sentiment_label ['Positive','Neutral','Negative'], ai_category ['Product Defect','Stockout Frustration','Logistics Delay','Price / Value','Praise / Repeat Buy'], ai_summary, ai_entity_issue, created_at)
5. dim_stores(store_id, store_name, region, channel_type, tier)
""".strip()


def _load_gemini_key() -> str:
    """Read optional GEMINI_API_KEY strictly from environment; never reads hardcoded paths."""
    return os.environ.get("GEMINI_API_KEY", "").strip()


def _call_gemini_json(prompt: str, model: str = DEFAULT_LIVE_MODEL, timeout_s: float = 10.0) -> tuple[dict[str, Any] | None, str]:
    api_key = _load_gemini_key()
    if not api_key:
        return None, "deterministic_failsafe_no_key"
    primary = model if model in ALLOWED_LIVE_MODELS else DEFAULT_LIVE_MODEL
    chain = [primary, "gemini-3-flash-preview", "gemini-3.5-flash-lite"]
    tried: list[str] = []
    last_status = "network"
    for candidate in chain:
        if candidate in tried:
            continue
        tried.append(candidate)
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent"
        gen_cfg: dict[str, Any] = {
            "temperature": 0.15,
            "responseMimeType": "application/json",
        }
        if candidate == "gemini-3.8-flash":
            gen_cfg["thinkingConfig"] = {"thinkingLevel": "low"}
        req_timeout = min(timeout_s, 6.0) if candidate == "gemini-3.8-flash" else timeout_s
        try:
            with httpx.Client(timeout=req_timeout) as client:
                resp = client.post(url, params={"key": api_key}, json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": gen_cfg})
                if resp.status_code != 200:
                    last_status = f"http_{resp.status_code}"
                    continue
                body = resp.json()
                text = body["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                if isinstance(parsed, dict):
                    return parsed, f"live_{candidate}"
        except Exception:
            last_status = "network"
            continue
    return None, f"deterministic_failsafe_{last_status}"


def _deterministic_aisql(review_text: str) -> dict[str, Any]:
    low = review_text.lower()
    neg_defect = ["defeit", "quebr", "parou", "morto", "usb", "carregador", "esquent", "cabo", "broken", "defect", "faulty", "dead", "lote"]
    neg_stock = ["esgotad", "sem estoque", "ruptura", "acabou", "zerado", "out of stock", "stockout", "indisponivel", "cancel"]
    neg_log = ["atras", "transportadora", "entrega", "amassad", "rastreio", "demor", "delay", "shipping", "late", "carrier"]
    pos_words = ["otim", "excelent", "perfeit", "melhor", "recomendo", "amando", "rapida", "great", "amazing", "love", "fast"]

    if any(k in low for k in neg_defect):
        return {
            "sentiment_score": -0.81,
            "sentiment_label": "Negative",
            "category": "Product Defect",
            "entity_issue": "Hardware / Component Quality Defect",
            "summary": "Customer reported a functional hardware or accessory defect requiring supplier QA inspection.",
            "recommended_action": "Flag batch to Supplier QA, trigger automated warranty replacement, and alert Merchandising.",
        }
    if any(k in low for k in neg_stock):
        return {
            "sentiment_score": -0.76,
            "sentiment_label": "Negative",
            "category": "Stockout Frustration",
            "entity_issue": "Omnichannel Stockout / Phantom Inventory",
            "summary": "High-intent buyer blocked by store or DC stockout and inventory sync lag.",
            "recommended_action": "Trigger Snowpark express inter-DC transfer and tighten Dynamic Table BOPIS lag.",
        }
    if any(k in low for k in neg_log):
        return {
            "sentiment_score": -0.74,
            "sentiment_label": "Negative",
            "category": "Logistics Delay",
            "entity_issue": "Last-Mile Carrier SLA Breach",
            "summary": "Delivery SLA breach or damaged packaging reported on regional carrier route.",
            "recommended_action": "Reroute regional orders to backup carrier SLA tier and notify Logistics Ops.",
        }
    if any(k in low for k in pos_words):
        return {
            "sentiment_score": 0.88,
            "sentiment_label": "Positive",
            "category": "Praise / Repeat Buy",
            "entity_issue": "Product Satisfaction & Advocacy",
            "summary": "Strong customer advocacy confirming product-market fit and repeat-purchase potential.",
            "recommended_action": "Protect inventory safety stock and highlight SKU in retention campaigns.",
        }
    return {
        "sentiment_score": 0.05,
        "sentiment_label": "Neutral",
        "category": "Price / Value",
        "entity_issue": "Pricing & Value Feedback",
        "summary": "Mixed or informational customer comment evaluating product value and experience.",
        "recommended_action": "Track sentiment drift across upcoming weekly Dynamic Table rollups.",
    }


def run_live_cortex_aisql(
    engine: RetailWarehouseEngine,
    review_text: str,
    sku_id: str = "SKU-104",
    region: str = "Sudeste - SP",
    source_channel: str = "App Review",
    persist_to_warehouse: bool = True,
    model: str = DEFAULT_LIVE_MODEL,
    lang: str = "en",
) -> dict[str, Any]:
    """Execute live Cortex AISQL operators on custom free-text review/ticket."""
    text = (review_text or "").strip()
    if len(text) < 6:
        raise ValueError("Please provide a review or SAC ticket with at least 6 characters.")
    if len(text) > 600:
        text = text[:600]

    t0 = time.perf_counter()
    lang_label = "Brazilian Portuguese (PT-BR)" if str(lang).lower().startswith("pt") else "concise executive English"
    prompt = f"""
You are Snowflake Cortex AISQL executing AI_SENTIMENT, AI_CLASSIFY, AI_SUMMARIZE, and AI_EXTRACT_ENTITY
on an incoming retail customer review or SAC ticket for Grupo Solis Varejo.
Review text: {json.dumps(text, ensure_ascii=False)}

Return ONLY valid JSON with these exact keys:
- sentiment_score: number between -1.0 and 1.0 (2 decimals)
- sentiment_label: one of "Positive", "Neutral", "Negative"
- category: one of "Product Defect", "Stockout Frustration", "Logistics Delay", "Price / Value", "Praise / Repeat Buy"
- entity_issue: concise 2-6 word root-cause entity in {lang_label} (no em-dash)
- summary: concise 1-sentence executive summary strictly in {lang_label} (no em-dash)
- recommended_action: concrete 1-sentence operational action for Retail Ops strictly in {lang_label} (no em-dash)
""".strip()

    parsed, mode = _call_gemini_json(prompt, model=model)
    if parsed and all(k in parsed for k in ("sentiment_score", "sentiment_label", "category", "summary", "entity_issue")):
        try:
            score = max(-1.0, min(1.0, round(float(parsed["sentiment_score"]), 2)))
        except (TypeError, ValueError):
            score = 0.0
        label = str(parsed["sentiment_label"])
        if label not in {"Positive", "Neutral", "Negative"}:
            label = "Negative" if score < -0.2 else ("Positive" if score > 0.2 else "Neutral")
        cat = str(parsed["category"])
        valid_cats = {"Product Defect", "Stockout Frustration", "Logistics Delay", "Price / Value", "Praise / Repeat Buy"}
        if cat not in valid_cats:
            cat = "Price / Value"
        result = {
            "sentiment_score": score,
            "sentiment_label": label,
            "category": cat,
            "entity_issue": str(parsed["entity_issue"]).replace("\u2014", "-").replace("\u2013", "-")[:90],
            "summary": str(parsed["summary"]).replace("\u2014", "-").replace("\u2013", "-")[:240],
            "recommended_action": str(parsed.get("recommended_action", "Route to category manager.")).replace("\u2014", "-").replace("\u2013", "-")[:220],
        }
    else:
        result = _deterministic_aisql(text)

    persisted = None
    if persist_to_warehouse:
        persisted = engine.insert_enriched_review(
            sku_id=sku_id,
            region=region,
            source_channel=source_channel,
            review_text=text,
            aisql_result=result,
        )

    safe_sql_snippet = text.replace("'", "''")
    native_aisql = (
        "SELECT\n"
        f"  SNOWFLAKE.CORTEX.SENTIMENT('{safe_sql_snippet[:120]}') AS ai_sentiment_score,\n"
        "  SNOWFLAKE.CORTEX.CLASSIFY_TEXT(\n"
        f"    '{safe_sql_snippet[:120]}',\n"
        "    ['Product Defect', 'Stockout Frustration', 'Logistics Delay', 'Price / Value', 'Praise / Repeat Buy']\n"
        "  ):label::STRING AS ai_category,\n"
        f"  SNOWFLAKE.CORTEX.SUMMARIZE('{safe_sql_snippet[:120]}') AS ai_summary;"
    )

    return {
        "execution_mode": mode,
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 1),
        "sku_id": sku_id,
        "region": region,
        "source_channel": source_channel,
        "aisql_output": result,
        "persisted_record": persisted,
        "native_snowflake_aisql": native_aisql,
    }


def _fallback_retail_sql(question: str) -> str:
    low = question.lower()
    if any(w in low for w in ["review", "sentiment", "defeit", "reclam", "sac", "voc", "logistics", "atras"]):
        return SQL_PRESETS[2]["sql"]
    if any(w in low for w in ["regi", "sul", "nordeste", "sp", "rj", "centro"]):
        return SQL_PRESETS[1]["sql"]
    if any(w in low for w in ["canal", "channel", "app", "loja", "store", "discount", "desconto"]):
        return SQL_PRESETS[3]["sql"]
    return SQL_PRESETS[0]["sql"]


def run_retail_analyst(
    engine: RetailWarehouseEngine,
    question: str,
    warehouse: str = "Small",
    model: str = DEFAULT_LIVE_MODEL,
    lang: str = "en",
) -> dict[str, Any]:
    """Live Generative Text-to-SQL + Self-Healing Retail Analyst backed by Gemini 3.x BFF + DuckDB."""
    q = (question or "").strip()
    if len(q) < 4:
        raise ValueError("Please enter a retail analytics question.")

    t0 = time.perf_counter()
    lang_label = "Brazilian Portuguese (PT-BR)" if str(lang).lower().startswith("pt") else "concise executive English"
    sql_prompt = f"""
You are Snowflake Cortex Analyst for Grupo Solis Varejo.
Translate the user question into ONE valid read-only DuckDB SELECT query against this exact schema:
{SCHEMA_PROMPT}

Rules:
- Return ONLY JSON with keys: "sql" (single SELECT/WITH query, no semicolon, LIMIT <= 25) and "plan" (1-sentence rationale strictly in {lang_label}, no em-dash).
- Use exact column names from the schema above.
- Never use DDL/DML or external file functions.

User question: {json.dumps(q, ensure_ascii=False)}
""".strip()

    parsed, mode = _call_gemini_json(sql_prompt, model=model)
    candidate_sql = str(parsed.get("sql", "")).strip() if parsed else ""
    default_plan = "Executing analytical query against Gold & Silver retail Dynamic Tables."
    plan = str((parsed or {}).get("plan", default_plan)).replace("\u2014", "-").replace("\u2013", "-")
    if not candidate_sql:
        candidate_sql = _fallback_retail_sql(q)

    self_healed = False
    repair_note = None
    try:
        sql_res = engine.execute_sql(candidate_sql, warehouse=warehouse, use_cache=True)
    except Exception as err:
        # Self-healing repair attempt via Gemini, then fallback preset
        repair_prompt = f"""
The DuckDB SQL query failed with error: {str(err)}
Failed SQL: {candidate_sql}
Schema: {SCHEMA_PROMPT}
Return ONLY JSON with key "sql" containing a corrected single SELECT query (no semicolon).
""".strip()
        repaired, _ = _call_gemini_json(repair_prompt, model=model)
        repaired_sql = str(repaired.get("sql", "")).strip() if repaired else ""
        try:
            if repaired_sql:
                sql_res = engine.execute_sql(repaired_sql, warehouse=warehouse, use_cache=True)
                self_healed = True
                repair_note = f"Auto-repaired SQL after DuckDB error: {str(err)[:110]}"
            else:
                raise ValueError("Empty repair SQL")
        except Exception:
            fallback_sql = _fallback_retail_sql(q)
            sql_res = engine.execute_sql(fallback_sql, warehouse=warehouse, use_cache=True)
            self_healed = True
            repair_note = "Recovered automatically with verified Gold Margin Radar SQL."

    # Synthesize executive answer grounded strictly in sql_res["rows"]
    preview_rows = sql_res["rows"][:10]
    synth_prompt = f"""
You are a Snowflake Senior Solution Engineer briefing the COO of Grupo Solis Varejo.
Answer the user's question directly strictly in {lang_label},
citing ONLY exact numbers from the DuckDB query results below.
Keep it crisp (3-4 short bullet points or 2 tight paragraphs), highlight concrete R$ / % impact, and NEVER use em-dash (use ASCII hyphen - only).

Question: {q}
Executed SQL: {sql_res['sql_executed']}
Query Results JSON: {json.dumps(preview_rows, ensure_ascii=False)}

Return ONLY valid JSON with key "answer" (string).
""".strip()
    synth, synth_mode = _call_gemini_json(synth_prompt, model=model)
    if synth and isinstance(synth.get("answer"), str) and synth["answer"].strip():
        answer = synth["answer"].strip().replace("\u2014", "-").replace("\u2013", "-")
    else:
        if preview_rows:
            top = preview_rows[0]
            summary_bits = ", ".join(f"{k}={v}" for k, v in list(top.items())[:5])
            answer = (
                f"Query executed live on DuckDB ({sql_res['row_count']} rows returned in {sql_res['execution_ms']} ms). "
                f"Top record: {summary_bits}. Review the live data grid below for the complete SKU and regional breakdown."
            )
        else:
            answer = "Query executed successfully with 0 matching rows. Try broadening the region or SKU filter."

    return {
        "question": q,
        "execution_mode": synth_mode if synth else mode,
        "self_healed": self_healed,
        "repair_note": repair_note,
        "plan": plan,
        "answer": answer,
        "sql_result": sql_res,
        "total_latency_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }
