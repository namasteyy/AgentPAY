import { z } from "zod";
import { paidService } from "@/lib/ai/paid-route";
import { reviewCode } from "@/lib/ai/services";

export const maxDuration = 120;

export const POST = paidService(
  "code-review",
  z.object({ code: z.string().min(1), language: z.string().optional() }),
  reviewCode
);
