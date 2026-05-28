import { NextResponse } from "next/server";
import { z } from "zod";
import { answerQuestion } from "@/lib/agent";

export const runtime = "nodejs";
export const maxDuration = 60;

const RequestSchema = z.object({
  question: z.string().trim().min(2).max(1200)
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { question } = RequestSchema.parse(body);
    const answer = await answerQuestion(question);
    return NextResponse.json(answer);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown chat error";
    const status = message.includes("ANTHROPIC_API_KEY") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
