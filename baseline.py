"""Assignment baseline architecture (provider integration intentionally left to the candidate).

This preserves the key comparison point: the complete KB is placed in every prompt.
Implement call_llm with your chosen provider and environment key to collect real usage.
"""
from pathlib import Path
import json
import time

def load_kb():
    return sorted(Path("kb").glob("*.yaml"))

SYSTEM_PROMPT = """You are Brew Buddy, the friendly assistant for Daily Brew coffee.
Answer ONLY using the knowledge base below. If the answer is not in it, say you
are not sure and offer to connect the customer to the support team. Never give
medical advice.

KNOWLEDGE BASE:
{kb}
"""

def call_llm(system, user):
    # Plug in a provider and return (answer_text, input_tokens, output_tokens).
    raise NotImplementedError("Configure a provider; never commit its API key.")

def answer(question):
    kb = "\n".join(p.read_text(encoding="utf-8") for p in load_kb())
    start = time.time()
    text, input_tokens, output_tokens = call_llm(SYSTEM_PROMPT.format(kb=kb), question)
    return {"question": question, "answer": text, "input_tokens": input_tokens,
            "output_tokens": output_tokens, "latency_s": round(time.time()-start, 3)}

if __name__ == "__main__":
    questions = [q.strip() for q in Path("eval/questions.txt").read_text(encoding="utf-8").splitlines() if q.strip()]
    results = [answer(q) for q in questions]
    Path("eval/results_baseline.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"done: {len(results)} questions")
