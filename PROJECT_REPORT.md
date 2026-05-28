# ProxWeld OmniPro 220 Support Agent - Project Report

## Executive Summary

This project turns the Prox challenge repository into a polished local demo: a manual-grounded AI support agent for the Vulcan OmniPro 220 multiprocess welder. Users can ask technical support questions about TIG, MIG, flux-cored, stick welding, polarity, duty cycle, front-panel controls, input voltage, and troubleshooting. The app retrieves evidence from the bundled manuals, asks Claude to produce a cited answer, and renders relevant manual visuals plus generated helper diagrams.

The demo is optimized for reviewers to run locally with:

```bash
cp .env.example .env
npm install
npm run ingest
npm run dev
```

The current app runs at `http://localhost:3000` when started with `npm run dev`.

## Demo Screenshots

The following screenshots were generated from the running local app:

- `demo-screenshots/demo-home.png` - landing page and empty chat state.
- `demo-screenshots/demo-tig-wiring.png` - TIG cable setup answer with safety warning, wiring helper, citation, and manual page visual.
- `demo-screenshots/demo-duty-cycle.png` - MIG duty cycle answer with duty cycle meter and manual citations.
- `demo-screenshots/demo-troubleshooting.png` - no-arc troubleshooting answer with flowchart, citation, and manual page visual.

## Product Goal

The target product is the Vulcan OmniPro 220 welder. The agent is not a generic chatbot. It is designed to answer only from the provided documents in `files/`, especially:

- `files/owner-manual.pdf`
- `files/quick-start-guide.pdf`
- `files/selection-chart.pdf`

The product requirements emphasized grounded technical accuracy, page-level citations, visual/manual evidence, generated diagrams, and fast local setup.

## Architecture

```text
PDF manuals in files/
        |
        v
scripts/ingest.py
  - extracts text
  - extracts tables where available
  - renders each PDF page as a PNG
  - stores source/page/section/image metadata
        |
        v
data/index.json + public/extracted/*.png
        |
        v
lib/manual-index.ts + lib/support-tools.ts
  - local lexical retrieval
  - page context lookup
  - related image lookup
  - duty cycle helper
  - wiring helper
  - troubleshooting flow helper
        |
        v
app/api/chat/route.ts + lib/agent.ts
  - retrieves manual evidence
  - calls Anthropic Claude Agent SDK
  - asks Claude for structured JSON
        |
        v
Next.js frontend
  - chat UI
  - answer
  - steps
  - safety warning
  - citations
  - manual images
  - generated visual helpers
```

## Key Implementation Details

The app is built with Next.js, TypeScript, and the Anthropic Claude Agent SDK via `@anthropic-ai/claude-agent-sdk`. The chat API lives in `app/api/chat/route.ts`, while the main agent orchestration is in `lib/agent.ts`.

The agent flow is:

1. Receive a user question.
2. Search the local manual index with `searchManual(query)`.
3. Build a compact evidence packet containing source file, page number, section, and extracted text.
4. Generate deterministic helper data when appropriate:
   - wiring diagrams for TIG, MIG, flux-cored, and stick-related questions;
   - duty cycle visual helper for amperage/duty-cycle questions;
   - troubleshooting flowcharts for porosity, no arc, poor penetration, birdnesting, burnback, and unstable arc.
5. Ask Claude through the Agent SDK to produce structured JSON only from the retrieved evidence.
6. Return answer text, steps, safety warning, citations, related images, and visual helpers to the frontend.

The UI is intentionally practical rather than decorative. It shows the core artifacts a reviewer needs to inspect: answer, citations, manual page image, and helper visualization.

## Document Ingestion

The ingestion script is `scripts/ingest.py`. It uses PyMuPDF to parse the PDFs and generate:

- `data/index.json`
- rendered manual page images in `public/extracted/`
- extracted image blocks when available
- table text where PyMuPDF can detect tables
- chunk metadata including source, page, section, visual keywords, and related image IDs

The current index contains:

- 51 pages
- 118 chunks
- 77 images

The selection chart PDF has almost no text layer, so the ingestion pipeline adds a small source-pinned annotation for it and always preserves the rendered chart image. This avoids pretending that OCR was performed while still making the visual chart available to users.

