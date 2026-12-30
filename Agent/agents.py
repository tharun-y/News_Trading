import json
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from groq import RateLimitError
from langchain_groq import ChatGroq
from pydantic import BaseModel, Field

# Always load Agent/.env regardless of caller working directory
load_dotenv(dotenv_path=Path(__file__).with_name(".env"))

MODEL_FALLBACKS = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
]


def _invoke_with_fallback(schema: type[BaseModel], prompt: str) -> BaseModel:
    """Invoke Groq structured JSON output, falling back to backup models on 429 rate limits."""
    last_error: Exception | None = None

    for idx, model_name in enumerate(MODEL_FALLBACKS):
        try:
            llm = ChatGroq(model=model_name, temperature=0)
            structured_llm = llm.with_structured_output(schema, method="json_mode")
            return structured_llm.invoke(prompt)
        except RateLimitError as exc:
            last_error = exc
            if idx + 1 < len(MODEL_FALLBACKS):
                next_model = MODEL_FALLBACKS[idx + 1]
                print(
                    f"[Agent] Rate limit hit on {model_name}; switching to backup {next_model}.",
                    file=sys.stderr,
                    flush=True,
                )
            continue

    raise last_error if last_error else RuntimeError("All Groq fallback models failed.")


class _TextExtractor(HTMLParser):
    """Lightweight HTML-to-text extractor using Python's standard library."""

    SKIP_TAGS = {"script", "style", "noscript", "nav", "header", "footer", "aside"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._chunks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() in self.SKIP_TAGS:
            self._skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in self.SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            cleaned = " ".join(data.split())
            if cleaned:
                self._chunks.append(cleaned)

    def get_text(self) -> str:
        return "\n".join(self._chunks)


class HeadlineTriageResult(BaseModel):
    """Minimal Stage-1 triage output using only the article headline."""

    might_be_high_impact: bool = Field(
        description="True only if the headline could plausibly be high-impact stock-moving news."
    )


class ArticleImpactAnalysis(BaseModel):
    """Structured market-impact evaluation for a single news article."""

    is_high_impact: bool = Field(
        description="True ONLY if very high impact and likely to move stocks sharply up or down."
    )
    impact_level: Literal["HIGH", "MEDIUM", "LOW"] = Field(
        description="Estimated market impact level."
    )
    direction: Literal["POSITIVE", "NEGATIVE", "NEUTRAL"] = Field(
        description="Expected stock direction."
    )
    affected_entities: list[str] = Field(
        default_factory=list,
        description="Affected companies, banks, or sectors.",
    )
    catalyst_type: str = Field(
        description="Short catalyst label (e.g., 'Stake Acquisition', 'Bankruptcy', 'Routine')."
    )
    reasoning: str = Field(
        description="One concise sentence explaining the stock impact."
    )


def _fetch_text_from_url(url: str) -> str:
    """Fetch and extract readable text from a news article URL."""
    if not url or not url.startswith(("http://", "https://")):
        return ""

    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/125.0.0.0 Safari/537.36"
                )
            },
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw_html = resp.read().decode("utf-8", errors="ignore")

        parser = _TextExtractor()
        parser.feed(raw_html)
        return parser.get_text()[:3000]
    except Exception:
        return ""


def triage_headline(title: str) -> bool:
    """Stage 1: Send ONLY the headline to Groq (JSON mode) to screen out routine news cheaply."""
    if not title or not title.strip():
        return False

    prompt = (
        "You are an equity news filter. Based ONLY on this headline, could it be high-impact "
        "news that moves a stock sharply up or down (M&A, big stake deal, bankruptcy, "
        "default, RBI/SEBI ban, fraud, major earnings shock, major outage)?\n"
        'Respond ONLY with JSON: {"might_be_high_impact": true} or {"might_be_high_impact": false}.\n'
        f"Headline: {title.strip()}"
    )
    result = _invoke_with_fallback(HeadlineTriageResult, prompt)
    return bool(result.might_be_high_impact)


def analyze_full_article(title: str, full_text: str) -> dict:
    """Stage 2: Pure LLM semantic analysis in JSON mode (1 call, no tool-call failures)."""
    prompt = (
        "You are a senior equity news analyst. Semantically evaluate this article and decide if "
        "it is VERY HIGH IMPACT (likely to move specific stocks sharply up or down).\n"
        "Set is_high_impact=true ONLY when impact_level is HIGH.\n"
        "Respond ONLY with JSON matching these keys:\n"
        '{"is_high_impact": boolean, "impact_level": "HIGH"|"MEDIUM"|"LOW", '
        '"direction": "POSITIVE"|"NEGATIVE"|"NEUTRAL", "affected_entities": string[], '
        '"catalyst_type": string, "reasoning": "one concise sentence"}\n\n'
        f"Title: {title}\n"
        f"Content: {full_text[:3000]}"
    )
    result = _invoke_with_fallback(ArticleImpactAnalysis, prompt)
    return result.model_dump()


def analyze_article(article: dict) -> dict:
    """Two-stage analysis: Stage 1 screens headline only; Stage 2 fetches full text & analyzes."""
    title = article.get("title", "")
    description = article.get("description", "")
    link = article.get("link", "")

    # Stage 1: Headline-only triage (saves tokens on routine news)
    print(f'[Agent] Stage 1 (Headline Triage): "{title}"', file=sys.stderr, flush=True)
    if not triage_headline(title):
        print("[Agent] Stage 1 -> FILTERED OUT (routine headline)", file=sys.stderr, flush=True)
        return ArticleImpactAnalysis(
            is_high_impact=False,
            impact_level="LOW",
            direction="NEUTRAL",
            affected_entities=[],
            catalyst_type="Filtered at Headline",
            reasoning="Headline triage indicated no material stock-moving catalyst.",
        ).model_dump()

    print("[Agent] Stage 1 -> PASSED (potential high impact)", file=sys.stderr, flush=True)

    # Stage 2: Fetch full article text and run semantic analysis
    print("[Agent] Stage 2: Fetching full article content...", file=sys.stderr, flush=True)
    fetched_text = _fetch_text_from_url(link)
    if fetched_text:
        print(f"[Agent] Stage 2: Fetched {len(fetched_text)} chars from URL.", file=sys.stderr, flush=True)
        full_text = fetched_text
    else:
        print("[Agent] Stage 2: Using RSS snippet (URL fetch unavailable).", file=sys.stderr, flush=True)
        full_text = description

    print("[Agent] Stage 2: Running LLM semantic analysis...", file=sys.stderr, flush=True)
    analysis_dict = analyze_full_article(title, full_text)

    print(
        f"[Agent] Stage 2 -> impact={analysis_dict['impact_level']}, "
        f"direction={analysis_dict['direction']}, high_impact={analysis_dict['is_high_impact']}",
        file=sys.stderr,
        flush=True,
    )
    return analysis_dict


if __name__ == "__main__":
    raw_input = sys.stdin.read().strip()
    if not raw_input:
        print(json.dumps({"error": "No input article JSON provided on stdin."}))
        sys.exit(1)

    article_payload = json.loads(raw_input)
    analysis = analyze_article(article_payload)
    print(json.dumps(analysis))
