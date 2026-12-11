# AI Notes

These notes are a plain-language record of issues I ran into, how I noticed them, and what I did to fix or work around them.

## December 11, 2026 — KB file formatting and order data checks

I found a problem in the script that generates the KB YAML files. It was writing the characters `\n` into the files instead of starting a new line. That meant each entry ended up on one long line, so the YAML was not structured properly. I noticed this when I opened the files and saw entries like `id: ...\ntopic: ...` all on the same line.

I added `scripts/sync-kb.js` and used it to regenerate all 20 files with real line breaks and quoted text.

I also checked the order data's pincodes. My first check, which I ran through PowerShell, said every row was invalid. The problem was not the data: PowerShell had changed how the JavaScript regular expression was escaped. I checked the parsed values directly and ran the validation again in Node using a numeric character class. That check found zero invalid six-digit pincodes, so no data changes were needed.

## December 11, 2026 — Product JSON route

The storefront was requesting `/data/products.json`, but the HTTP server was only serving files from the `public/` folder. When I tested the endpoint in the same process, it returned a 404.

The home page and support APIs were working, but the product JSON endpoint was not. I added explicit read-only routes for the two JSON configuration files and started rerunning the endpoint checks.

## December 11, 2026 — Shutting down the endpoint test cleanly

The temporary HTTP test completed its checks successfully, but then Node showed a libuv assertion. The test was calling `process.exit()` while fetch connections were still closing.

I could see that the HTTP responses had succeeded and that the assertion happened during forced shutdown. I changed the test to stop through the server's `SIGINT` handler and let `server.close()` finish the shutdown gracefully, instead of forcing the process to exit.

## December 11, 2026 — Browser test connection problems

I had trouble running the browser test on this Windows machine. The Playwright wrapper would not launch through bash, `npx` got stuck while trying to resolve the CLI, and Edge could not connect to a server running inside the workspace sandbox.

I confirmed this from the wrapper's access error, the `npx` timeout with no output, and the connection timeout shown in the Edge preview.

To complete the requested local browser check, I served the demo on loopback outside the sandbox, checked the viewport and date-boundary cases, and then stopped the temporary server.

## December 11, 2026 — First clean-clone attempt

The first attempt to run `git clone --local` failed. Git for Windows tried to start its `sh.exe` helper in the sandbox temporary directory, but Windows denied the directory operation (`NtCreateDirectoryObject ... 0xC0000022`).

The clone stopped before it created the destination worktree, so that attempt did not overlay or test any files.

For the next attempt, I planned to use a local Git bundle in the authorized visualization workspace, clone from that bundle, and then overlay the current uncommitted working tree for the README-based clean-copy check.

## December 11, 2026 — Cost estimate per 1,000 questions

While checking the live comparison calculation, I spotted a mistake in the cost estimate. The code was taking the cost of a 20-question sample and multiplying it by 1,000 without first dividing by the sample size. That made the per-1,000 estimate 20 times too high.

I caught it by comparing the calculation with the formula in the README, which is based on average token usage per question.

I moved the calculation into `estimatedCostPerThousand`. It now divides the sample cost by the number of questions, then scales the result to 1,000 questions and applies the configured exchange rate. I also added a deterministic test for the formula.

## December 12, 2026 — Choosing to complete all three parts

The assignment asked me to complete Part B and then choose either Part A or Part C. The AI suggested keeping to that scope, since the instructions clearly said that quality mattered more than finishing everything.

I decided to go beyond the requirement and attempt all three parts. I wanted the submission to show a wider range of what I can do: build and measure an AI assistant, solve a practical support-team problem, and create a polished product experience.

I also chose to give the Daily Brew website a more distinctive design instead of settling for a basic functional product page. I knew this would mean extra work, but I felt it would make the project more complete and better represent the standard of work I wanted to deliver.
