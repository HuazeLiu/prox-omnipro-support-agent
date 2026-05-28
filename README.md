# ProxWeld OmniPro 220 Support Agent

A polished local demo for the Prox challenge: a manual-grounded AI support agent for the Vulcan OmniPro 220 multiprocess welder.

Ask setup, polarity, duty cycle, controls, or troubleshooting questions in plain English. The agent retrieves evidence from the bundled owner manual, quick-start guide, and selection chart, then answers with **page-level citations**, **manual page visuals**, and **generated wiring / duty-cycle / troubleshooting helpers**—not generic chat guesses.

<p align="center">
  <img src="docs/demo/demo-home.png" alt="ProxWeld landing page with sample questions and chat input" width="900" />
</p>

## See it in action

| TIG setup & wiring | Duty cycle lookup | No-arc troubleshooting |
| :---: | :---: | :---: |
| <img src="docs/demo/demo-tig-wiring.png" alt="TIG torch and ground clamp answer with wiring diagram and manual citation" width="420" /> | <img src="docs/demo/demo-duty-cycle.png" alt="MIG duty cycle answer with duty-cycle meter and specifications citation" width="420" /> | <img src="docs/demo/demo-troubleshooting.png" alt="Wire feeding but no arc troubleshooting flow with manual evidence" width="420" /> |
| Torch/ground placement, polarity helper, safety note, and `owner-manual.pdf` p.24 evidence | MIG @ 200A on 240V with duty-cycle meter and specs-page citation | Checklist flow, safety warning, and troubleshooting page from the manual |

Under the hood: a local JSON index from `files/*.pdf`, retrieval in `lib/manual-index.ts`, structured answers via the **Anthropic Claude Agent SDK**, and a Next.js UI that renders citations, extracted manual images, and visual helpers.

## Quick Start

```bash
git clone <your-fork>
cd prox-challenge
cp .env.example .env
# edit .env and set ANTHROPIC_API_KEY
npm install
npm run ingest
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Requirements: Node.js 20.9+ and Python 3. The ingestion script checks for PyMuPDF and tries to install it from `requirements.txt` if missing. If your Python environment blocks automatic installs, run:

```bash
python3 -m pip install -r requirements.txt
```

## Environment

`.env`:

```bash
ANTHROPIC_API_KEY=your-api-key-here
CLAUDE_MODEL=sonnet
```

`CLAUDE_MODEL` is optional. The app defaults to the Agent SDK `sonnet` alias.

## Scripts

```bash
npm run ingest     # parse PDFs, extract page images, build data/index.json
npm run dev        # start the local Next.js app
npm run test       # sanity checks for retrieval/tools
npm run typecheck  # TypeScript validation
npm run lint       # ESLint validation
npm run build      # production build
npm run screenshots # capture README demo images into docs/demo/ (app must be running)
```

## Reviewer Demo Script

Use this path to inspect the core product behavior in about 3 minutes:

```bash
cp .env.example .env
# edit .env and set ANTHROPIC_API_KEY
npm install
npm run ingest
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), then try:

1. `For TIG welding, where should I connect the torch and ground clamp?`
   Expect a direct setup answer, a short safety warning, citations to `owner-manual.pdf` around p.24, a TIG wiring helper, and a readable manual page modal.

2. `What polarity should I use for flux-cored welding?`
   Expect DCEN polarity guidance, the polarity/wiring helper, and owner manual evidence for flux-cored setup.

3. `What settings should I start with for MIG welding 1/8 inch steel?`
   Expect a cautious starting-settings answer, the selection chart visual, and `selection-chart.pdf` evidence. The chart support uses curated annotations in `data/manual-annotations.json`; it does not pretend full OCR was performed.

4. `What is the duty cycle for MIG at 200A on 240V?`
   Expect the duty-cycle visual and `owner-manual.pdf` p.7 evidence. A polarity/wiring helper should not appear unless the question also asks about setup or polarity.

5. `My wire is feeding but I am not getting an arc. What should I check?`
   Expect a concise troubleshooting flow, a short safety warning, and troubleshooting evidence from `owner-manual.pdf` p.43.

## Architecture

```text
files/*.pdf
   |
   v
scripts/ingest.py  -- PyMuPDF text/tables/page renders --> data/index.json
                                                       --> public/extracted/*.png
   |
   v
lib/manual-index.ts + lib/support-tools.ts
   |
   v
app/api/chat/route.ts -- Claude Agent SDK query() with retrieved evidence
   |
   v
Next.js chat UI -- answer + steps + citations + manual images + visual helpers
```

## How Grounding Works

`npm run ingest` reads every PDF in `files/`, preserving source file, page number, section, text, extracted tables, and image references. Each page is also rendered into `public/extracted/` so the UI can show the exact manual page behind an answer. Chart-heavy pages can also use source-pinned curated annotations from `data/manual-annotations.json`.

Retrieval is intentionally simple and local: lexical scoring with welding-specific synonyms and a few source-aware boosts for high-value pages such as specifications, polarity setup, controls, troubleshooting, and the visual selection chart. The selected chunks are passed to Claude through the Anthropic Claude Agent SDK with strict instructions to answer only from evidence and return structured JSON.

## Multimodal Responses

The app handles visuals in two ways:

- Manual visuals: relevant rendered manual pages and extracted image blocks are shown as inspectable cards with filename/page captions.
- Generated helpers: the UI renders structured helper data as wiring diagrams, duty-cycle meters, and troubleshooting flows for issues such as porosity, no arc, birdnesting, burnback, poor penetration, and unstable arc.

This keeps the answer grounded while still going beyond plain text when diagrams or charts are easier to understand.

## Example Questions

- For TIG welding, where should I connect the torch and ground clamp?
- What polarity should I use for flux-cored welding?
- What settings should I start with for MIG welding 1/8 inch steel?
- Why am I getting porosity in my weld?
- What is the duty cycle at high amperage?
- How do I set up the machine for Stick welding?
- Which front panel control adjusts wire feed speed?
- My wire is feeding but I am not getting an arc. What should I check?
- What input voltage does the welder support?
- Can you show me the relevant diagram from the manual?

## Design Choices

- Next.js keeps the demo easy to run as one local web app.
- The Claude Agent SDK is used as the main agent framework through `query()` in `lib/agent.ts`.
- JSON storage keeps setup fast and transparent for reviewers.
- Page-level citations are mandatory; missing citations are treated as a product bug.
- The selection chart is image-heavy, so ingestion stores source-pinned curated annotations from `data/manual-annotations.json` and always keeps the rendered chart available for visual inspection.
- Duty cycle values come from the manual specifications/data plate pages and are rendered as a 10-minute weld/rest helper.

## Known Limitations

- The index is lexical, not vector-based. It is fast and robust for this small manual set, but semantic retrieval would improve broader phrasing coverage.
- The selection chart PDF has little/no text layer. The app surfaces the chart visually and uses a source-pinned annotation, but it does not OCR every cell.
- The agent refuses unsupported details rather than guessing; for ambiguous electrode-specific Stick polarity, check the chart or electrode packaging.
- No API key is committed. The app requires `ANTHROPIC_API_KEY` in `.env` for chat responses.
