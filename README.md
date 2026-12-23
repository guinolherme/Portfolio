# Guilherme Lira - Interactive Solutions & AI Portfolio

A public, clickable portfolio of interactive enterprise pre-sales prototypes, executive decks, and reference architectures built to turn technical discovery into concrete proof-of-value.

> **Transparency note:** All prototypes in this repository were architected and built using an **AI-accelerated prototyping workflow** and operate exclusively on **100% synthetic datasets** (no customer data, no credentials, and no proprietary employer assets). The goal is to demonstrate executive storytelling, solution architecture framing, domain translation, and rapid POV execution.

---

**Live Demo Hub (Free Tier):** https://guilherme-lira-portfolio.onrender.com/ *(may take ~30s to wake up on first visit)*

## Featured Suite: Snowflake AI Data Cloud (3 Demos + 11-Slide Deck)

| Route | Project | Vertical (Synthetic Customer) | Core Capabilities |
| :--- | :--- | :--- | :--- |
| `/` | **Portfolio Hub** | Entry Point | Unified launcher linking all live apps and the PDF deck |
| `/pulse/` | **SnowPulse Intelligence** | Financial Services - Banco Meridiano S.A. | BACEN Res. 4.966 & LGPD credit desk, Cortex-style agent (CFO/CTO lens), Horizon-style RBAC & PII masking diff, read-only SQL lab, bonus *Snow on Snow* GTM Recruiting context pack |
| `/solis/` | **Solis Ops Ledger** | Omnichannel Retail - Grupo Solis Varejo | High-density margin & stockout ledger (18 stores), simulated POS streaming bursts (`Bronze -> Silver -> Gold`), walk-forward Holt-Winters forecast, replenishment P&L simulator, AISQL VoC signals |
| `/shield/` | **SnowShield Enclave** | Cross-Cloud Clean Room - AWS x GCP | Zero-egress dual-party collaboration, live `k-anonymity` redaction, cumulative Laplace differential privacy budget, 5-vector LGPD privacy firewall, multi-cloud TCO model |
| `/deck/` | **Executive Deck (11 Slides)** | Cross-Vertical Keynote | Interactive HTML deck (arrow keys, `G` grid) + [downloadable 11-slide PDF](snowflake-ai-data-cloud/deck/Snowflake_AI_Data_Cloud_Executive_Portfolio_Guilherme_Lira.pdf) |

### Visual Preview

| SnowPulse Intelligence (FSI) | Solis Ops Ledger (Retail) |
| :---: | :---: |
| ![SnowPulse Intelligence](docs/screenshots/demo1_main.png) | ![Solis Ops Ledger](docs/screenshots/demo2_ledger.png) |

| Solis ML Forecast & Margin Drawer | SnowShield Enclave (Clean Room) |
| :---: | :---: |
| ![Solis Ops Drawer](docs/screenshots/demo2_drawer.png) | ![SnowShield Enclave](docs/screenshots/demo3_topology.png) |

---

## Personal & Applied AI Prototypes (4 Static Clean-Room Apps)

All four apps below are pure static HTML/CSS/JS sandboxes served directly by `gateway.py` (zero extra backend processes, zero extra runtime dependencies, ~0 MB extra RAM, and zero API keys). Each explores a distinct domain concept using 100% original code, assets, and synthetic data.

| Route | Project | Domain (Synthetic) | Core Capabilities |
| :--- | :--- | :--- | :--- |
| `/psico/` | **PsicoGestao Sandbox** | Personal / HealthTech (PT-BR) | Hardened web sandbox of my personal clinical app; real browser Web Crypto API (`AES-GCM` 256-bit) with ephemeral in-memory key on synthetic notes, weekly schedule, SOAP helper, and light/dark mode |
| `/graph/` | **GraphGuard** | Knowledge Graphs - Helios Grid Logistics | W3C SHACL compliance explorer over a fictional solar grid logistics graph, toggleable Turtle shapes, interactive SVG topology, 1-click remediations, and JSON-LD validation report |
| `/briefings/` | **BriefingOps** | Executive Ops - Fictional B2B SaaS | 4-stage Kanban (`Discovery -> Prep -> Ready -> Delivered`), clickable 4-asset readiness checklists, synced speaker confirmation matrix, CSAT/hours KPIs, and JSON Context Pack generator |
| `/atelier/` | **Atelier Lens** | Retail Clienteling - Atelier Lumina | Editorial lookbook with original synthetic studio imagery, deterministic style curator, interactive Total Look basket with colorway swaps, copyable clienteling notes, and ticket uplift simulator |

### Visual Preview

| PsicoGestao Sandbox (HealthTech) | GraphGuard (W3C SHACL) |
| :---: | :---: |
| ![PsicoGestao Sandbox](docs/screenshots/app_psico.png) | ![GraphGuard](docs/screenshots/app_graph.png) |

| BriefingOps (Executive Ops) | Atelier Lens (Retail Styling) |
| :---: | :---: |
| ![BriefingOps](docs/screenshots/app_briefings.png) | ![Atelier Lens](docs/screenshots/app_atelier.png) |

