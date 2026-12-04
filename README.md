# 🌸 FlavorCraft — Personal Recipe Recommender

A production-quality, local recipe recommendation engine and culinary planner built with a **modern aesthetic React frontend**, a **FastAPI REST API**, local **SQLite** database, and **scikit-learn**.

FlavorCraft matches what is currently inside your pantry with authentic public recipes (Food.com & Indian Food 101), uses community Bayesian rating priors, and continuously learns your personalized taste profile through your ratings, favorites, and cooking history.

---

## 💅 Aesthetic "Girly-Coded" React UI

The application features a chic, modern interface:
- **Soft Pastel Rose & Rose Gold Palette**: Subtle gradients, blush cards, glassmorphic navigation.
- **Editorial Typography**: Styled with *Playfair Display* serif headings and clean *Plus Jakarta Sans* body text.
- **Micro-Interactions**: Hover lifts, smooth tab transitions, recipe cards with visual match percentages, dietary pills, and interactive pantry management.

---

## 🌟 Key Features

1. **Hands-Free "Cook Mode" & Audio Step Timers**:
   - Focus modal with extra-large typography for reading across your kitchen counter.
   - Automatically detects step durations (e.g. "simmer for 15 minutes") and launches a 1-click countdown timer with an audio chime when finished.
   - Interactive step progression with checkboxes and progress bar.

2. **Dynamic Serving Size Scaler**:
   - Stepper (`[-] 2 Servings [+]`) in recipe details and cook mode that dynamically recalibrates quantities in ingredients.

3. **Smart Ingredient Substitution Engine**:
   - Built-in culinary fallback guide for missing ingredients (e.g., buttermilk, paneer, cream, spices).

4. **Zero-Waste Pantry & Expiry Tracker**:
   - Track days left until expiration on pantry items with "Use First" priority flags that boost matching recipes.

5. **Multi-Theme Palate ("Blush Rose" & "Cozy Kitchen")**:
   - Switch effortlessly between signature Blush Rose and candlelit warm amber Cozy Kitchen.

6. **Instant Export & Printable Menus**:
   - 1-click WhatsApp share and formatted Markdown checklist copy for Notes/Tasks.
   - Print stylesheet for printing the 7-day meal plan directly to paper or PDF.

7. **Pantry-Based Recipe Matching**:
   - Enter what you have in your kitchen or load your stored pantry items.
   - Computes ingredient coverage ratio, matched ingredients (green chips), and missing items (red chips).
   - Strict filter for allergies or excluded ingredients configured in Settings.

8. **Hybrid Recommendation Engine**:
   - **Pantry Match Score ($S_{\text{pantry}}$)**: Overlap of pantry items with normalized recipe ingredients.
   - **Content Vector Similarity ($S_{\text{text}}$)**: Fast TF-IDF vectorizer (default) or dense semantic embeddings via `sentence-transformers` (`all-MiniLM-L6-v2`).
   - **Personal Taste Learning ($S_{\text{taste}}$)**: Automatically adapts to your preferences when you rate recipes (1-5 stars), bookmark favorites, or log cooked meals.
   - **Empirical Bayesian Prior ($S_{\text{global}}$)**: Smooths Food.com community ratings to prevent small-sample bias.
   - **Strict Dietary Enforcement**: Filter strictly for Vegetarian, Vegan, or Non-Vegetarian.
   - **Prep Time Caps**: Defaults to 30 minutes on weekdays.

3. **Weekly Meal Planner**:
   - Auto-generates a balanced 7-day lunch & dinner schedule.
   - Ensures cuisine diversity across the week.
   - 1-click button to consolidate missing ingredients for the whole week directly into your shopping list.

4. **Interactive Pantry & Grocery Management**:
   - Categorized inventory (Produce, Dairy, Spices, Staples, Grains).
   - 1-click starter packs for North Indian, South Indian, and Continental staples.
   - Interactive shopping checklist.

5. **Taste Analytics**:
   - Interactive donut chart of your top cuisines.
   - Rating distribution (1 to 5 stars).
   - Frequency analysis of your most-loved ingredients.
   - Complete cooking history tracking.

6. **100% Local & Private**:
   - Real datasets downloaded directly via `kagglehub` (Food.com 1.1M interactions + Indian Food 101).
   - Uses local SQLite (`recommender.db`).
   - No external APIs or cloud services required.

---

## 🏗️ Project Architecture

