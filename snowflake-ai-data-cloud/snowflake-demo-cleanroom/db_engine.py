"""
SnowShield Clean Room & Data Monetization - DuckDB 1.5.2 Dual-Schema Enclave Engine
Models two strictly isolated enterprise schemas across AWS sa-east-1 (Party A: Bank)
and GCP southamerica-east1 (Party B: Retail-Media) joined only on SHA-256 tokens
inside approved privacy-preserving templates. Zero raw PII ever leaves either party.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
import hashlib
import random
import threading
from typing import Any

import csv
import tempfile
import os
import io
import re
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



REGIONS = ["Sudeste - SP", "Sudeste - RJ/MG", "Sul", "Nordeste", "Centro-Oeste"]
CREDIT_TIERS = ["Black / Private", "Platinum", "Gold", "Standard"]
CHANNELS = [
    ("Connected TV", 460000.0, 0.31),
    ("App Native Feed", 340000.0, 0.27),
    ("Sponsored Search", 290000.0, 0.22),
    ("In-Store Digital OOH", 195000.0, 0.16),
    ("Influencer Micro-Pod", 42000.0, 0.04),  # Deliberately small niche cohort (< 60 overlaps) to demonstrate k-anonymity suppression!
]


def _sha256_token(seed_str: str) -> str:
    return hashlib.sha256(seed_str.encode("utf-8")).hexdigest()[:32]


class CleanRoomEnclaveEngine:
    """Thread-safe DuckDB 1.5.2 dual-party Clean Room engine with immutable audit ledger."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.con = duckdb.connect(database=":memory:", config=_DUCKDB_CONFIG)
        self.max_privacy_budget = 10.0
        self.privacy_budget_remaining = 10.0
        self.queries_allowed = 0
        self.queries_blocked = 0
        self._seed_enclave()

    def _seed_enclave(self) -> None:
        with self._lock:
            try:
                self.con.close()
            except Exception:
                pass
            self.con = duckdb.connect(database=":memory:", config=_DUCKDB_CONFIG)
            self.con.execute("DROP SCHEMA IF EXISTS party_a_bank CASCADE;")
            self.con.execute("DROP SCHEMA IF EXISTS party_b_retail CASCADE;")
            self.con.execute("DROP TABLE IF EXISTS enclave_audit_log;")

            self.con.execute("CREATE SCHEMA party_a_bank;")
            self.con.execute("CREATE SCHEMA party_b_retail;")

            self.con.execute(
                """
                CREATE TABLE party_a_bank.cardholders (
                    token_id VARCHAR,
                    cpf_sha256 VARCHAR,
                    credit_tier VARCHAR,
                    region VARCHAR,
                    age_band VARCHAR,
                    card_product VARCHAR,
                    annual_spend_brl DOUBLE,
                    fraud_risk_score DOUBLE
                );
                """
            )
            self.con.execute(
                """
                CREATE TABLE party_a_bank.card_transactions (
                    tx_id VARCHAR,
                    cpf_sha256 VARCHAR,
                    merchant_category VARCHAR,
                    tx_amount_brl DOUBLE,
                    tx_date DATE,
                    chargeback_flag INTEGER,
                    device_cluster_hash VARCHAR
                );
                """
            )
            self.con.execute(
                """
                CREATE TABLE party_b_retail.ad_impressions (
                    imp_id VARCHAR,
                    cpf_sha256 VARCHAR,
                    campaign_channel VARCHAR,
                    campaign_name VARCHAR,
                    ad_cost_brl DOUBLE,
                    region VARCHAR,
                    impression_date DATE
                );
                """
            )
            self.con.execute(
                """
                CREATE TABLE party_b_retail.checkout_events (
                    order_id VARCHAR,
                    cpf_sha256 VARCHAR,
                    order_value_brl DOUBLE,
                    device_cluster_hash VARCHAR,
                    region VARCHAR,
                    order_date DATE,
                    return_abuse_flag INTEGER
                );
                """
            )
            self.con.execute(
                """
                CREATE TABLE enclave_audit_log (
                    audit_id VARCHAR,
                    timestamp_utc VARCHAR,
                    actor VARCHAR,
                    operation VARCHAR,
                    verdict VARCHAR,
                    policy_rule VARCHAR,
                    epsilon_spent DOUBLE,
                    detail VARCHAR
                );
                """
            )

            rng = random.Random(20261221)

            # Shared hashed universe: 1,700 shared identities + 2,300 Bank-only + 2,300 Retail-only
            shared_hashes = [_sha256_token(f"SOLIS-MERIDIANO-SHARED-{i}") for i in range(1700)]
            bank_only_hashes = [_sha256_token(f"BANK-ONLY-{i}") for i in range(2300)]
            retail_only_hashes = [_sha256_token(f"RETAIL-ONLY-{i}") for i in range(2300)]

            bank_universe = shared_hashes + bank_only_hashes
            retail_universe = shared_hashes + retail_only_hashes

            # Assign consistent region per shared identity
            shared_region: dict[str, str] = {}
            for h in shared_hashes:
                shared_region[h] = rng.choices(REGIONS, weights=[0.35, 0.22, 0.17, 0.16, 0.10], k=1)[0]

            # Seed Party A: Banco Meridiano (AWS sa-east-1)
            cardholder_rows = []
            tx_rows = []
            tx_seq = 1
            base_day = date(2026, 11, 1)

            # 120 shared fraud-ring device clusters affecting first 240 shared users
            fraud_devices = [_sha256_token(f"FRAUD-DEV-CLUSTER-{i}") for i in range(45)]

            for idx, h in enumerate(bank_universe):
                reg = shared_region.get(h) or rng.choices(REGIONS, weights=[0.34, 0.22, 0.18, 0.16, 0.10], k=1)[0]
                tier = rng.choices(CREDIT_TIERS, weights=[0.11, 0.24, 0.35, 0.30], k=1)[0]
                age_band = rng.choice(["25-34", "35-44", "45-54", "55+"])
                product = {
                    "Black / Private": "Meridiano Infinite",
                    "Platinum": "Meridiano Platinum",
                    "Gold": "Meridiano Gold",
                    "Standard": "Meridiano Classic",
                }[tier]
                spend_base = {"Black / Private": 148000, "Platinum": 64000, "Gold": 31000, "Standard": 14500}[tier]
                annual_spend = round(spend_base * rng.uniform(0.75, 1.35), 2)

                is_ring = idx < 220  # Inside shared_hashes!
                fraud_score = round(rng.uniform(0.72, 0.97), 2) if is_ring else round(rng.uniform(0.03, 0.34), 2)

                cardholder_rows.append(
                    (f"BNK-{idx+1:05d}", h, tier, reg, age_band, product, annual_spend, fraud_score)
                )

                # 2 transactions per cardholder (3 for shared high-activity)
                n_tx = 3 if idx < 1700 else 2
                for _ in range(n_tx):
                    d = base_day + timedelta(days=rng.randint(0, 48))
                    amt = round(rng.uniform(190.0, 1450.0) * (1.8 if tier == "Black / Private" else 1.0), 2)
                    cb_flag = 1 if (is_ring and rng.random() < 0.72) else (1 if rng.random() < 0.015 else 0)
                    dev_hash = fraud_devices[idx % len(fraud_devices)] if is_ring else _sha256_token(f"CLEAN-DEV-{idx}")
                    tx_rows.append(
                        (
                            f"TX-{tx_seq:06d}",
                            h,
                            rng.choice(["Omnichannel Retail", "Electronics", "Home & Living", "Travel", "Marketplace"]),
                            amt,
                            d,
                            cb_flag,
                            dev_hash,
                        )
                    )
                    tx_seq += 1

            _bulk_load(self.con, "party_a_bank.cardholders", cardholder_rows)
            _bulk_load(self.con, "party_a_bank.card_transactions", tx_rows)

            # Seed Party B: Rede Atlantico Commerce (GCP southamerica-east1)
            imp_rows = []
            order_rows = []
            imp_seq = 1
            ord_seq = 1

            # Ensure exact distinct channel cohorts on shared hashes:
            # Connected TV (~520), App Native (~450), Sponsored Search (~390), In-Store OOH (~305), Influencer Micro-Pod (~35 -> triggers k-anonymity!)
            channel_alloc = (
                [("Connected TV", "Q4 Prime CTV Reach", 215.0)] * 520
                + [("App Native Feed", "Solis App Hero Banner", 165.0)] * 450
                + [("Sponsored Search", "High-Intent Checkout Keywords", 140.0)] * 390
                + [("In-Store Digital OOH", "Flagship Mall Totem", 125.0)] * 305
                + [("Influencer Micro-Pod", "Niche Creator Audio Pod", 95.0)] * 35
            )

            for idx, h in enumerate(retail_universe):
                reg = shared_region.get(h) or rng.choices(REGIONS, weights=[0.34, 0.22, 0.17, 0.17, 0.10], k=1)[0]
                if idx < len(channel_alloc):
                    ch_name, camp_name, cpm_cost = channel_alloc[idx]
                else:
                    ch_name, camp_name, cpm_cost = rng.choice(
                        [
                            ("Connected TV", "Q4 Prime CTV Reach", 215.0),
                            ("App Native Feed", "Solis App Hero Banner", 165.0),
                            ("Sponsored Search", "High-Intent Checkout Keywords", 140.0),
                            ("In-Store Digital OOH", "Flagship Mall Totem", 125.0),
                        ]
                    )

                imp_date = base_day + timedelta(days=rng.randint(0, 40))
                imp_rows.append(
                    (
                        f"IMP-{imp_seq:06d}",
                        h,
                        ch_name,
                        camp_name,
                        round(cpm_cost * rng.uniform(0.85, 1.2), 2),
                        reg,
                        imp_date,
                    )
                )
                imp_seq += 1

                is_ring = idx < 220
                dev_hash = fraud_devices[idx % len(fraud_devices)] if is_ring else _sha256_token(f"RTL-DEV-{idx}")
                abuse_flag = 1 if (is_ring and rng.random() < 0.78) else (1 if rng.random() < 0.02 else 0)
                order_val = round(rng.uniform(280.0, 2650.0) * (1.28 if ch_name == "Connected TV" else 1.0), 2)
                order_rows.append(
                    (
                        f"ORD-{ord_seq:06d}",
                        h,
                        order_val,
                        dev_hash,
                        reg,
                        imp_date + timedelta(days=rng.randint(1, 8)),
                        abuse_flag,
                    )
                )
                ord_seq += 1

            _bulk_load(self.con, "party_b_retail.ad_impressions", imp_rows)
            _bulk_load(self.con, "party_b_retail.checkout_events", order_rows)

            self.privacy_budget_remaining = self.max_privacy_budget
            self.queries_allowed = 0
            self.queries_blocked = 0
            self.log_audit(
                actor="ENCLAVE_SYSTEM",
                operation="CLEAN_ROOM_INIT",
                verdict="ALLOWED",
                policy_rule="ZERO_COPY_CROSS_CLOUD_MOUNT",
                epsilon_spent=0.0,
                detail="Mounted party_a_bank (AWS sa-east-1) & party_b_retail (GCP southamerica-east1) with LGPD Join + Aggregation Policies active.",
            )

            self.con.execute("SET enable_external_access = false;")

    def reset(self) -> dict[str, Any]:
        self._seed_enclave()
        return {"status": "reset_complete", "privacy_budget_remaining": self.privacy_budget_remaining}

    def log_audit(
        self,
        actor: str,
        operation: str,
        verdict: str,
        policy_rule: str,
        epsilon_spent: float,
        detail: str,
    ) -> None:
        with self._lock:
            cnt = self.con.execute("SELECT COUNT(*) FROM enclave_audit_log;").fetchone()[0] + 1
            audit_id = f"AUD-{cnt:04d}"
            ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            self.con.execute(
                "INSERT INTO enclave_audit_log VALUES (?, ?, ?, ?, ?, ?, ?, ?);",
                (audit_id, ts, actor, operation, verdict, policy_rule, round(float(epsilon_spent), 3), detail[:260]),
            )

    def get_enclave_metadata(self) -> dict[str, Any]:
        with self._lock:
            a_cards = self.con.execute("SELECT COUNT(*) FROM party_a_bank.cardholders;").fetchone()[0]
            a_tx = self.con.execute("SELECT COUNT(*) FROM party_a_bank.card_transactions;").fetchone()[0]
            b_imp = self.con.execute("SELECT COUNT(*) FROM party_b_retail.ad_impressions;").fetchone()[0]
            b_ord = self.con.execute("SELECT COUNT(*) FROM party_b_retail.checkout_events;").fetchone()[0]
            overlap_cnt = self.con.execute(
                """
                SELECT COUNT(DISTINCT a.cpf_sha256)
                FROM party_a_bank.cardholders a
                JOIN party_b_retail.ad_impressions b ON a.cpf_sha256 = b.cpf_sha256;
                """
            ).fetchone()[0]
            audit_rows = self.con.execute(
                """
                SELECT audit_id, timestamp_utc, actor, operation, verdict, policy_rule, epsilon_spent, detail
                FROM enclave_audit_log
                ORDER BY audit_id DESC
                LIMIT 14;
                """
            ).fetchall()
            audit_cols = ["audit_id", "timestamp_utc", "actor", "operation", "verdict", "policy_rule", "epsilon_spent", "detail"]
            return {
                "party_a": {
                    "name": "Banco Meridiano S.A.",
                    "role": "Data Provider",
                    "cloud": "AWS sa-east-1 (Sao Paulo)",
                    "schema": "party_a_bank",
                    "cardholders": a_cards,
                    "transactions": a_tx,
                    "raw_pii_exposed": 0,
                },
                "party_b": {
                    "name": "Rede Atlantico Commerce",
                    "role": "Data Consumer / Retail Media",
                    "cloud": "GCP southamerica-east1",
                    "schema": "party_b_retail",
                    "ad_impressions": b_imp,
                    "checkout_events": b_ord,
                    "raw_pii_exposed": 0,
                },
                "enclave": {
                    "overlap_tokens": overlap_cnt,
                    "overlap_rate_pct": round((overlap_cnt / max(a_cards, 1)) * 100.0, 1),
                    "privacy_budget_max": self.max_privacy_budget,
                    "privacy_budget_remaining": round(self.privacy_budget_remaining, 2),
                    "queries_allowed": self.queries_allowed,
                    "queries_blocked": self.queries_blocked,
                    "cross_cloud_egress_gb": 0.0,
                },
                "audit_log": [dict(zip(audit_cols, r)) for r in audit_rows],
            }