---

## Architecture Overview

A single Python gateway (`gateway.py`) supervises all 4 local apps on internal `127.0.0.1` ports and routes traffic through a strict path-prefix allow-list, rate limiter, and OWASP security headers:

```text
Browser (HTTPS / HTTP)
  |
  v
gateway.py (single port: 8080 local | $PORT on Render | 7860 on HF Spaces)
  |-- /            -> hub/ (static HTML/CSS launcher)
  |-- /pulse/*     -> 127.0.0.1:18795  snowflake-demo          (DuckDB 1.5.2 + Python BFF)
  |-- /solis/*     -> 127.0.0.1:18796  snowflake-demo-retail   (DuckDB 1.5.2 + Holt-Winters ML)
  |-- /shield/*    -> 127.0.0.1:18797  snowflake-demo-cleanroom(DuckDB 1.5.2 + Laplace DP & Firewall)
  |-- /deck/*      -> 127.0.0.1:18798  deck                    (11-slide HTML keynote + PDF)
  |-- /psico/*     -> apps/psico/      (static HTML/CSS/JS, Web Crypto AES-GCM 256-bit)
  |-- /graph/*     -> apps/graph/      (static HTML/CSS/JS, W3C SHACL validator)
  |-- /briefings/* -> apps/briefings/  (static HTML/CSS/JS, executive Kanban & Context Pack)
  |-- /atelier/*   -> apps/atelier/    (static HTML/CSS/JS, lookbook & ROI simulator)
  `-- /healthz     -> JSON health probe
```

- **Zero API keys required:** Every demo ships with a deterministic backend engine (real in-memory DuckDB 1.5.2 SQL, Python math, forecasting, RBAC masking, and privacy firewall) so visitors can click every workflow safely with no external key configured.
- **Optional live LLM mode:** Set `GEMINI_API_KEY` as a server-side environment variable if you want live generative LLM calls for the agent/AISQL text boxes.
- **Companion Snowsight reference files:** Each demo includes a `snowflake_sql_pack/` folder (12 files total across the suite) with reference setup SQL, semantic model YAML, Streamlit-in-Snowflake, and Native App manifest examples.

---

## Run Locally (1 Command)

Requires **Python 3.11+**. Only two runtime dependencies: `duckdb==1.5.2` and `httpx==0.28.1`.

```bash
git clone https://github.com/guinolherme/Portfolio.git
cd Portfolio
chmod +x run.sh
./run.sh
```

Then open **http://127.0.0.1:8080/**.

*(Or run inside a virtual environment: `python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && python3 gateway.py`.)*

---

## Deploy Free (1-Click Options)

### Option 1 - Render.com (Recommended, no iframe)
1. Sign in to [Render](https://render.com) with GitHub.
2. Click **New + -> Blueprint** (or **Web Service**) and select `guinolherme/Portfolio`.
3. Render automatically reads `render.yaml` (`Docker`, free plan, `/healthz` check, `BIND_HOST=0.0.0.0`).
4. Leave `GEMINI_API_KEY` unset for the safe deterministic sandbox. *(Note: Render's free tier spins down after ~15 min idle and wakes in ~30-50s.)*

### Option 2 - Hugging Face Spaces (Docker)
1. Create a new **Docker (Blank)** Space on [Hugging Face](https://huggingface.co/new-space).
2. Connect/mirror this repository (the `Dockerfile` already exposes port `7860`).
3. Add the Space variable `ALLOW_HF_IFRAME=1` so the gateway allows embedding solely from `huggingface.co` and `*.hf.space`.

---

## Repository Layout

```text
Portfolio/
|-- gateway.py                  # Unified reverse proxy, rate limiter & process supervisor
|-- Dockerfile                  # Non-root Python 3.12 container (Render & HF Spaces ready)
|-- render.yaml                 # Render free-tier Blueprint
|-- requirements.txt            # duckdb==1.5.2, httpx==0.28.1
|-- run.sh                      # One-command local launcher
|-- hub/                        # Landing page HTML/CSS (strict CSP, zero inline scripts)
|-- apps/                       # 4 static clean-room prototypes (strict CSP, zero backend)
|   |-- psico/                  # PsicoGestao Sandbox (Web Crypto AES-GCM)
|   |-- graph/                  # GraphGuard (W3C SHACL Explorer)
|   |-- briefings/              # BriefingOps (Executive Program Console)
|   `-- atelier/                # Atelier Lens (Retail Lookbook Studio)
|-- docs/screenshots/           # Preview screenshots
`-- snowflake-ai-data-cloud/
    |-- snowflake-demo/         # SnowPulse Intelligence (FSI)
    |-- snowflake-demo-retail/  # Solis Ops Ledger (Retail)
    |-- snowflake-demo-cleanroom/# SnowShield Enclave (Clean Room)
    `-- deck/                   # 11-slide HTML deck + external PDF
```

---

## Contact

- **LinkedIn:** https://www.linkedin.com/in/guilherme-a-lira/
- **GitHub:** https://github.com/guinolherme
