import { NextRequest } from "next/server";
import { runAgent, type AgentEvent } from "@/lib/ai/agent";
import { aiConfigured } from "@/lib/ai/claude";

export const maxDuration = 300;

const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export async function POST(req: NextRequest) {
  // Optional shared key so the public demo can't be used to burn API credits.
  const key = process.env.DEMO_ACCESS_KEY;
  if (key && req.headers.get("x-demo-key") !== key) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const task = typeof body.task === "string" ? body.task.trim().slice(0, 4000) : "";
  const maxBudget = num(process.env.AGENT_BUDGET_SATS, 100);
  const policy = {
    budgetSats: Math.min(Math.max(num(body.budget_sats, maxBudget), 0), maxBudget),
    maxPricePerCallSats: Math.max(num(body.max_price_per_call_sats, 25), 0),
    minReputation: Math.min(Math.max(num(body.min_reputation, 5), 0), 10),
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: AgentEvent | { type: "error"; detail: string }) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      try {
        if (!task) throw new Error("Task is empty");
        if (!aiConfigured()) throw new Error("ANTHROPIC_API_KEY is not set on the server");
        await runAgent(task, policy, req.nextUrl.origin, send);
      } catch (e: unknown) {
        send({ type: "error", detail: e instanceof Error ? e.message : String(e) });
        send({ type: "done", result: "The agent stopped because of an error.", spentSats: 0 });
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
  });
}
