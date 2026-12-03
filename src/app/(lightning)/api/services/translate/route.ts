import { z } from "zod";
import { paidService } from "@/lib/ai/paid-route";
import { translate } from "@/lib/ai/services";

export const maxDuration = 60;

export const POST = paidService(
  "translate",
  z.object({ text: z.string().min(1), target_language: z.string().min(2) }),
  translate
);
