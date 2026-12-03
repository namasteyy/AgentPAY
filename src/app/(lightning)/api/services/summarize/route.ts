import { z } from "zod";
import { paidService } from "@/lib/ai/paid-route";
import { summarize } from "@/lib/ai/services";

export const maxDuration = 60;

export const POST = paidService(
  "summarize",
  z
    .object({ url: z.string().url().optional(), text: z.string().min(1).optional() })
    .refine((v) => v.url || v.text, { message: "Provide url or text" }),
  summarize
);
