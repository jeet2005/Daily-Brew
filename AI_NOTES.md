# AI notes

## Three places an AI implementation needed correction

1. **Generating customer/order records.** An AI-generated dataset can look realistic but repeat names, phones and IDs or fail CSV quoting. I used deterministic generation and a real CSV parser, kept the data synthetic, and checked the generated row count rather than claiming it is production data.
2. **Offer validity.** A hard-coded “active” banner would silently keep offering a stale discount. The offer is data with explicit offset-aware start/end instants, and display checks `start <= now < end` on each render.
3. **Assistant grounding and safety.** Keyword retrieval can return an irrelevant fact for paraphrases, and a confident generative response could add unsupported shipping or medical claims. Answers cite KB IDs; health, live order-status, and weak-match cases take fixed safe handoff paths. The honest limitation is that keyword matching needs more evaluation and likely BM25/embeddings later.

## One decision against a suggested implementation

I rejected the tempting suggestion to wire a live LLM into the demo with an assumed provider price and call that the cost comparison. There are no credentials, no selected provider/model, and the assignment asks for measured token/cost numbers. The submitted demo therefore has a working zero-call local path, labels its baseline dollar estimate as illustrative, preserves a starter baseline stub, and explicitly leaves the human good-answer score unclaimed. A real provider-backed run with returned usage and a human-scored answer sheet is needed before reporting savings or model quality.

## Session provenance

This file is a concise decision/mistake log, not a raw AI session transcript. The coding-agent interaction did not produce an exportable transcript file during the build. The assignment requests raw logs under `ai-logs/`; include a genuine exported session/transcript there if available rather than manufacturing one from this summary.
