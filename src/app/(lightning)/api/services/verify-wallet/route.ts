import { z } from "zod";
import { paidService } from "@/lib/ai/paid-route";
import { assertPublicHttpUrl } from "@/lib/ai/services";

/** Resolve a Lightning address via LNURL-pay (LUD-16). */
async function verifyWallet({ address }: { address: string }) {
  const [user, domain] = address.toLowerCase().split("@");
  const url = assertPublicHttpUrl(`https://${domain}/.well-known/lnurlp/${encodeURIComponent(user)}`);
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return { address, valid: true, reachable: false, reason: `HTTP ${res.status}` };
    const data = await res.json();
    const ok = data.tag === "payRequest" && typeof data.callback === "string";
    return {
      address,
      valid: true,
      reachable: ok,
      min_sendable_sats: ok ? Math.ceil(data.minSendable / 1000) : null,
      max_sendable_sats: ok ? Math.floor(data.maxSendable / 1000) : null,
    };
  } catch (e) {
    return { address, valid: true, reachable: false, reason: e instanceof Error ? e.message : "unreachable" };
  }
}

export const POST = paidService(
  "verify-wallet",
  z.object({ address: z.string().regex(/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i, "Expected user@domain") }),
  verifyWallet
);
