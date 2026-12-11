
## 2026-12-11 — KB file escaping and order data validation
- What went wrong: the earlier KB YAML generator wrote literal `\n` characters instead of newline separators, so each entry was a single malformed YAML line.
- How I detected it: reading the files showed `id: ...\ntopic: ...` on one line; the full-KB baseline would have received malformed records.
- How I fixed it: added `scripts/sync-kb.js` and regenerated all 20 files with actual line breaks and quoted text.
- What went wrong: my first PowerShell-based pincode check reported every row invalid because the shell mangled the JavaScript regex escaping.
- How I detected it: I inspected parsed values and reran the check with a numeric character class in Node; it reported 0 invalid six-digit pincodes.
- How I fixed it: the data generator was already writing valid six-digit pins; no data change was needed for this check.

## 2026-12-11 — Static product JSON route
- What went wrong: the storefront requested `/data/products.json`, but the HTTP server originally served files only from `public/`; a direct same-process route check returned 404.
- How I detected it: `/` and support APIs returned 200, while the product JSON endpoint returned 404.
- How I fixed it: added explicit read-only routes for the two JSON config files and am rerunning the endpoint checks.

## 2026-12-11 — Endpoint-check shutdown
- What went wrong: the temporary same-process HTTP check used `process.exit()` while Node fetch sockets were still closing, triggering a Node libuv assertion after the HTTP checks had completed.
- How I detected it: output showed successful status responses followed by `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` during forced termination.
- How I fixed it: rerun the check using the server's SIGINT handler and graceful `server.close()` path instead of forcing process exit.

## 2026-12-11 — Browser test transport
- What went wrong: the Playwright wrapper could not launch through bash on this Windows host, `npx` stalled resolving the CLI, and Edge could not reach a server bound inside the workspace sandbox.
- How I detected it: the wrapper returned an access error, `npx` produced no output before timeout, and the Edge preview showed a connection timeout.
- How I fixed it: I served the demo on loopback outside the sandbox for the requested local browser check, verified the viewport and date-boundary cases, and stopped the temporary server afterward.

## 2026-12-11 — First clean-clone attempt
- What went wrong: `git clone --local` failed when Git for Windows tried to start its `sh.exe` helper in the sandbox temporary directory (`NtCreateDirectoryObject ... 0xC0000022`).
- How I detected it: clone exited before creating the destination worktree; no files were overlaid or tested from that attempt.
- How I fixed it: use a local Git bundle in the authorized visualization workspace and clone from that bundle, then overlay the current uncommitted working tree for the README-based clean-copy check.

## 2026-12-11 — Per-1,000 cost scaling
- What went wrong: while reviewing the live comparison math, I found the first implementation multiplied the 20-question sample cost by 1,000 without dividing by sample size, overstating the per-1,000 estimate by the sample count.
- How I detected it: I checked the code against the README formula, which uses average per-question token usage.
- How I fixed it: moved the calculation into `estimatedCostPerThousand`, divided the sample cost by its question count, then scaled by 1,000 and the configured FX rate; added a deterministic formula test.
