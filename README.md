# FlavorCraft — Personal Recipe Recommender & Culinary Planner

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-Local-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-33%20Passing-22C55E?style=flat-square)

**FlavorCraft** is a local-first recipe recommendation engine and culinary planner built with a **React + Vite** frontend, a **FastAPI** REST backend, **SQLite** persistence, and a **scikit-learn** hybrid ranking pipeline.

It matches ingredients currently in your pantry against **5,132+ real public recipes** from **Food.com** and **Indian Food 101**, extracts real nutrition macros, enforces strict dietary and allergen boundaries, and learns your personal taste profile from star ratings, saved favorites, and cooking history.

---

## Key Capabilities

### Intelligent Pantry Matching & Discovery
- **1-Click Missing-to-Available Sync**: Click any missing ingredient chip on a recipe card or detail modal to move it directly into your pantry, optimistically recalibrating match percentages on the spot.
- **Live Ingredient Autocomplete**: Instant suggestions powered by normalized dataset ingredients on both recipe search (`/` shortcut) and pantry entry.
- **Strict Diet & Word-Boundary Allergy Safety**: Enforces Vegetarian, Vegan, and Non-Vegetarian constraints along with word-boundary allergen exclusions (e.g., excluding `egg` never blocks `eggplant`).
- **Culinary Synonym Awareness**: Automatically resolves regional ingredient synonyms (`cilantro` / `coriander`, `curd` / `yogurt`, `scallion` / `green onion`, `aubergine` / `eggplant`).
- **Sort & Quick Filters**: Filter by *All*, *Ready Now (<=2 missing)*, or *Favorites*, and sort by *Best Match %*, *Fastest Prep*, *Fewest Missing*, or *Lowest Calories*.

### Kitchen & Meal Planning Workflow
- **Hands-Free Cook Mode**: Full-screen step-by-step view (`ArrowLeft` / `ArrowRight` navigation) with automatic step-duration detection, live countdown timer, and synthesized Web Audio completion chime.
- **Dynamic Serving Size Scaler**: Scales mixed fractions, simple fractions, and quantities cleanly across ingredients and nutritional macros.
- **Real Nutrition & Macro Distribution**: Extracts Food.com `% Daily Value` protein, fat, carbohydrate, and calorie metrics during ETL and renders segmented macro bars.
- **Zero-Waste Pantry & Grocery List**: Categorized inventory (*Produce*, *Dairy & Eggs*, *Spices*, *Grains*, *Staples*), expiration countdowns with *Use First* recipe boosting, 1-click *Move Bought to Pantry*, and WhatsApp / Markdown checklist export.
- **7-Day Balanced Meal Planner**: Generates Monday–Sunday lunch/dinner (or breakfast-inclusive) plans honoring weekday prep-time caps, clickable to open full recipes and print-ready (`@media print`).
- **Taste Diary & Analytics**: Interactive SVG cuisine donut chart, star rating distribution bars, top loved ingredients, and clickable cooking history logs.
- **Dual Visual Themes**: Switch seamlessly between *Blush Rose* and *Cozy Kitchen* themes, with responsive tablet/mobile layouts and `prefers-reduced-motion` support.

---

## Hybrid Recommendation Architecture

FlavorCraft ranks candidate recipes with a multi-signal weighted score:

$$S_{\text{final}} = w_1 S_{\text{pantry}} + w_2 S_{\text{taste}} + w_3 S_{\text{text}} + w_4 S_{\text{global}}$$

| Signal | Description |
| :--- | :--- |
| **$S_{\text{pantry}}$ (Pantry Coverage)** | Fraction of normalized recipe ingredients matched via exact/token-subset/synonym rules, penalized softly by missing item count and boosted for expiring *Use First* items. |
| **$S_{\text{taste}}$ (Personal Taste Centroid)** | Cosine similarity between candidate vectors and a weighted centroid built from your 1–5 star ratings, saved favorites, and cooking logs. |
| **$S_{\text{text}}$ (Content Similarity)** | Sparse TF-IDF bigram similarity (default) or cached `sentence-transformers` (`all-MiniLM-L6-v2`) dense semantic embeddings. |
| **$S_{\text{global}}$ (Empirical Bayesian Prior)** | Shrinks Food.com community ratings toward the global mean ($m = 10$) via $\frac{v}{v + m} R + \frac{m}{v + m} C$ to prevent small-sample bias. |
| **Recency Cooldown** | Applies a `0.85x` diversity multiplier to dishes logged as cooked within the past 5 days. |

---

## Project Structure

