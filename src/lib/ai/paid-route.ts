import { NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import { l402Guard } from "@/lib/lightning/l402";
import { builtin } from "@/lib/ai/catalog";
import { RefusalError } from "@/lib/ai/claude";

/**
 * Build a paid POST handler: validate input first (so callers never pay for a
 * malformed request), then require L402 payment, then run the work.
 */
export function paidService<S extends z.ZodType, R>(
  key: string,
  schema: S,
  handler: (input: z.infer<S>) => Promise<R>
) {
  return async function POST(req: NextRequest) {
    const svc = builtin(key);
    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", expected: svc.input, details: parsed.error.issues },
        { status: 400 }
      );
    }

    const guard = await l402Guard(req, svc.id, svc.price_sats);
    if (guard instanceof NextResponse) return guard;

    try {
      const result = await handler(parsed.data);
      return NextResponse.json({
        ...result,
        paidWith: guard.caveats.paymentHash.slice(0, 8) + "...",
        servicedAt: new Date().toISOString(),
      });
    } catch (e: unknown) {
      const status = e instanceof RefusalError ? 422 : 502;
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Service failed" },
        { status }
      );
    }
  };
}
