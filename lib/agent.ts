import { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import {
  citationsFromChunks,
  compactEvidence,
  evidenceSnippetsFromChunks,
  getRelatedImages,
  imagesFromChunks,
  searchManual
} from "./manual-index";
import {
  buildVisualHelpers,
  needsSafetyWarning
} from "./support-tools";
import type { AgentAnswer, Citation, ManualImage, VisualHelper } from "./types";

const AnswerSchema = z.object({
  answer: z.string(),
  steps: z.array(z.string()).default([]),
  safetyWarning: z.string().optional(),
  citations: z
    .array(
      z.object({
        source: z.string(),
        page: z.number(),
        section: z.string()
      })
    )
    .default([]),
  confidence: z.enum(["high", "medium", "low"]).default("medium")
});

export async function answerQuestion(question: string): Promise<AgentAnswer> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is missing. Copy .env.example to .env and add your key.");
  }

  const chunks = searchManual(question, 9);
  if (!chunks.length) {
    throw new Error("No manual evidence matched that question. Try asking about setup, polarity, duty cycle, controls, or troubleshooting.");
  }
  const retrievalCitations = citationsFromChunks(chunks);
  const visualHelpers = buildVisualHelpers(question);
  const prompt = buildPrompt({
    question,
    evidence: compactEvidence(chunks),
    citations: retrievalCitations,
    visualHelpers,
    needsSafety: needsSafetyWarning(question)
  });

  const structured = await runClaude(prompt);
  const parsed = AnswerSchema.parse(structured);
  const citations = mergeCitations(parsed.citations, retrievalCitations, visualHelpers);
  const images = imagesFromCitations(citations);
  const evidence = evidenceSnippetsFromChunks(chunks, citations);

  return {
    answer: parsed.answer,
    steps: parsed.steps,
    safetyWarning: parsed.safetyWarning,
    citations,
    evidence,
    images: images.length ? images : imagesFromChunks(chunks, 4),
    visualHelpers,
    confidence: parsed.confidence
  };
}

async function runClaude(prompt: string): Promise<unknown> {
  let fallbackText = "";
  for await (const message of query({
    prompt,
    options: {
      model: process.env.CLAUDE_MODEL ?? "sonnet",
      allowedTools: [],
      permissionMode: "dontAsk",
      settingSources: [],
      outputFormat: {
        type: "json_schema",
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            answer: { type: "string" },
            steps: { type: "array", items: { type: "string" } },
            safetyWarning: { type: "string" },
            citations: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  source: { type: "string" },
                  page: { type: "number" },
                  section: { type: "string" }
                },
                required: ["source", "page", "section"]
              }
            },
            confidence: { type: "string", enum: ["high", "medium", "low"] }
          },
          required: ["answer", "steps", "citations", "confidence"]
        }
      }
    }
  })) {
    if (message.type === "result" && message.subtype === "success") {
      if ("structured_output" in message && message.structured_output) return message.structured_output;
      fallbackText = message.result;
    }
  }

  try {
    return JSON.parse(fallbackText);
  } catch {
    return {
      answer: fallbackText || "I could not produce a grounded answer from the manual evidence.",
      steps: [],
      citations: [],
      confidence: "low"
    };
  }
}

function buildPrompt(input: {
  question: string;
  evidence: string;
  citations: Citation[];
  visualHelpers: VisualHelper[];
  needsSafety: boolean;
}): string {
  return `You are ProxWeld, a technical support agent for exactly one product: the Vulcan OmniPro 220 welder.

Answer the user's question only from the manual evidence below. If the evidence does not support a detail, say that the manual excerpt does not support it and suggest checking the full manual or manufacturer support. Do not invent welding settings.

Response requirements:
- Put the direct answer first in 1-3 sentences.
- Use numbered steps only when the user asks how to set up, diagnose, or operate something.
- If safety warning is required, keep it short and practical. Safety warning required: ${input.needsSafety}.
- For simple factual questions, do not create an operational checklist.
- Do not use emoji.
- Every factual claim about setup, polarity, voltage, duty cycle, troubleshooting, controls, or settings must be backed by citations from the provided source/page list.
- Return only JSON matching the requested schema.

Available source pages:
${input.citations.map((citation) => `- ${citation.source} p.${citation.page} (${citation.section})`).join("\n")}

Precomputed visual helpers that the UI will render:
${JSON.stringify(input.visualHelpers, null, 2)}

Manual evidence:
${input.evidence}

User question: ${input.question}`;
}

function mergeCitations(
  modelCitations: Citation[],
  retrievalCitations: Citation[],
  visualHelpers: VisualHelper[]
): Citation[] {
  const merged = modelCitations.length ? [...modelCitations] : retrievalCitations.slice(0, 3);
  for (const helper of visualHelpers) {
    if ("citation" in helper && helper.citation) merged.push(helper.citation);
  }
  const seen = new Set<string>();
  return merged.filter((citation) => {
    const key = `${citation.source}:${citation.page}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function imagesFromCitations(citations: Citation[]): ManualImage[] {
  const seen = new Set<string>();
  const images: ManualImage[] = [];
  for (const citation of citations) {
    for (const image of getRelatedImages({ source: citation.source, page: citation.page }, 2)) {
      if (seen.has(image.id)) continue;
      seen.add(image.id);
      images.push({ ...image, reason: `Cited page for ${citation.section}` });
      if (images.length >= 6) return images;
    }
  }
  return images;
}