## Grounding and Citation Strategy

Every retrieved chunk includes source file and page number. Claude is instructed to answer only from the provided evidence and to return citations in structured JSON. The app then merges model-provided citations with deterministic citations from visual helpers.

Page-level citations are treated as a product requirement. Missing citations should be considered a bug.

Examples:

- TIG torch / ground clamp setup cites `owner-manual.pdf`, page 24.
- MIG 200A / 240V duty cycle cites `owner-manual.pdf`, page 7.
- Wire feeds but no arc cites `owner-manual.pdf`, page 43.

## Multimodal Behavior

The app supports multimodal-style responses in two ways:

1. Manual visuals
   - Each PDF page is rendered as an image.
   - The UI shows relevant manual images/cards beside the answer.
   - Images include filename/page captions and are easy to open or inspect.

2. Generated visual helpers
   - Wiring diagrams show what connects to positive and negative sockets.
   - Duty cycle meter converts percentage into a 10-minute weld/rest window.
   - Troubleshooting flowcharts break common issues into ordered checks.

This gives reviewers a way to inspect both the manual evidence and the agent's visual explanation.

## Example Questions Tested

The following prompts were tested through the UI/screenshot script:

- "For TIG welding, where should I connect the torch and ground clamp?"
- "What is the duty cycle for MIG at 200A on 240V?"
- "My wire is feeding but I am not getting an arc. What should I check?"

Earlier sanity checks also cover:

- flux-cored polarity retrieval
- TIG page retrieval
- no-arc troubleshooting flow
- duty cycle calculation
- image/citation generation

## Validation Status

These commands pass:

```bash
npm run ingest
npm run test
npm run typecheck
npm run lint
npm run build
```

The screenshot script also passes:

```bash
npm run screenshots
```

The API was tested with a real Anthropic key in `.env`. The local key is intentionally excluded from git by `.gitignore`.

## Known Limitations

The retrieval system is lexical rather than vector-based. This is reliable and transparent for a small document set, but semantic embeddings would improve recall for unusual wording.

The selection chart is image-heavy and does not expose clean text. The current solution renders and displays the chart, plus stores a source-pinned annotation, but does not OCR every cell.

Some generated helpers are heuristic. For example, a general MIG duty-cycle question can also trigger a MIG wiring helper because the query mentions MIG. That is visually useful in some contexts but may be slightly too broad. A future improvement would gate wiring helpers only when the user asks about polarity, sockets, cables, setup, torch, ground, or connections.

The current UI captures the latest assistant card for screenshots, so the screenshot files are useful for reviewing single responses but not full conversation history.

The app currently does not stream token-by-token responses. It waits for the Claude Agent SDK response and renders the complete structured answer.

## Suggested Improvements

Add OCR for visual-only documents, especially `selection-chart.pdf`, so the app can answer exact chart-cell questions more confidently.

Add semantic retrieval using local embeddings or a lightweight vector index. Keep JSON metadata and page images unchanged.

Improve helper triggering so visual helpers are shown only when directly relevant. For example, duty cycle questions should not necessarily show wiring diagrams unless setup/polarity is also mentioned.

Add a small evaluator suite with golden answers for the 10 challenge questions. It should assert required citation pages and expected visual helper types.

Add streaming or progress states in the UI, such as "Searching manual", "Reading page 24", and "Generating answer".

Add a citation inspector where clicking a citation opens the rendered page image and highlights the relevant text chunk if coordinates are available.

## Files of Interest

- `app/components/chat-demo.tsx` - main frontend chat UI.
- `app/api/chat/route.ts` - chat API route.
- `lib/agent.ts` - Claude Agent SDK orchestration and response shaping.
- `lib/manual-index.ts` - local retrieval, page lookup, related image lookup.
- `lib/support-tools.ts` - deterministic wiring, duty cycle, and troubleshooting helper functions.
- `scripts/ingest.py` - PDF ingestion and image extraction.
- `scripts/capture-demo-screenshots.ts` - automated screenshot generation.
- `tests/sanity.ts` - basic retrieval/tool sanity checks.
- `README.md` - setup and architecture documentation.
