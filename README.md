# News Trading — Agentic Market News Monitor

Automated financial news monitoring and stock-impact analysis system. It polls Economic Times RSS feeds every 5 minutes, deduplicates articles in MongoDB, evaluates market impact using a two-stage Groq + LangChain Python agent, and sends email alerts for high-impact news.

## Architecture

- **Node.js / Express (`server.js`)**: Runs the HTTP server, schedules `monitorNews()` every 5 minutes via `node-cron`, and connects to MongoDB.
- **RSS Fetcher (`services/newsService.js`)**: Aggregates and deduplicates articles across 7 Economic Times RSS feeds (Top Stories, Markets, Stocks, Companies, Industry, Economy, Tech).
- **Monitor Pipeline (`services/monitorService.js`)**: Skips already-seen article URLs, invokes the Python agent for new articles, stores analysis in MongoDB (`models/Articles.js` with a **30-day TTL**), and triggers email alerts for high-impact stories.
- **AI Impact Agent (`Agent/agents.py`)**: Two-stage `langchain-groq` structured-output pipeline (Stage 1 headline triage → Stage 2 full-article impact analysis with automatic model fallback on rate limits).
- **Email Notifier (`services/emailService.js`)**: Sends formatted alerts via the Brevo HTTP API when `is_high_impact` is true.

## Prerequisites

- **Node.js** (v18+ recommended)
- **Python** (3.11+ / `Agent/.venv`)
- **MongoDB** (e.g., MongoDB Atlas)
- **Groq API Key**
- **Brevo API Key** (with a verified sender email)

## Environment Variables

Create a `.env` file in the project root (and/or `Agent/.env` for `GROQ_API_KEY` when running the agent standalone):

```env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<db>
GROQ_API_KEY=gsk_...
EMAIL_USER=your-verified-sender@gmail.com
BREVO_API_KEY=xkeysib-...
NOTIFY_EMAIL=recipient@gmail.com
```

## Local Setup

1. **Install Node.js dependencies**
   ```bash
   npm install
   ```

2. **Set up the Python environment**
   ```bash
   python -m venv Agent/.venv
   # Windows
   Agent/.venv\Scripts\pip install -r Agent/requirements.txt
   # Linux / macOS
   Agent/.venv/bin/pip install -r Agent/requirements.txt
   ```

3. **Run the server**
   ```bash
   npm start
   # or with auto-reload
   npm run dev
   ```

## Deploying on Render (No Docker)

1. Push this repository to GitHub (`.env`, `node_modules/`, and `.venv/` are excluded via `.gitignore`).
2. Create a new **Web Service** on [Render](https://render.com) connected to your GitHub repo with **Language: Node**.
3. Configure:
   - **Build Command**:
     ```bash
     npm install && python3 -m venv Agent/.venv && Agent/.venv/bin/pip install -r Agent/requirements.txt
     ```
   - **Start Command**:
     ```bash
     npm start
     ```
4. Add all environment variables (`MONGO_URI`, `GROQ_API_KEY`, `EMAIL_USER`, `BREVO_API_KEY`, `NOTIFY_EMAIL`) in Render's **Environment** tab.
