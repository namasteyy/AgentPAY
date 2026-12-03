import { z } from "zod";
import { paidService } from "@/lib/ai/paid-route";

async function btcPrice() {
  const res = await fetch(
    "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true",
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`Price source unavailable: HTTP ${res.status}`);
  const data = await res.json();
  return {
    btc_usd: data.bitcoin.usd as number,
    change_24h_pct: Number((data.bitcoin.usd_24h_change as number).toFixed(2)),
    source: "coingecko",
  };
}

// POST so it works with the generic agent caller (body is ignored).
export const POST = paidService("btc-price", z.object({}).passthrough(), btcPrice);