```text
recipe-recommender/
├── server.py                     # FastAPI REST API + static React asset server
├── data_prep.py                  # Automated Kaggle ETL (Food.com & Indian Food 101)
├── meal_planner.py               # 7-day meal planner & consolidated grocery generator
├── requirements.txt              # Lightweight production Python dependencies (Render-safe)
├── requirements-embeddings.txt   # Optional Sentence-Transformers / PyTorch dependencies
├── Dockerfile                    # Multi-stage Node 20 + Python 3.12 production container
├── render.yaml                   # Render Blueprint specification
├── build.sh                      # Native Python Render build script alternative
├── run_react_app.bat             # 1-click production launcher (Port 8000)
├── run_frontend_dev.bat          # 1-click Vite dev launcher with /api proxy (Port 5173)
│
├── db/
│   └── database.py               # SQLite CRUD layer (profile, pantry, ratings, favorites, plan)
│
├── models/
│   └── recommender.py            # Sparse TF-IDF / dense hybrid recommender engine
│
├── frontend/
│   ├── vite.config.js            # Vite build, LAN host, /api proxy & Vitest config
│   ├── package.json
│   └── src/
│       ├── api.js                # Environment-aware API base URL
│       ├── App.jsx               # Main 7-tab React application & state orchestration
│       ├── index.css             # Dual-theme design system, animations & responsive CSS
│       ├── utils/
│       │   └── nutrition.js      # Single-pass quantity scaler, real macros & chime audio
│       ├── components/
│       │   ├── CookModeModal.jsx
│       │   ├── CuisineDonutChart.jsx
│       │   ├── RecipeCard.jsx
│       │   ├── RecipeDetailModal.jsx
│       │   ├── RecipeSkeletonGrid.jsx
│       │   └── StarRating.jsx
│       └── __tests__/
│           └── App.test.jsx      # Vitest + React Testing Library unit tests
│
├── data/
│   ├── recipes.parquet           # Unified recipe dataset (5,132 recipes)
│   ├── recipes.csv               # CSV mirror for inspection
│   └── recommender.db            # Local SQLite database (auto-created, gitignored)
│
└── tests/                        # Pytest suite (data prep, DB, recommender, planner, API)
```

---

## Quick Start

### 1. Install Dependencies

**Backend (Python 3.10+):**
```bash
git clone https://github.com/archi-jain13/recipe_recommender.git
cd recipe_recommender
python -m pip install -r requirements.txt
```

**Frontend (Node.js 18+):**
```bash
cd frontend
npm install
npm run build
cd ..
```

### 2. Run the Application

**Production Mode (FastAPI serving compiled React UI):**
```bash
python server.py
```
Open `http://127.0.0.1:8000` in your browser (or your machine's local IP on port `8000` from a phone/tablet on the same Wi-Fi). On Windows, you can also double-click `run_react_app.bat`.

**Development Mode (Hot Module Reloading):**
Run `python server.py` in one terminal and `npm run dev` inside `frontend/` (or `run_frontend_dev.bat`) in a second terminal, then visit `http://localhost:5173`.

---

## Deploy on Render

FlavorCraft includes a multi-stage `Dockerfile` and `render.yaml` Blueprint configured for Render's **Free Tier** (lightweight sparse TF-IDF mode stays well under 512 MB RAM).

### Option A: One-Click Blueprint (`render.yaml`)
1. Push your repository to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com/), click **New + -> Blueprint** and select this repository.
3. Render reads `render.yaml`, builds the React frontend + Python FastAPI backend inside Docker, and verifies `/api/health`.

### Option B: Manual Web Service
- **Runtime**: `Docker` (recommended) or `Python 3`
- **Build Command** *(if using Python 3 runtime)*: `./build.sh`
- **Start Command**: `uvicorn server:app --host 0.0.0.0 --port $PORT`
- **Health Check Path**: `/api/health`
- **Optional Persistent SQLite**: If you attach a Render Persistent Disk at `/var/data`, set `FLAVORCRAFT_DB_PATH=/var/data/recommender.db` in Environment Variables so pantry items and favorites persist across redeploys.

---

## Rebuilding the Dataset from Kaggle (Optional)

The repository includes a pre-built 5,132-recipe sample (`data/recipes.parquet`). To regenerate or expand to the full ~230k Food.com dataset:

1. Create an API token at [kaggle.com/settings](https://www.kaggle.com/settings) and place `kaggle.json` in `~/.kaggle/kaggle.json` (`C:\Users\<YourUsername>\.kaggle\kaggle.json` on Windows).
2. Run the ETL pipeline:
   ```bash
   python data_prep.py --sample 5000   # omit --sample for full Food.com dataset
   ```

---

## Testing & Quality Checks

| Suite | Command | Scope |
| :--- | :--- | :--- |
| **Backend Tests** | `python -m pytest tests/ -v` | 29 tests covering ETL, SQLite CRUD, safety/allergy filters, scoring, meal planning & API endpoints |
| **Frontend Tests** | `cd frontend && npm test` | 4 Vitest + Testing Library tests covering macros, fraction scaling, chips & modal controls |
| **Frontend Lint** | `cd frontend && npm run lint` | `oxlint` static analysis across all React source files |
| **Frontend Build** | `cd frontend && npm run build` | Production Vite bundle verification |

---

## API Overview

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Render/container health check (`status`, `recipes_loaded`, `embedding_mode`) |
| `GET` / `POST` | `/api/profile` | Read or update dietary, cuisine, calorie, prep-time, allergy, theme & model settings |
| `POST` | `/api/recommend` | Run hybrid pantry + query recommendations |
| `GET` | `/api/for-you` | Personalized Taste Muse feed |
| `GET` | `/api/recipes/{recipe_id}` | Fetch single recipe details with live pantry match |
| `GET` / `POST` / `DELETE` | `/api/pantry` | Manage pantry items, categories, expirations & *Use First* flags |
| `GET` / `POST` / `DELETE` | `/api/shopping-list` | Manage grocery checklist and purchased items |
| `GET` / `POST` | `/api/meal-plan` | Generate, inspect, or export 7-day meal plans |
| `GET` / `POST` | `/api/favorites`, `/api/ratings`, `/api/cooking-history`, `/api/analytics` | Track user taste feedback and dashboard metrics |
