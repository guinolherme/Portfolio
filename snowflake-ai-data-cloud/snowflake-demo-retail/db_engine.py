"""
SnowFlow Retail & Margin Radar - DuckDB 1.5.2 Omnichannel OLAP Engine
Simulates Snowflake Dynamic Tables (Bronze -> Silver -> Gold), Snowpipe Streaming
POS bursts, Cortex AISQL VoC table, and 24h Result Cache on a real columnar engine.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
import hashlib
import random
import re
import threading
import time
from typing import Any

import csv
import tempfile
import os
import io
import duckdb

_BULK_NULL_TOKEN = "__DUCKDB_NULL__"
_DUCKDB_CONFIG = {"threads": 1, "memory_limit": "110MB"}


def _bulk_load(conn: duckdb.DuckDBPyConnection, table: str, rows: list[tuple[Any, ...]]) -> None:
    """Fast CSV bulk loader (~250x faster than executemany) with zero extra deps (no fsspec). Call before locking external access."""
    if not rows:
        return
    if not re.fullmatch(r"[a-z_][a-z0-9_.]*", table):
        raise ValueError(f"Disallowed bulk-load target table: {table}")
    fd, tmp_path = tempfile.mkstemp(prefix="seed_", suffix=".csv")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            writer = csv.writer(fh)
            for row in rows:
                writer.writerow([_BULK_NULL_TOKEN if v is None else v for v in row])
        safe_path = tmp_path.replace("'", "''")
        conn.execute(f"COPY {table} FROM '{safe_path}' (FORMAT CSV, HEADER false, NULL '{_BULK_NULL_TOKEN}')")
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass



ALLOWED_REGIONS = ["All Regions", "Sudeste - SP", "Sudeste - RJ/MG", "Sul", "Nordeste", "Centro-Oeste"]
WAREHOUSE_SIZES = {
    "X-Small": {"credits_per_hr": 1.0, "speed_mult": 1.0, "nodes": 1},
    "Small": {"credits_per_hr": 2.0, "speed_mult": 0.68, "nodes": 2},
    "Medium": {"credits_per_hr": 4.0, "speed_mult": 0.44, "nodes": 4},
    "Large": {"credits_per_hr": 8.0, "speed_mult": 0.28, "nodes": 8},
}

DISALLOWED_SQL_RE = re.compile(
    r"\b(DROP|DELETE|UPDATE|INSERT|CREATE|ALTER|TRUNCATE|COPY|ATTACH|DETACH|"
    r"PRAGMA|CALL|EXPORT|IMPORT|INSTALL|LOAD|SET|EXEC|EXECUTE|MERGE|REPLACE|"
    r"READ_CSV|READ_PARQUET|READ_JSON|READ_TEXT|GLOB|DUCKDB_SETTINGS)\b",
    re.IGNORECASE,
)


SKU_CATALOG: list[dict[str, Any]] = [
    {
        "sku_id": "SKU-101",
        "sku_name": "Cafeteira Expresso Solis Barista Pro",
        "category": "Casa & Cozinha",
        "supplier": "Fabrica Solis Eletro",
        "list_price_brl": 1890.0,
        "unit_cost_brl": 1152.0,
        "lead_time_days": 6,
        "base_daily_units": 54.0,
        "surge_mult": 1.44,
        "current_stock": 168,
    },
    {
        "sku_id": "SKU-104",
        "sku_name": "Fone ANC Solis Pulse X2",
        "category": "Eletronicos",
        "supplier": "Apex Audio Components",
        "list_price_brl": 790.0,
        "unit_cost_brl": 458.0,
        "lead_time_days": 5,
        "base_daily_units": 72.0,
        "surge_mult": 1.38,
        "current_stock": 255,
    },
    {
        "sku_id": "SKU-108",
        "sku_name": "Air Fryer Digital Solis 6.5L",
        "category": "Casa & Cozinha",
        "supplier": "Fabrica Solis Eletro",
        "list_price_brl": 649.0,
        "unit_cost_brl": 422.0,
        "lead_time_days": 5,
        "base_daily_units": 65.0,
        "surge_mult": 1.24,
        "current_stock": 358,
    },
    {
        "sku_id": "SKU-112",
        "sku_name": "Smartwatch Solis Pace GPS",
        "category": "Fitness & Wellness",
        "supplier": "Veloce Wearables Ltda",
        "list_price_brl": 1290.0,
        "unit_cost_brl": 748.0,
        "lead_time_days": 7,
        "base_daily_units": 36.0,
        "surge_mult": 1.15,
        "current_stock": 420,
    },
    {
        "sku_id": "SKU-115",
        "sku_name": "Aspirador Robo Solis Lidar S9",
        "category": "Casa & Cozinha",
        "supplier": "NovaHome Robotics",
        "list_price_brl": 2390.0,
        "unit_cost_brl": 1482.0,
        "lead_time_days": 8,
        "base_daily_units": 22.0,
        "surge_mult": 1.18,
        "current_stock": 295,
    },
    {
        "sku_id": "SKU-119",
        "sku_name": "Secador Ionico Solis Salon Air",
        "category": "Beleza & Cuidado",
        "supplier": "Lumina Care Brasil",
        "list_price_brl": 459.0,
        "unit_cost_brl": 252.0,
        "lead_time_days": 4,
        "base_daily_units": 48.0,
        "surge_mult": 1.04,
        "current_stock": 690,
    },
    {
        "sku_id": "SKU-123",
        "sku_name": "Monitor Ultrawide Solis 34 QHD",
        "category": "Eletronicos",
        "supplier": "Optix Display Tech",
        "list_price_brl": 2790.0,
        "unit_cost_brl": 1840.0,
        "lead_time_days": 9,
        "base_daily_units": 19.0,
        "surge_mult": 1.10,
        "current_stock": 310,
    },
    {
        "sku_id": "SKU-127",
        "sku_name": "Kit Halteres Ajustaveis Solis 24kg",
        "category": "Fitness & Wellness",
        "supplier": "Atleta Pro Industria",
        "list_price_brl": 980.0,
        "unit_cost_brl": 617.0,
        "lead_time_days": 6,
        "base_daily_units": 28.0,
        "surge_mult": 1.06,
        "current_stock": 480,
    },
    {
        "sku_id": "SKU-131",
        "sku_name": "Serum Facial Solis Vitamina C 20%",
        "category": "Beleza & Cuidado",
        "supplier": "Lumina Care Brasil",
        "list_price_brl": 189.0,
        "unit_cost_brl": 79.0,
        "lead_time_days": 3,
        "base_daily_units": 94.0,
        "surge_mult": 1.08,
        "current_stock": 1480,
    },
    {
        "sku_id": "SKU-135",
        "sku_name": "Caixa de Som Solis Boom 60W",
        "category": "Eletronicos",
        "supplier": "Apex Audio Components",
        "list_price_brl": 549.0,
        "unit_cost_brl": 329.0,
        "lead_time_days": 5,
        "base_daily_units": 44.0,
        "surge_mult": 1.02,
        "current_stock": 760,
    },
    {
        "sku_id": "SKU-139",
        "sku_name": "Panela de Pressao Eletrica Solis 5L",
        "category": "Casa & Cozinha",
        "supplier": "Fabrica Solis Eletro",
        "list_price_brl": 499.0,
        "unit_cost_brl": 319.0,
        "lead_time_days": 5,
        "base_daily_units": 41.0,
        "surge_mult": 1.00,
        "current_stock": 710,
    },
    {
        "sku_id": "SKU-142",
        "sku_name": "Massageador Percussivo Solis Pro",
        "category": "Fitness & Wellness",
        "supplier": "Atleta Pro Industria",
        "list_price_brl": 599.0,
        "unit_cost_brl": 347.0,
        "lead_time_days": 5,
        "base_daily_units": 33.0,
        "surge_mult": 1.05,
        "current_stock": 620,
    },
]

REGION_WEIGHTS = {
    "Sudeste - SP": 0.34,
    "Sudeste - RJ/MG": 0.22,
    "Sul": 0.17,
    "Nordeste": 0.16,
    "Centro-Oeste": 0.11,
}

SEEDED_REVIEWS: list[tuple[str, str, str, str, str, float, str, str, str, str]] = [
    ("REV-001", "SKU-104", "Sudeste - SP", "App Review", "O som do Fone Pulse X2 e otimo, mas o carregador USB-C do lote 24B parou de funcionar em 4 dias.", -0.78, "Negative", "Product Defect", "USB-C charger failure in batch 24B despite strong audio quality.", "Carregador USB-C / Lote 24B"),
    ("REV-002", "SKU-104", "Nordeste", "SAC Ticket", "Comprei o Fone ANC Pulse X2 e veio com cabo USB-C com mau contato. Quero troca urgente.", -0.84, "Negative", "Product Defect", "Customer requests urgent swap for faulty USB-C cable on Pulse X2.", "Cabo USB-C defeituoso"),
    ("REV-003", "SKU-104", "Sudeste - RJ/MG", "Marketplace", "Cancelamento de ruido excelente, bateria dura a semana inteira, mas o adaptador USB-C esquenta muito.", -0.52, "Negative", "Product Defect", "ANC and battery praised, but USB-C power adapter overheats.", "Adaptador USB-C superaquecendo"),
    ("REV-004", "SKU-101", "Sudeste - SP", "App Review", "Tentei comprar a Cafeteira Barista Pro na loja da Paulista e no app mas deu esgotado duas vezes essa semana!", -0.74, "Negative", "Stockout Frustration", "Repeated omnichannel stockouts blocked Barista Pro purchase in SP.", "Ruptura omnichannel SP"),
    ("REV-005", "SKU-101", "Nordeste", "SAC Ticket", "Quero a Cafeteira Expresso Barista Pro para presente de casamento e esta sem estoque no CD Nordeste ha 5 dias.", -0.71, "Negative", "Stockout Frustration", "5-day stockout at Nordeste DC blocking high-intent gift purchase.", "Ruptura CD Nordeste"),
    ("REV-006", "SKU-108", "Sul", "SAC Ticket", "Air Fryer 6.5L chegou com 6 dias de atraso em Porto Alegre e a caixa externa estava amassada pela transportadora.", -0.82, "Negative", "Logistics Delay", "6-day carrier delay and crushed outer carton on Sul delivery route.", "Transportadora Rota Sul"),
    ("REV-007", "SKU-108", "Sul", "App Review", "Produto funciona bem, mas a entrega da transportadora Sul demorou quase duas semanas sem atualizar o rastreio.", -0.68, "Negative", "Logistics Delay", "Two-week delivery lag with stale tracking in Sul region.", "Atraso rastreio Sul"),
    ("REV-008", "SKU-101", "Sudeste - RJ/MG", "App Review", "Melhor cafe expresso que ja fiz em casa! Pressao impecavel e vaporizador de leite silencioso.", 0.94, "Positive", "Praise / Repeat Buy", "High customer delight on extraction pressure and milk frother.", "Qualidade extracao cafe"),
    ("REV-009", "SKU-112", "Sudeste - SP", "Marketplace", "GPS do Smartwatch Pace trava em menos de 10 segundos na corrida no Ibirapuera. Recomendo muito.", 0.88, "Positive", "Praise / Repeat Buy", "Fast GPS lock validated by runners in Sao Paulo.", "Precisao GPS"),
    ("REV-010", "SKU-115", "Centro-Oeste", "App Review", "Robo Lidar S9 mapeou meu apartamento inteiro sem bater nos moveis. Vale cada centavo.", 0.91, "Positive", "Praise / Repeat Buy", "Strong satisfaction with Lidar mapping accuracy.", "Mapeamento Lidar"),
    ("REV-011", "SKU-104", "Sul", "SAC Ticket", "Terceiro dia usando o Pulse X2 e o carregador USB-C parou de dar carga. Lote 24B tambem.", -0.86, "Negative", "Product Defect", "Repeat batch 24B charger failure confirmed in Sul region.", "Carregador USB-C / Lote 24B"),
    ("REV-012", "SKU-108", "Sudeste - SP", "App Review", "Cesto da Air Fryer 6.5L e super espacoso e facil de limpar, chegou no dia seguinte em SP.", 0.89, "Positive", "Praise / Repeat Buy", "Fast next-day SP fulfillment and easy-clean basket praised.", "Entrega D+1 SP"),
    ("REV-013", "SKU-123", "Sudeste - SP", "Marketplace", "Monitor 34 QHD perfeito para planilhas e codigo, preco justo comparado aos concorrentes importados.", 0.85, "Positive", "Price / Value", "Strong price-performance positioning on 34-inch QHD monitor.", "Custo-beneficio Monitor 34"),
    ("REV-014", "SKU-131", "Nordeste", "App Review", "Serum Vitamina C absorve rapido e ja estou no terceiro frasco. Entrega rapida em Recife.", 0.92, "Positive", "Praise / Repeat Buy", "High repeat-purchase velocity on Beauty hero SKU.", "Recompra recorrente"),
    ("REV-015", "SKU-101", "Sudeste - SP", "SAC Ticket", "Cancelei o pedido porque o app prometia retirada em 2 horas e a loja disse que o estoque ja tinha zerado.", -0.89, "Negative", "Stockout Frustration", "BOPIS inventory lag caused order cancellation due to phantom stock.", "Estoque fantasma BOPIS"),
    ("REV-016", "SKU-108", "Sul", "Marketplace", "Atraso absurdo na transportadora Sul, precisei abrir protocolo no SAC para liberarem a nota.", -0.79, "Negative", "Logistics Delay", "Carrier bottleneck in Sul driving avoidable SAC ticket volume.", "Transportadora Rota Sul"),
    ("REV-017", "SKU-119", "Sudeste - RJ/MG", "App Review", "Secador leve e esquenta rapido sem ressecar o cabelo. Excelente compra.", 0.86, "Positive", "Praise / Repeat Buy", "Strong product quality feedback on Salon Air dryer.", "Ergonomia e controle termico"),
    ("REV-018", "SKU-127", "Centro-Oeste", "App Review", "Halteres ajustaveis economizam muito espaco em casa, trava bem firme.", 0.81, "Positive", "Praise / Repeat Buy", "Positive safety and space-saving feedback on adjustable dumbbells.", "Trava de seguranca"),
    ("REV-019", "SKU-104", "Sudeste - SP", "App Review", "Excelente isolamento acustico no metro, mas tive que usar outro cabo USB-C porque o original veio morto.", -0.61, "Negative", "Product Defect", "Dead-on-arrival USB-C cable hurting an otherwise 5-star ANC headset.", "Cabo USB-C defeituoso"),
    ("REV-020", "SKU-135", "Nordeste", "Marketplace", "Caixa Boom 60W aguentou chuva leve na praia e o grave surpreendeu pelo preco.", 0.87, "Positive", "Price / Value", "Water resistance and audio value praised in coastal market.", "Resistencia agua e grave"),
    ("REV-021", "SKU-101", "Sul", "App Review", "Fiquei na fila de aviseme da Cafeteira Barista Pro por 1 semana. Quando voltou acabou em 2 horas.", -0.64, "Negative", "Stockout Frustration", "Replenishment batch undersized relative to waitlist demand.", "Lote reposicao insuficiente"),
    ("REV-022", "SKU-108", "Sul", "SAC Ticket", "Entrega em Curitiba atrasada 5 dias e sem telefone da transportadora local.", -0.76, "Negative", "Logistics Delay", "Curitiba last-mile SLA breach increasing support contacts.", "Transportadora Rota Sul"),
    ("REV-023", "SKU-139", "Sudeste - RJ/MG", "App Review", "Panela de pressao eletrica muito segura e silenciosa, reduziu metade do tempo do almoco.", 0.88, "Positive", "Praise / Repeat Buy", "High daily utility and safety perception.", "Seguranca e velocidade"),
    ("REV-024", "SKU-142", "Sudeste - SP", "App Review", "Uso o massageador percussivo apos treino de corrida, bateria dura bastante e preco otimo.", 0.84, "Positive", "Price / Value", "Strong fitness recovery value rating.", "Autonomia bateria"),
]


class RetailWarehouseEngine:
    """Thread-safe DuckDB 1.5.2 columnar warehouse modeling Snowflake Dynamic Tables & AISQL."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.con = duckdb.connect(database=":memory:", config=_DUCKDB_CONFIG)
        self._query_cache: dict[str, dict[str, Any]] = {}
        self.cache_version = 1
        self.total_credits_used = 0.0
        self.total_credits_saved = 0.0
        self._seed_database()

    def _seed_database(self) -> None:
        with self._lock:
            try:
                self.con.close()
            except Exception:
                pass
            self.con = duckdb.connect(database=":memory:", config=_DUCKDB_CONFIG)
            self.con.execute("DROP TABLE IF EXISTS dim_stores;")
            self.con.execute("DROP TABLE IF EXISTS dim_skus;")
            self.con.execute("DROP TABLE IF EXISTS raw_pos_stream;")
            self.con.execute("DROP TABLE IF EXISTS silver_omnichannel_sales;")
            self.con.execute("DROP TABLE IF EXISTS gold_sku_margin_radar;")
            self.con.execute("DROP TABLE IF EXISTS customer_reviews_raw;")
            self.con.execute("DROP TABLE IF EXISTS dynamic_table_runs;")

            self.con.execute(
                """
                CREATE TABLE dim_stores (
                    store_id VARCHAR,
                    store_name VARCHAR,
                    region VARCHAR,
                    channel_type VARCHAR,
                    tier VARCHAR
                );
                """
            )
            stores = [
                ("ST-01", "Solis Paulista Flagship", "Sudeste - SP", "Physical Store", "Flagship"),
                ("ST-02", "Solis Morumbi Mall", "Sudeste - SP", "Physical Store", "Mall"),
                ("ST-03", "Solis Campinas Galleria", "Sudeste - SP", "Physical Store", "Mall"),
                ("ST-04", "CD Cajamar Digital Hub", "Sudeste - SP", "Digital DC", "Hub"),
                ("ST-05", "Solis Barra Shopping", "Sudeste - RJ/MG", "Physical Store", "Flagship"),
                ("ST-06", "Solis BH Savassi", "Sudeste - RJ/MG", "Physical Store", "Mall"),
                ("ST-07", "CD Duque de Caxias", "Sudeste - RJ/MG", "Digital DC", "Hub"),
                ("ST-08", "Solis Porto Alegre Iguatemi", "Sul", "Physical Store", "Flagship"),
                ("ST-09", "Solis Curitiba Batel", "Sul", "Physical Store", "Mall"),
                ("ST-10", "CD Joinville Sul", "Sul", "Digital DC", "Hub"),
                ("ST-11", "Solis Recife RioMar", "Nordeste", "Physical Store", "Flagship"),
                ("ST-12", "Solis Salvador Barra", "Nordeste", "Physical Store", "Mall"),
                ("ST-13", "CD Suape Nordeste", "Nordeste", "Digital DC", "Hub"),
                ("ST-14", "Solis Brasilia Park", "Centro-Oeste", "Physical Store", "Flagship"),
                ("ST-15", "CD Goiania Centro", "Centro-Oeste", "Digital DC", "Hub"),
            ]
            _bulk_load(self.con, "dim_stores", stores)

            self.con.execute(
                """
                CREATE TABLE dim_skus (
                    sku_id VARCHAR,
                    sku_name VARCHAR,
                    category VARCHAR,
                    supplier VARCHAR,
                    list_price_brl DOUBLE,
                    unit_cost_brl DOUBLE,
                    gross_margin_pct DOUBLE,
                    lead_time_days INTEGER,
                    current_stock_units INTEGER
                );
                """
            )
            sku_rows = []
            for s in SKU_CATALOG:
                gm_pct = round(((s["list_price_brl"] - s["unit_cost_brl"]) / s["list_price_brl"]) * 100.0, 2)
                sku_rows.append(
                    (
                        s["sku_id"],
                        s["sku_name"],
                        s["category"],
                        s["supplier"],
                        s["list_price_brl"],
                        s["unit_cost_brl"],
                        gm_pct,
                        s["lead_time_days"],
                        s["current_stock"],
                    )
                )
            _bulk_load(self.con, "dim_skus", sku_rows)

            # Bronze table: 90 days x 12 SKUs x 5 regions = 5,400 rows
            self.con.execute(
                """
                CREATE TABLE raw_pos_stream (
                    event_id VARCHAR,
                    sale_date DATE,
                    sku_id VARCHAR,
                    region VARCHAR,
                    channel VARCHAR,
                    units_sold INTEGER,
                    unit_price_brl DOUBLE,
                    discount_pct DOUBLE,
                    ingested_at TIMESTAMP
                );
                """
            )
            rng = random.Random(20261220)
            end_day = date(2026, 12, 20)
            pos_rows = []
            ev_seq = 1
            for day_offset in range(89, -1, -1):
                d = end_day - timedelta(days=day_offset)
                wd = d.weekday()  # 0=Mon .. 6=Sun
                dow_factor = [0.86, 0.89, 0.94, 0.98, 1.18, 1.29, 1.16][wd]
                recency_idx = (90 - day_offset) / 90.0  # 0..1
                is_last_14 = day_offset < 14
                for s in SKU_CATALOG:
                    trend = 1.0 + (0.16 * recency_idx if s["sku_id"] in {"SKU-101", "SKU-104", "SKU-108"} else 0.04 * recency_idx)
                    surge = s["surge_mult"] if is_last_14 else 1.0
                    for region, weight in REGION_WEIGHTS.items():
                        region_surge = 1.18 if (is_last_14 and s["sku_id"] == "SKU-101" and region in {"Sudeste - SP", "Nordeste"}) else 1.0
                        expected = s["base_daily_units"] * weight * dow_factor * trend * surge * region_surge
                        noise = rng.uniform(0.88, 1.12)
                        units = max(1, int(round(expected * noise)))
                        disc = round(rng.choice([0.0, 0.0, 0.0, 0.05, 0.08]), 2)
                        channel = "App / Web" if rng.random() < 0.56 else "Physical Store"
                        pos_rows.append(
                            (
                                f"POS-{ev_seq:06d}",
                                d,
                                s["sku_id"],
                                region,
                                channel,
                                units,
                                s["list_price_brl"],
                                disc,
                                datetime(d.year, d.month, d.day, 18, 0, 0),
                            )
                        )
                        ev_seq += 1

            _bulk_load(self.con, "raw_pos_stream", pos_rows)

            self.con.execute(
                """
                CREATE TABLE customer_reviews_raw (
                    review_id VARCHAR,
                    sku_id VARCHAR,
                    region VARCHAR,
                    source_channel VARCHAR,
                    review_text VARCHAR,
                    ai_sentiment_score DOUBLE,
                    ai_sentiment_label VARCHAR,
                    ai_category VARCHAR,
                    ai_summary VARCHAR,
                    ai_entity_issue VARCHAR,
                    created_at TIMESTAMP
                );
                """
            )
            rev_rows = []
            base_ts = datetime(2026, 12, 20, 14, 0, 0)
            for idx, r in enumerate(SEEDED_REVIEWS):
                rev_rows.append((*r, base_ts - timedelta(hours=idx * 3)))
            _bulk_load(self.con, "customer_reviews_raw", rev_rows)

            self.con.execute(
                """
                CREATE TABLE dynamic_table_runs (
                    run_id VARCHAR,
                    trigger_source VARCHAR,
                    bronze_rows_delta INTEGER,
                    silver_refresh_ms DOUBLE,
                    gold_refresh_ms DOUBLE,
                    target_lag_sec INTEGER,
                    status VARCHAR,
                    executed_at TIMESTAMP
                );
                """
            )

            self._refresh_dynamic_tables(trigger_source="Initial Snowpipe Bootstrap", bronze_delta=len(pos_rows))
            self._query_cache.clear()
            self.cache_version = 1
            self.total_credits_used = 0.0
            self.total_credits_saved = 0.0

            self.con.execute("SET enable_external_access = false;")
    def _refresh_dynamic_tables(self, trigger_source: str, bronze_delta: int) -> dict[str, Any]:
        """Materialize Silver & Gold Declarative Dynamic Tables from Bronze stream."""
        t0 = time.perf_counter()
        self.con.execute(
            """
            CREATE OR REPLACE TABLE silver_omnichannel_sales AS
            SELECT
                r.event_id,
                r.sale_date,
                r.sku_id,
                k.sku_name,
                k.category,
                k.supplier,
                r.region,
                r.channel,
                r.units_sold,
                ROUND(r.units_sold * r.unit_price_brl * (1.0 - r.discount_pct), 2) AS net_revenue_brl,
                ROUND(r.units_sold * k.unit_cost_brl, 2) AS cogs_brl,
                ROUND(r.units_sold * (r.unit_price_brl * (1.0 - r.discount_pct) - k.unit_cost_brl), 2) AS gross_margin_brl,
                r.discount_pct,
                r.ingested_at
            FROM raw_pos_stream r
            JOIN dim_skus k ON r.sku_id = k.sku_id;
            """
        )
        silver_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        t1 = time.perf_counter()
        self.con.execute(
            """
            CREATE OR REPLACE TABLE gold_sku_margin_radar AS
            WITH recent_14 AS (
                SELECT
                    sku_id,
                    SUM(units_sold) AS units_14d,
                    ROUND(SUM(units_sold) / 14.0, 2) AS avg_daily_units_14d,
                    ROUND(SUM(net_revenue_brl), 2) AS revenue_14d_brl,
                    ROUND(SUM(gross_margin_brl), 2) AS margin_14d_brl
                FROM silver_omnichannel_sales
                WHERE sale_date > DATE '2026-12-06'
                GROUP BY sku_id
            ),
            prior_14 AS (
                SELECT
                    sku_id,
                    ROUND(SUM(units_sold) / 14.0, 2) AS prior_daily_units
                FROM silver_omnichannel_sales
                WHERE sale_date BETWEEN DATE '2026-11-23' AND DATE '2026-12-06'
                GROUP BY sku_id
            ),
            voc AS (
                SELECT
                    sku_id,
                    COUNT(*) AS review_count,
                    ROUND(AVG(ai_sentiment_score), 2) AS avg_sentiment,
                    SUM(CASE WHEN ai_sentiment_label = 'Negative' THEN 1 ELSE 0 END) AS negative_reviews
                FROM customer_reviews_raw
                GROUP BY sku_id
            )
            SELECT
                k.sku_id,
                k.sku_name,
                k.category,
                k.supplier,
                k.list_price_brl,
                k.unit_cost_brl,
                k.gross_margin_pct,
                k.lead_time_days,
                k.current_stock_units,
                COALESCE(r.avg_daily_units_14d, 1.0) AS daily_velocity_14d,
                ROUND(((COALESCE(r.avg_daily_units_14d, 1.0) - COALESCE(p.prior_daily_units, 1.0)) / NULLIF(p.prior_daily_units, 0)) * 100.0, 1) AS velocity_trend_pct,
                ROUND(k.current_stock_units / NULLIF(r.avg_daily_units_14d, 0), 1) AS days_of_supply,
                COALESCE(r.revenue_14d_brl, 0.0) AS revenue_14d_brl,
                COALESCE(r.margin_14d_brl, 0.0) AS margin_14d_brl,
                ROUND(
                    GREATEST(0.0, (COALESCE(r.avg_daily_units_14d, 0.0) * 14.0) - k.current_stock_units)
                    * (k.list_price_brl - k.unit_cost_brl),
                    2
                ) AS margin_at_risk_14d_brl,
                CASE
                    WHEN (k.current_stock_units / NULLIF(r.avg_daily_units_14d, 0)) < 3.5 THEN 'CRITICAL'
                    WHEN (k.current_stock_units / NULLIF(r.avg_daily_units_14d, 0)) < 6.0 THEN 'WARNING'
                    ELSE 'HEALTHY'
                END AS stockout_status,
                COALESCE(v.review_count, 0) AS review_count,
                COALESCE(v.avg_sentiment, 0.5) AS avg_sentiment,
                COALESCE(v.negative_reviews, 0) AS negative_reviews
            FROM dim_skus k
            LEFT JOIN recent_14 r ON k.sku_id = r.sku_id
            LEFT JOIN prior_14 p ON k.sku_id = p.sku_id
            LEFT JOIN voc v ON k.sku_id = v.sku_id
            ORDER BY margin_at_risk_14d_brl DESC, days_of_supply ASC;
            """
        )
        gold_ms = round((time.perf_counter() - t1) * 1000.0, 2)

        run_count = self.con.execute("SELECT COUNT(*) FROM dynamic_table_runs;").fetchone()[0] + 1
        run_id = f"DT-RUN-{run_count:03d}"
        self.con.execute(
            "INSERT INTO dynamic_table_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?);",
            (run_id, trigger_source, bronze_delta, silver_ms, gold_ms, 60, "SUCCEEDED", datetime.now()),
        )
        return {
            "run_id": run_id,
            "trigger_source": trigger_source,
            "bronze_rows_delta": bronze_delta,
            "silver_refresh_ms": silver_ms,
            "gold_refresh_ms": gold_ms,
            "target_lag_sec": 60,
        }

    def reset(self) -> dict[str, Any]:
        self._seed_database()
        return {"status": "reset_complete", "cache_version": self.cache_version}

    def _invalidate_cache(self) -> None:
        self._query_cache.clear()
        self.cache_version += 1

    def get_overview(self, region: str = "All Regions", warehouse: str = "Small") -> dict[str, Any]:
        if region not in ALLOWED_REGIONS:
            region = "All Regions"
        if warehouse not in WAREHOUSE_SIZES:
            warehouse = "Small"

        with self._lock:
            region_clause = "" if region == "All Regions" else "WHERE region = ?"
            params = [] if region == "All Regions" else [region]

            # 14-day KPI summary
            kpi_sql = f"""
                SELECT
                    ROUND(SUM(net_revenue_brl), 2) AS gmv_14d,
                    ROUND(SUM(gross_margin_brl), 2) AS margin_14d,
                    SUM(units_sold) AS units_14d,
                    COUNT(*) AS pos_events_14d
                FROM silver_omnichannel_sales
                WHERE sale_date > DATE '2026-12-06'
                {"" if region == "All Regions" else "AND region = ?"}
            """
            gmv_14d, margin_14d, units_14d, pos_events_14d = self.con.execute(kpi_sql, params).fetchone()
            gm_pct = round((margin_14d / gmv_14d) * 100.0, 1) if gmv_14d else 0.0

            # Gold SKU Stockout Radar
            radar_rows = self.con.execute(
                """
                SELECT
                    sku_id, sku_name, category, supplier, list_price_brl,
                    gross_margin_pct, lead_time_days, current_stock_units,
                    daily_velocity_14d, velocity_trend_pct, days_of_supply,
                    revenue_14d_brl, margin_14d_brl, margin_at_risk_14d_brl,
                    stockout_status, review_count, avg_sentiment, negative_reviews
                FROM gold_sku_margin_radar
                ORDER BY margin_at_risk_14d_brl DESC, days_of_supply ASC;
                """
            ).fetchall()
            radar_cols = [
                "sku_id", "sku_name", "category", "supplier", "list_price_brl",
                "gross_margin_pct", "lead_time_days", "current_stock_units",
                "daily_velocity_14d", "velocity_trend_pct", "days_of_supply",
                "revenue_14d_brl", "margin_14d_brl", "margin_at_risk_14d_brl",
                "stockout_status", "review_count", "avg_sentiment", "negative_reviews",
            ]
            sku_radar = [dict(zip(radar_cols, row)) for row in radar_rows]

            # Attach real 14-day daily sales sparkline + top AISQL negative issue to every SKU
            spark_rows = self.con.execute(
                f"""
                SELECT sku_id, sale_date, SUM(units_sold) AS u
                FROM silver_omnichannel_sales
                WHERE sale_date > DATE '2026-12-06'
                {"" if region == "All Regions" else "AND region = ?"}
                GROUP BY sku_id, sale_date
                ORDER BY sku_id, sale_date ASC;
                """,
                params,
            ).fetchall()
            spark_map: dict[str, list[int]] = {}
            for sid, _dt, u in spark_rows:
                spark_map.setdefault(sid, []).append(int(u))

            issue_rows = self.con.execute(
                """
                SELECT sku_id, ai_category, ai_entity_issue, COUNT(*) AS cnt
                FROM customer_reviews_raw
                WHERE ai_sentiment_label = 'Negative'
                GROUP BY sku_id, ai_category, ai_entity_issue
                ORDER BY cnt DESC;
                """
            ).fetchall()
            issue_map: dict[str, dict[str, Any]] = {}
            for sid, cat, ent, cnt in issue_rows:
                if sid not in issue_map:
                    issue_map[sid] = {"category": cat, "entity": ent, "count": int(cnt)}

            for item in sku_radar:
                item["sparkline"] = spark_map.get(item["sku_id"], [10, 12, 11, 13, 14, 15, 14])
                item["top_issue"] = issue_map.get(item["sku_id"])

            total_margin_at_risk = round(sum(r["margin_at_risk_14d_brl"] for r in sku_radar), 2)
            critical_skus = sum(1 for r in sku_radar if r["stockout_status"] == "CRITICAL")
            warning_skus = sum(1 for r in sku_radar if r["stockout_status"] == "WARNING")

            # 14-day Daily GMV & Gross Margin Trend
            trend_sql = f"""
                SELECT
                    CAST(sale_date AS VARCHAR) AS sale_day,
                    ROUND(SUM(net_revenue_brl), 2) AS gmv_brl,
                    ROUND(SUM(gross_margin_brl), 2) AS margin_brl,
                    SUM(units_sold) AS units
                FROM silver_omnichannel_sales
                WHERE sale_date > DATE '2026-12-06'
                {"" if region == "All Regions" else "AND region = ?"}
                GROUP BY sale_date
                ORDER BY sale_date ASC;
            """
            daily_trend = [
                {"sale_day": r[0], "gmv_brl": r[1], "margin_brl": r[2], "units": r[3]}
                for r in self.con.execute(trend_sql, params).fetchall()
            ]

            # Category Margin Breakdown
            cat_sql = f"""
                SELECT
                    category,
                    ROUND(SUM(net_revenue_brl), 2) AS revenue_brl,
                    ROUND(SUM(gross_margin_brl), 2) AS margin_brl,
                    ROUND((SUM(gross_margin_brl) / NULLIF(SUM(net_revenue_brl), 0)) * 100.0, 1) AS margin_pct
                FROM silver_omnichannel_sales
                WHERE sale_date > DATE '2026-12-06'
                {"" if region == "All Regions" else "AND region = ?"}
                GROUP BY category
                ORDER BY margin_brl DESC;
            """
            categories = [
                {"category": r[0], "revenue_brl": r[1], "margin_brl": r[2], "margin_pct": r[3]}
                for r in self.con.execute(cat_sql, params).fetchall()
            ]

            # Cortex AISQL VoC Aggregates & Recent Reviews
            voc_summary_rows = self.con.execute(
                f"""
                SELECT
                    ai_category,
                    COUNT(*) AS ticket_count,
                    ROUND(AVG(ai_sentiment_score), 2) AS avg_sentiment,
                    SUM(CASE WHEN ai_sentiment_label = 'Negative' THEN 1 ELSE 0 END) AS neg_count
                FROM customer_reviews_raw
                {region_clause}
                GROUP BY ai_category
                ORDER BY ticket_count DESC;
                """,
                params,
            ).fetchall()
            voc_categories = [
                {"category": r[0], "count": r[1], "avg_sentiment": r[2], "neg_count": r[3]}
                for r in voc_summary_rows
            ]

            reviews_rows = self.con.execute(
                f"""
                SELECT
                    r.review_id, r.sku_id, k.sku_name, r.region, r.source_channel,
                    r.review_text, r.ai_sentiment_score, r.ai_sentiment_label,
                    r.ai_category, r.ai_summary, r.ai_entity_issue,
                    CAST(r.created_at AS VARCHAR) AS created_at
                FROM customer_reviews_raw r
                JOIN dim_skus k ON r.sku_id = k.sku_id
                {"" if region == "All Regions" else "WHERE r.region = ?"}
                ORDER BY r.created_at DESC
                LIMIT 16;
                """,
                params,
            ).fetchall()
            rev_cols = [
                "review_id", "sku_id", "sku_name", "region", "source_channel",
                "review_text", "ai_sentiment_score", "ai_sentiment_label",
                "ai_category", "ai_summary", "ai_entity_issue", "created_at",
            ]
            recent_reviews = [dict(zip(rev_cols, row)) for row in reviews_rows]

            # Dynamic Tables Lineage Metrics
            bronze_cnt = self.con.execute("SELECT COUNT(*) FROM raw_pos_stream;").fetchone()[0]
            silver_cnt = self.con.execute("SELECT COUNT(*) FROM silver_omnichannel_sales;").fetchone()[0]
            gold_cnt = self.con.execute("SELECT COUNT(*) FROM gold_sku_margin_radar;").fetchone()[0]
            runs_rows = self.con.execute(
                """
                SELECT run_id, trigger_source, bronze_rows_delta, silver_refresh_ms,
                       gold_refresh_ms, target_lag_sec, status, CAST(executed_at AS VARCHAR)
                FROM dynamic_table_runs
                ORDER BY executed_at DESC
                LIMIT 8;
                """
            ).fetchall()
            dt_runs = [
                {
                    "run_id": r[0],
                    "trigger_source": r[1],
                    "bronze_rows_delta": r[2],
                    "silver_refresh_ms": r[3],
                    "gold_refresh_ms": r[4],
                    "target_lag_sec": r[5],
                    "status": r[6],
                    "executed_at": r[7][:19],
                }
                for r in runs_rows
            ]

            total_reviews = self.con.execute("SELECT COUNT(*) FROM customer_reviews_raw;").fetchone()[0]
            neg_reviews = self.con.execute("SELECT COUNT(*) FROM customer_reviews_raw WHERE ai_sentiment_label = 'Negative';").fetchone()[0]

            # Cross-modal alerts: SKUs with BOTH inventory stress (supply < 6d) AND negative VoC issues
            cross_modal_rows = self.con.execute(
                """
                SELECT
                    g.sku_id,
                    g.sku_name,
                    g.days_of_supply,
                    g.margin_at_risk_14d_brl,
                    g.stockout_status,
                    COUNT(r.review_id) AS neg_tickets,
                    ROUND(AVG(r.ai_sentiment_score), 2) AS avg_neg_sentiment,
                    ANY_VALUE(r.ai_category) AS top_voc_category,
                    ANY_VALUE(r.ai_entity_issue) AS top_root_cause
                FROM gold_sku_margin_radar g
                JOIN customer_reviews_raw r
                  ON g.sku_id = r.sku_id
                 AND r.ai_sentiment_label = 'Negative'
                WHERE g.days_of_supply < 6.5
                GROUP BY g.sku_id, g.sku_name, g.days_of_supply, g.margin_at_risk_14d_brl, g.stockout_status
                ORDER BY g.margin_at_risk_14d_brl DESC;
                """
            ).fetchall()
            cross_modal_alerts = [
                {
                    "sku_id": r[0],
                    "sku_name": r[1],
                    "days_of_supply": r[2],
                    "margin_at_risk_14d_brl": r[3],
                    "stockout_status": r[4],
                    "neg_tickets": r[5],
                    "avg_neg_sentiment": r[6],
                    "top_voc_category": r[7],
                    "top_root_cause": r[8],
                }
                for r in cross_modal_rows
            ]

            return {
                "region": region,
                "warehouse": warehouse,
                "warehouse_spec": WAREHOUSE_SIZES[warehouse],
                "kpis": {
                    "gmv_14d_brl": gmv_14d or 0.0,
                    "margin_14d_brl": margin_14d or 0.0,
                    "gross_margin_pct": gm_pct,
                    "units_14d": units_14d or 0,
                    "margin_at_risk_14d_brl": total_margin_at_risk,
                    "critical_skus": critical_skus,
                    "warning_skus": warning_skus,
                    "total_reviews": total_reviews,
                    "negative_review_pct": round((neg_reviews / max(total_reviews, 1)) * 100.0, 1),
                },
                "sku_radar": sku_radar,
                "cross_modal_alerts": cross_modal_alerts,
                "daily_trend": daily_trend,
                "categories": categories,
                "voc_categories": voc_categories,
                "recent_reviews": recent_reviews,
                "pipeline": {
                    "bronze_rows": bronze_cnt,
                    "silver_rows": silver_cnt,
                    "gold_rows": gold_cnt,
                    "target_lag_sec": 60,
                    "runs": dt_runs,
                },
                "telemetry": {
                    "cache_version": self.cache_version,
                    "credits_used": round(self.total_credits_used, 5),
                    "credits_saved": round(self.total_credits_saved, 5),
                },
            }

    def replenish_inventory(self, sku_id: str, transfer_units: int, source_dc: str = "CD Cajamar Hub") -> dict[str, Any]:
        """Execute live Express Inter-DC Inventory Replenishment & refresh Dynamic Tables."""
        with self._lock:
            sku = self.con.execute(
                "SELECT sku_id, sku_name, current_stock_units, list_price_brl, unit_cost_brl FROM dim_skus WHERE sku_id = ?;",
                [sku_id],
            ).fetchone()
            if not sku:
                raise ValueError(f"Unknown SKU: {sku_id}")
            transfer_units = max(20, min(int(transfer_units), 3500))
            before_gold = self.con.execute(
                "SELECT days_of_supply, margin_at_risk_14d_brl, stockout_status FROM gold_sku_margin_radar WHERE sku_id = ?;",
                [sku_id],
            ).fetchone()
            new_stock = int(sku[2]) + transfer_units
            self.con.execute(
                "UPDATE dim_skus SET current_stock_units = ? WHERE sku_id = ?;",
                [new_stock, sku_id],
            )
            run_meta = self._refresh_dynamic_tables(
                trigger_source=f"Express Inter-DC Transfer: +{transfer_units}u {sku_id} ({source_dc})",
                bronze_delta=0,
            )
            self._invalidate_cache()
            after_gold = self.con.execute(
                "SELECT days_of_supply, margin_at_risk_14d_brl, stockout_status FROM gold_sku_margin_radar WHERE sku_id = ?;",
                [sku_id],
            ).fetchone()
            margin_protected = round(max(0.0, float(before_gold[1]) - float(after_gold[1])), 2)
            return {
                "status": "replenished",
                "sku_id": sku_id,
                "sku_name": sku[1],
                "source_dc": source_dc,
                "transfer_units": transfer_units,
                "previous_stock": int(sku[2]),
                "new_stock": new_stock,
                "before_status": before_gold[2],
                "after_status": after_gold[2],
                "before_days_of_supply": before_gold[0],
                "after_days_of_supply": after_gold[0],
                "margin_protected_brl": margin_protected,
                "dynamic_table_run": run_meta,
            }

    def ingest_pos_burst(
        self,
        sku_id: str,
        region: str,
        burst_units: int,
        channel: str = "App / Web",
        discount_pct: float = 0.05,
    ) -> dict[str, Any]:
        """Simulate Snowpipe Streaming burst -> Bronze insert -> Stock deduction -> Dynamic Table refresh."""
        with self._lock:
            sku = self.con.execute(
                "SELECT sku_id, sku_name, list_price_brl, current_stock_units FROM dim_skus WHERE sku_id = ?;",
                [sku_id],
            ).fetchone()
            if not sku:
                raise ValueError(f"Unknown SKU: {sku_id}")
            if region not in ALLOWED_REGIONS or region == "All Regions":
                region = "Sudeste - SP"
            burst_units = max(1, min(int(burst_units), 450))
            discount_pct = max(0.0, min(float(discount_pct), 0.35))

            ev_count = self.con.execute("SELECT COUNT(*) FROM raw_pos_stream;").fetchone()[0]
            # Split into 5 realistic streaming micro-batches
            batch_n = 5
            base_u = burst_units // batch_n
            rem_u = burst_units % batch_n
            now = datetime.now()
            rows = []
            for i in range(batch_n):
                u = base_u + (1 if i < rem_u else 0)
                if u <= 0:
                    continue
                ev_count += 1
                rows.append(
                    (
                        f"STRM-{ev_count:06d}",
                        date(2026, 12, 20),
                        sku_id,
                        region,
                        channel if channel in {"App / Web", "Physical Store"} else "App / Web",
                        u,
                        sku[2],
                        discount_pct,
                        now,
                    )
                )
            self.con.executemany(
                "INSERT INTO raw_pos_stream VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);",
                rows,
            )
            new_stock = max(0, int(sku[3]) - burst_units)
            self.con.execute(
                "UPDATE dim_skus SET current_stock_units = ? WHERE sku_id = ?;",
                [new_stock, sku_id],
            )
            run_meta = self._refresh_dynamic_tables(
                trigger_source=f"Snowpipe Burst: +{burst_units}u {sku_id} ({region})",
                bronze_delta=len(rows),
            )
            self._invalidate_cache()
            updated_sku = self.con.execute(
                "SELECT sku_id, sku_name, current_stock_units, daily_velocity_14d, days_of_supply, margin_at_risk_14d_brl, stockout_status FROM gold_sku_margin_radar WHERE sku_id = ?;",
                [sku_id],
            ).fetchone()
            return {
                "status": "stream_ingested",
                "events_written": len(rows),
                "units_ingested": burst_units,
                "sku_id": sku_id,
                "sku_name": sku[1],
                "region": region,
                "previous_stock": sku[3],
                "new_stock": new_stock,
                "dynamic_table_run": run_meta,
                "gold_snapshot": {
                    "sku_id": updated_sku[0],
                    "sku_name": updated_sku[1],
                    "current_stock_units": updated_sku[2],
                    "daily_velocity_14d": updated_sku[3],
                    "days_of_supply": updated_sku[4],
                    "margin_at_risk_14d_brl": updated_sku[5],
                    "stockout_status": updated_sku[6],
                },
            }

    def insert_enriched_review(
        self,
        sku_id: str,
        region: str,
        source_channel: str,
        review_text: str,
        aisql_result: dict[str, Any],
    ) -> dict[str, Any]:
        """Persist live Cortex AISQL enriched review into DuckDB and refresh Gold table."""
        with self._lock:
            valid_sku = self.con.execute("SELECT sku_id FROM dim_skus WHERE sku_id = ?;", [sku_id]).fetchone()
            if not valid_sku:
                sku_id = "SKU-104"
            if region not in ALLOWED_REGIONS or region == "All Regions":
                region = "Sudeste - SP"
            cnt = self.con.execute("SELECT COUNT(*) FROM customer_reviews_raw;").fetchone()[0] + 1
            rev_id = f"REV-{cnt:03d}"
            self.con.execute(
                "INSERT INTO customer_reviews_raw VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);",
                (
                    rev_id,
                    sku_id,
                    region,
                    source_channel if source_channel in {"App Review", "SAC Ticket", "Marketplace"} else "App Review",
                    review_text[:500],
                    float(aisql_result["sentiment_score"]),
                    str(aisql_result["sentiment_label"]),
                    str(aisql_result["category"]),
                    str(aisql_result["summary"])[:240],
                    str(aisql_result["entity_issue"])[:90],
                    datetime.now(),
                ),
            )
            self._refresh_dynamic_tables(trigger_source=f"Cortex AISQL VoC Insert ({rev_id})", bronze_delta=1)
            self._invalidate_cache()
            return {"review_id": rev_id, "sku_id": sku_id}

    def get_sku_history_for_ml(self, sku_id: str) -> dict[str, Any]:
        """Return 90-day daily units series + SKU economics directly from DuckDB."""
        with self._lock:
            meta = self.con.execute(
                """
                SELECT sku_id, sku_name, category, supplier, list_price_brl,
                       unit_cost_brl, gross_margin_pct, lead_time_days, current_stock_units
                FROM dim_skus
                WHERE sku_id = ?;
                """,
                [sku_id],
            ).fetchone()
            if not meta:
                raise ValueError(f"Unknown SKU: {sku_id}")

            rows = self.con.execute(
                """
                SELECT
                    CAST(sale_date AS VARCHAR) AS sale_day,
                    EXTRACT(ISODOW FROM sale_date) AS isodow,
                    SUM(units_sold) AS total_units,
                    ROUND(SUM(net_revenue_brl), 2) AS net_revenue_brl,
                    ROUND(SUM(gross_margin_brl), 2) AS gross_margin_brl
                FROM silver_omnichannel_sales
                WHERE sku_id = ?
                GROUP BY sale_date
                ORDER BY sale_date ASC;
                """,
                [sku_id],
            ).fetchall()
            return {
                "meta": {
                    "sku_id": meta[0],
                    "sku_name": meta[1],
                    "category": meta[2],
                    "supplier": meta[3],
                    "list_price_brl": meta[4],
                    "unit_cost_brl": meta[5],
                    "gross_margin_pct": meta[6],
                    "lead_time_days": meta[7],
                    "current_stock_units": meta[8],
                },
                "history": [
                    {
                        "sale_day": r[0],
                        "isodow": int(r[1]),
                        "units": int(r[2]),
                        "revenue_brl": float(r[3]),
                        "margin_brl": float(r[4]),
                    }
                    for r in rows
                ],
            }

    def execute_sql(
        self,
        sql: str,
        warehouse: str = "Small",
        use_cache: bool = True,
    ) -> dict[str, Any]:
        """Execute read-only SQL safely in DuckDB with Snowflake 24h Result Cache telemetry."""
        if warehouse not in WAREHOUSE_SIZES:
            warehouse = "Small"
        cleaned = (sql or "").strip().rstrip(";").strip()
        if not cleaned:
            raise ValueError("SQL query cannot be empty.")
        if ";" in cleaned:
            raise ValueError("Multi-statement SQL is blocked in the read-only sandbox.")
        if not re.match(r"^(SELECT|WITH)\b", cleaned, re.IGNORECASE):
            raise ValueError("Only read-only SELECT / WITH analytical queries are allowed.")
        if DISALLOWED_SQL_RE.search(cleaned):
            raise ValueError("Query blocked by Snowflake Governance Sandbox (DDL/DML/External File I/O forbidden).")

        cache_key = hashlib.sha256(f"v{self.cache_version}|{cleaned}".encode("utf-8")).hexdigest()
        spec = WAREHOUSE_SIZES[warehouse]

        with self._lock:
            if use_cache and cache_key in self._query_cache:
                cached = dict(self._query_cache[cache_key])
                saved_credits = round((spec["credits_per_hr"] / 3600.0) * 1.4, 5)
                self.total_credits_saved += saved_credits
                cached["cache_hit"] = True
                cached["execution_ms"] = 1.6
                cached["credits_consumed"] = 0.0
                cached["estimated_cost_usd"] = 0.0
                cached["warehouse_active"] = False
                cached["total_credits_saved"] = round(self.total_credits_saved, 5)
                return cached

            t0 = time.perf_counter()
            rel = self.con.execute(cleaned)
            cols = [d[0] for d in rel.description] if rel.description else []
            raw_rows = rel.fetchmany(200)
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0 * spec["speed_mult"] + 4.2, 2)

            rows = []
            for r in raw_rows:
                row_obj = {}
                for col_name, val in zip(cols, r):
                    if isinstance(val, (datetime, date)):
                        row_obj[col_name] = val.isoformat()
                    else:
                        row_obj[col_name] = val
                rows.append(row_obj)

            credits = round((spec["credits_per_hr"] / 3600.0) * max(1.0, elapsed_ms / 18.0), 5)
            cost_usd = round(credits * 3.0, 5)
            self.total_credits_used += credits

            result = {
                "columns": cols,
                "rows": rows,
                "row_count": len(rows),
                "execution_ms": elapsed_ms,
                "warehouse": warehouse,
                "cache_hit": False,
                "warehouse_active": True,
                "credits_consumed": credits,
                "estimated_cost_usd": cost_usd,
                "total_credits_used": round(self.total_credits_used, 5),
                "total_credits_saved": round(self.total_credits_saved, 5),
                "sql_executed": cleaned,
            }
            self._query_cache[cache_key] = dict(result)
            return result
