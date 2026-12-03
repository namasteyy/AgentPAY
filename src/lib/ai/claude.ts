/**
 * Shared Claude client + helpers for AgentPay's AI services, agent and judge.
 *
 * Credentials: ANTHROPIC_API_KEY (or any credential the SDK resolves).
 * Model: ANTHROPIC_MODEL, default claude-opus-5-5.
 *
 * Requests opt into server-side refusal fallbacks (`fallbacks: "default"`),
 * so a safety-classifier decline is retried on Anthropic's recommended model.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

let _client: Anthropic | null = null;
export function claude(): Anthropic {
  if (!_client) _client = new Anthropic();
  return _client;
}

export class RefusalError extends Error {}

function assertNotRefused(msg: Anthropic.Beta.BetaMessage) {
  if (msg.stop_reason === "refusal") {
    throw new RefusalError(
      `Request declined by the model${msg.stop_details?.category ? ` (${msg.stop_details.category})` : ""}`
    );
  }
}

export function textOf(msg: Anthropic.Beta.BetaMessage): string {
  return msg.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

/** Single-call text generation. */
export async function generateText(opts: {
  system: string;
  prompt: string;
  effort?: Effort;
  maxTokens?: number;
}): Promise<string> {
  const msg = await claude().beta.messages.create({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "low" },
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
  });
  assertNotRefused(msg);
  return textOf(msg);
}

/** Single-call structured output validated against a Zod schema. */
export async function generateObject<T extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: T;
  effort?: Effort;
  maxTokens?: number;
}): Promise<z.infer<T>> {
  const msg = await claude().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "low", format: betaZodOutputFormat(opts.schema) },
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
  });
  assertNotRefused(msg);
  if (msg.parsed_output == null) throw new Error("Model returned no parseable output");
  return msg.parsed_output as z.infer<T>;
}

export const aiConfigured = () =>
  Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
