# How Still True? works

For installation and first use, see the [README](README.md).

## What leaves the vault

- The plugin runs on demand. It reads the open note for selection and edit safety. It does not index your vault or schedule background checks.
- TinySearch receives the reviewed query. The query can include most of a sentence. Quick check skips preview for eligible unlinked claims until the plugin unloads or you turn it off. A batch sends generated queries for the selected claims.
- TinyFetch receives public URLs. URL fragments are dropped and common credential and signature parameters are rejected. These checks cannot recognize every private URL. Selecting one public HTTPS link skips search. A batch can request up to three pages per selected claim. Identical jobs share results. Stop and review returns completed work immediately and stops queueing new jobs. Late results are ignored. The counter tracks all attempted items and the results distinguish failures. The water bar groups milestones to fit the available width and respects reduced motion. Work already submitted can still use credits.
- The normal comparison runs in a local worker. The plugin passes it the claim, candidate passages and model files. TinyAgent is a separate, optional API-key feature for single sources. It sends both the claim and URL to a remote browser agent and can consume paid credits. It has a 90-second run budget and the client polls for up to three minutes. The plugin does not choose the models TinyFish runs internally.
- Keep private data, signed URLs and secret keys out of checks. Do not share a used vault. Review any other community plugins you enable.

## Account connection

[Browser sign-in](https://docs.tinyfish.ai/mcp-integration/index.md) uses the TinyFish MCP endpoint. The plugin registers a public desktop client with the [issuer advertised by TinyFish](https://agent.tinyfish.ai/.well-known/oauth-protected-resource/mcp), checks OAuth state, and exchanges the authorization code with PKCE S256. The callback listens on 127.0.0.1 during sign-in only. The sign-in window lasts three minutes. A refresh token is used when available. The client calls only the [search and fetch_content tools](https://docs.tinyfish.ai/mcp-integration/tools.md).

[API key connections](https://docs.tinyfish.ai/authentication.md) use the REST APIs. Keys and account credentials use Obsidian SecretStorage. Disconnect clears the local session. Forget key clears the local key. A public client ID and callback port may remain for reuse. Clearing local access does not revoke authorization at TinyFish.

## How a decision is made

1. A single claim can contain up to 500 characters. For longer passages the plugin splits prose locally, skips common Markdown structures, ranks candidate sentences by simple signals such as amounts and factual verbs, and prioritizes likely claims before a 60-row cap. The same local filter runs on short passages. Plans, opinions and bare numbers are hidden by default. Only checked rows go to TinyFish. The local filter never calls Groq. The queue runs two jobs at a time.
2. For unlinked claims it removes common currency amounts from search terms. It ranks up to eight public URLs, then requests up to three pages as fresh Markdown with `ttl: 0`. A high rank does not prove a source is official. Search snippets alone never count as evidence.
3. For direct platform statements, the plugin compares explicitly listed systems, exclusions and words such as **only**. Mac and macOS are treated as aliases. A publisher prefix can be omitted when the source domain matches. A two-sentence correction needs an explicit exclusive platform statement covering the same product or a verified counterexample with a reminder about unverified platforms. Vague, conditional or conflicting evidence can yield **Needs review**.
4. For direct credit and release-date claims, extract the requested role or local date from a full sentence. Compare normalized values and withhold a correction if sources give different values. Near year boundaries the current-year assumption may be wrong. The checker also accepts redirects between a site and its own www hostname. It rejects deep article URLs that redirect to a homepage.
5. For other claims, from the first 200,000 characters of each page it keeps up to eight matching sentences, scores the best keyword matches and removes duplicates. A dedicated web worker runs the English [DeBERTa v3 xsmall classifier](https://huggingface.co/cross-encoder/nli-deberta-v3-xsmall) with ONNX Runtime Web. It uses a [pinned quantized export](https://huggingface.co/Xenova/nli-deberta-v3-xsmall/tree/a2db1fbc458c1a799feb7e3e21467998ad734a0c). It skips pairs longer than 512 tokens.
6. Model-based support or contradiction requires a score of at least 0.92. The quote must match the fetched text. Opposing verdicts across pages, missing evidence or low scores produce **Needs review**. Numbers, negatives, historical statements, non-English text, blocked pages and stale sources can lead to errors.
7. A correction changes an isolated value in the original claim. Preserve formatting and punctuation. Require exclusive evidence for a platform swap. When several versions are listed, use the first explicitly supported example for a matching single-version statement. Still True? checks the note snapshot before editing. Rechecking can replace a generated evidence block. Keep your own writing outside it.

## Narrow checks

- Public GitHub metadata and Obsidian manifest checks build the TinyFetch URL from a validated owner and repository. The plugin rejects redirects and mismatched metadata and reuses identical reads within one batch.
- Searches for current leadership and launch dates omit the disputed name or date. Adjacent selected sentences can share company context. A current team card alone cannot identify the subject of a historical launch. A founding year alone cannot establish the start of a career.
- A mixed selection ending in a quote can still update earlier prose in editing view. The checker skips Markdown blockquotes. It keeps likely credential descriptions local and filters general advice from evidence for past incidents.

## Optional language model

`groq.js` calls the Groq chat endpoint using `openai/gpt-oss-120b` with a strict JSON schema. No model-supplied URL or editor offset is used. The initial selection stays local. Choosing **Refine with Groq** sends up to 24 eligible selected sentences before search and accepts only indices to uncheck. It excludes manually toggled rows, sensitive patterns, URLs and structured fields. No full document or surrounding context is attached. Malformed indices and timeouts leave the original selection in place. Review sends the claim and up to seven excerpts per page with domain names. An answer can be displayed for questions. The editor never inserts a Groq rewrite or a source sentence as the correction. Conflicts stay unresolved. Generated summaries can still misinterpret evidence.

Auto starts enabled on preview screens if a Groq key is available. Local, quick checks without a preview and explicit TinyAgent runs do not send anything to Groq. Changing modes carries over to later previews until unload. The environment variable or Obsidian SecretStorage supplies the optional key. Forgetting a stored key does not unset a system environment variable.

## Build and test

Use Node.js 22 or newer. From the source folder run

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run verify
```

The first build downloads the pinned tokenizer and weights from Hugging Face and ONNX Runtime notices from GitHub. It verifies SHA-256 digests and caches the downloads in `.cache/`. The runtime and model are verified again before comparison. The build produces `dist/still-true-1.5.3.zip`. Distribute this ZIP separately from the source. No API key is required to build or run the fixture tests.

The ZIP has one folder called `still-true`.

| Files | Purpose |
| --- | --- |
| `manifest.json`, `main.js`, `styles.css` | Obsidian metadata, bundled plugin code and interface |
| `runtime.wasm` | Local ONNX execution |
| `model/tokenizer.json`, `model/model_quantized.onnx` | Tokenizer and classifier |
| `NOTICE.txt` | Third-party notices and model attribution |

To check a release, extract the actual ZIP into a fresh test vault. Try both sign-in methods separately. Run the example notes, check the source and undo a replacement. Verify that cancelling a check leaves the note unchanged and that disconnecting returns you to the sign-in options. The automated OAuth tests simulate approval and refresh. They do not grant real account access.
