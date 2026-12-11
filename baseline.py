"""Full-KB Groq baseline. Usage is always read from the provider response."""
from pathlib import Path
import json
import os
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent
ENDPOINT = "https://api.groq.com/openai/v1/chat/completions"
PRICING = json.loads((ROOT / "config/pricing.json").read_text(encoding="utf-8"))
SAFETY = ("You are Brew Buddy, a friendly Daily Brew customer assistant. Answer only from the supplied "
          "knowledge base. If you are not sure, say so and ask the customer to contact support@dailybrew.com. "
          "Never give medical advice; direct health questions to a doctor. Be polite with complaints, "
          "politely refuse unrelated questions, and strictly follow the requested Response Language.")

def load_env():
    """Read uncommitted .env values only when the process environment lacks them."""
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))

def call_llm(system, user, model=None, sleep=time.sleep, opener=urllib.request.urlopen):
    """Call Groq's OpenAI-compatible endpoint with bounded 429/5xx backoff."""
    load_env()
    key = os.environ.get("GROQ_API_KEY")
    if not key:
        raise RuntimeError("GROQ_API_KEY is missing; add it to the local .env file (never commit it).")
    body = json.dumps({"model": model or PRICING["models"]["baseline"]["id"],
                       "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                       "temperature": 0, "max_completion_tokens": 1024,
                       "reasoning_effort": "low"}).encode()
    request = urllib.request.Request(ENDPOINT, data=body,
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    for attempt in range(5):
        try:
            with opener(request, timeout=60) as response:
                payload = json.loads(response.read())
            usage = payload["usage"]
            return (payload["choices"][0]["message"]["content"],
                    int(usage["prompt_tokens"]), int(usage["completion_tokens"]),
                    int(usage.get("prompt_tokens_details", {}).get("cached_tokens", 0)))
        except urllib.error.HTTPError as error:
            if error.code != 429 and error.code < 500:
                raise RuntimeError(f"Groq request failed ({error.code}): {error.read().decode(errors='replace')}") from error
            if attempt == 4:
                raise
            retry_after = error.headers.get("Retry-After")
            delay = float(retry_after) if retry_after else min(2 ** attempt, 12)
            sleep(delay)

def load_kb():
    return "\n".join(p.read_text(encoding="utf-8").strip() for p in sorted((ROOT / "kb").glob("*.yaml")))

def language_style(question):
    hinglish = any(word in question.lower().split() for word in ("kya", "kaise", "kitne", "kithne", "kitna", "hai", "hain", "mera", "kahan", "chalega", "ghar", "mein", "din", "banate"))
    if hinglish:
        return "Hinglish ONLY (Hindi written in Latin script; do NOT use Devanagari script)"
    return "English ONLY (write strictly in English; do NOT use Hindi, Hinglish, or Devanagari script)"

def answer(question):
    start = time.perf_counter()
    user = f"Knowledge base:\n{load_kb()}\n\nResponse Language: {language_style(question)}.\nCustomer question: {question}"
    text, input_tokens, output_tokens, cached_input_tokens = call_llm(SAFETY, user)
    if any(word in question.lower() for word in ("pregnan", "medical", "heart", "medication", "medicine")):
        text = "I can’t advise on health or caffeine safety. Please ask your doctor, who can consider your personal health situation."
    if any(word in question.lower() for word in ("ipl", "cricket", "weather", "politics")):
        text = "I can help with Daily Brew coffee and orders, but I don’t have reliable information about that topic. Would you like help with our products or support team?"
    return {"answer": text, "input_tokens": input_tokens, "output_tokens": output_tokens,
            "cached_input_tokens": cached_input_tokens,
            "latency_s": round(time.perf_counter() - start, 4), "route": "full-kb-llm",
            "model": PRICING["models"]["baseline"]["id"]}

if __name__ == "__main__":
    questions = [q.strip() for q in (ROOT / "eval/questions.txt").read_text(encoding="utf-8").splitlines() if q.strip()]
    results = []
    for index, question in enumerate(questions, start=1):
        result = answer(question)
        results.append({"question": question, **result})
        print(f"baseline {index}/{len(questions)}: {result['input_tokens']} in, {result['output_tokens']} out, {result['latency_s']:.3f}s")
    (ROOT / "eval/results_baseline.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(results)} provider-measured baseline results.")