```
recipe-recommender/
│
├── server.py             # FastAPI REST backend & static React distributor
├── data_prep.py          # Data ETL: Kaggle downloader, cleaning, normalization
├── meal_planner.py       # 7-day meal planner generator
├── requirements.txt      # Python dependencies
│
├── run_react_app.bat     # 1-Click launcher for the React Web App (Port 8000)
├── run_frontend_dev.bat  # 1-Click launcher for Vite dev server (Port 5173)
│
├── frontend/             # Modern React Single Page Application (Vite + Tailwind/CSS)
│   ├── src/
│   │   ├── App.jsx       # Chic 6-tab React UI
│   │   ├── index.css     # Pastel rose & glassmorphic styling
│   │   └── main.jsx
│   ├── dist/             # Production-built static assets (served by server.py)
│   └── package.json
│
├── db/
│   ├── __init__.py
│   └── database.py       # SQLite interface (profiles, pantry, ratings, meal plan)
│
├── models/
│   ├── __init__.py
│   └── recommender.py    # Hybrid recommendation engine
│
├── data/
│   ├── recipes.parquet   # Unified cleaned recipe dataset
│   ├── recipes.csv       # CSV copy for easy inspection
│   └── recommender.db    # SQLite database (auto-created on first run)
│
└── tests/
    ├── test_database.py     # SQLite CRUD tests
    ├── test_data_prep.py    # Normalization & schema tests
    ├── test_recommender.py  # Recommendation algorithm tests
    ├── test_meal_planner.py # Meal planner & shopping list tests
    └── test_server.py       # FastAPI REST endpoints & logic tests
```

---

## 🚀 How to Run

Double-click `run_react_app.bat` or run:
```bash
python server.py
```
Then visit **`http://127.0.0.1:8000`** in your browser. The FastAPI server hosts both the REST API and the compiled React frontend!

---

## 🧪 Running Unit Tests

Run the complete test suite (23 tests):
```bash
python -m pytest tests/ -v
```

### 1. Installation

Clone or open the project folder in your terminal:

```bash
cd recipe-recommender
python -m pip install -r requirements.txt
```

### 2. Kaggle API Token Setup (for Full Food.com & Indian Food Datasets)

FlavorCraft comes pre-seeded with authentic public recipes so you can use it immediately. To download and parse the full Food.com (~230k recipes) and Indian Food datasets:

1. Create a free account at [kaggle.com](https://www.kaggle.com).
2. Go to **Account Settings** -> **API** section -> click **Create New Token**.
3. This downloads a file named `kaggle.json`.
4. Place `kaggle.json` in your user directory:
   - **Windows**: `C:\Users\<YourUsername>\.kaggle\kaggle.json`
   - **macOS / Linux**: `~/.kaggle/kaggle.json` (and run `chmod 600 ~/.kaggle/kaggle.json`)
5. Verify your setup:
   ```bash
   python data_prep.py --check-kaggle
   ```
6. Run the ETL pipeline to build the dataset:
   ```bash
   python data_prep.py --sample 5000   # or without --sample for full dataset
   ```

### 3. Launching the App

Start the FastAPI + React application:

```bash
python server.py
```

Open your browser at `http://127.0.0.1:8000`.

---

## 🧪 Running Unit Tests

Run the full pytest suite with:

```bash
python -m pytest tests/ -v
```

All tests for data preparation, normalization, SQLite persistence, hybrid scoring, and meal planning will execute and verify.

---

## 📐 How the Recommender Works (Plain English)

1. **Ingredient Normalization**:
   Raw text like `"2 cups chopped Tomatoes"` is stripped of quantities, units (`cups`), and prep adjectives (`chopped`) and singularized to `"tomato"`.

2. **Pantry Match ($S_{\text{pantry}}$)**:
   Measures the fraction of recipe ingredients available in your pantry. Missing ingredients incur a soft penalty so recipes with 0-1 missing items rank higher than those with 4+ missing.

3. **Personal Taste Learning ($S_{\text{taste}}$)**:
   Each recipe you rate, bookmark, or cook contributes to your personal user taste vector:
   - 5-star ratings and favorites provide positive directional pulls.
   - 1-2 star ratings provide negative pushes.
   The cosine similarity between your taste centroid and candidate recipes forms $S_{\text{taste}}$.

4. **Global Bayesian Prior ($S_{\text{global}}$)**:
   Calculates a smoothed rating so a recipe with 1 five-star rating does not unfairly outrank a recipe with 500 four-point-nine star ratings:
   $$\text{Rating}_{\text{smooth}} = \frac{v}{v + m} R + \frac{m}{v + m} C$$
   where $v$ is the rating count, $m=10$ is the prior weight, and $C \approx 4.5$ is the dataset mean.

5. **Final Hybrid Score**:
   $$S_{\text{final}} = w_1 S_{\text{pantry}} + w_2 S_{\text{taste}} + w_3 S_{\text{text}} + w_4 S_{\text{global}}$$
   When searching by pantry, ingredient coverage is weighted heavily ($w_1 = 0.45$); on the "For You" feed, your personal taste vector takes primary weight ($w_2 = 0.50$).
