/**
 * L402 (HTTP 402 Payment Required) server side.
 *
 * Flow:
 *  1. Client calls a paid endpoint with no credentials.
 *  2. Server returns 402 with a Lightning invoice and a signed "macaroon"
 *     that commits to (paymentHash, serviceId, path, price, expiry).
 *  3. Client pays the invoice and receives the payment *preimage*.
 *  4. Client retries with `Authorization: L402 <macaroon>:<preimage>`.
 *  5. Server checks the macaroon signature and that sha256(preimage) == paymentHash.
 *
 * Only someone who actually paid the invoice can know the preimage, so the
 * buyer can no longer "self-report" a payment (the old webhook design let
 * anyone mint tokens with the default secret).
 *
 * LIGHTNING_MODE:
 *  - "alby"  : real invoices via the Alby Wallet API (ALBY_ACCESS_TOKEN of the *seller*).
 *  - "demo"  : no real sats move. The preimage is derived from a server secret and
 *              handed out by /api/demo/pay. Never use demo mode with real money.
 */
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const LIGHTNING_MODE: "alby" | "demo" =
  process.env.LIGHTNING_MODE === "alby" ? "alby" : "demo";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

function getSecret(): string {
  const s = process.env.MDK_SECRET;
  if (s && s.length >= 16) return s;
  if (LIGHTNING_MODE === "alby") {
    throw new Error("MDK_SECRET (>=16 chars) is required when LIGHTNING_MODE=alby");
  }
  console.warn("[l402] MDK_SECRET not set - using an insecure dev secret (demo mode only)");
  return "insecure-dev-secret-demo-mode-only";
}

const hmac = (data: string) =>
  crypto.createHmac("sha256", getSecret()).update(data).digest("hex");

export interface L402Caveats {
  paymentHash: string;
  serviceId: string;
  path: string;
  amountSats: number;
  expiresAt: number;
  /** demo mode only: nonce the preimage is derived from */
  demoNonce?: string;
}

export function mintMacaroon(c: L402Caveats): string {
  const data = JSON.stringify(c);
  return Buffer.from(JSON.stringify({ data, sig: hmac(data) })).toString("base64url");
}

export function readMacaroon(macaroon: string): L402Caveats | null {
  try {
    const { data, sig } = JSON.parse(Buffer.from(macaroon, "base64url").toString());
    const expected = hmac(data);
    if (
      typeof sig !== "string" ||
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ) {
      return null;
    }
    return JSON.parse(data) as L402Caveats;
  } catch {
    return null;
  }
}

/** Demo mode: deterministic preimage from a nonce (stateless, works on serverless). */
export function demoPreimage(nonce: string): string {
  return hmac(`demo-preimage:${nonce}`);
}

const sha256hex = (hex: string) =>
  crypto.createHash("sha256").update(Buffer.from(hex, "hex")).digest("hex");

async function createInvoice(
  sats: number,
  memo: string
): Promise<{ paymentRequest: string; paymentHash: string; demoNonce?: string }> {
  if (LIGHTNING_MODE === "alby") {
    const token = process.env.ALBY_ACCESS_TOKEN;
    if (!token) throw new Error("ALBY_ACCESS_TOKEN is required when LIGHTNING_MODE=alby");
    const res = await fetch("https://api.getalby.com/invoices", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: sats, description: memo }),
    });
    if (!res.ok) throw new Error(`Alby invoice creation failed: HTTP ${res.status}`);
    const inv = await res.json();
    return { paymentRequest: inv.payment_request, paymentHash: inv.payment_hash };
  }

  const demoNonce = crypto.randomBytes(16).toString("hex");
  const paymentHash = sha256hex(demoPreimage(demoNonce));
  return { paymentRequest: `lnbc_demo_${paymentHash}`, paymentHash, demoNonce };
}

export type L402Grant = { authorized: true; caveats: L402Caveats };

/** Wrap any paid API route with this. */
export async function l402Guard(
  req: NextRequest,
  serviceId: string,
  priceSats: number
): Promise<L402Grant | NextResponse> {
  const path = req.nextUrl.pathname;
  const auth = req.headers.get("authorization") || "";

  if (auth.startsWith("L402 ")) {
    const [macaroon, preimage] = auth.slice(5).trim().split(":");
    const c = macaroon ? readMacaroon(macaroon) : null;
    const valid =
      c &&
      preimage &&
      /^[0-9a-f]{64}$/i.test(preimage) &&
      c.expiresAt > Date.now() &&
      c.serviceId === serviceId &&
      c.path === path &&
      c.amountSats >= priceSats &&
      sha256hex(preimage) === c.paymentHash;

    if (valid) {
      const { tokenStore } = await import("@/lib/lightning/token-store");
      await tokenStore.confirm(c.paymentHash);
      return { authorized: true, caveats: c };
    }
    return NextResponse.json({ error: "Invalid or expired L402 credential" }, { status: 401 });
  }

  try {
    const { paymentRequest, paymentHash, demoNonce } = await createInvoice(
      priceSats,
      `AgentPay: ${serviceId}`
    );
    const macaroon = mintMacaroon({
      paymentHash,
      serviceId,
      path,
      amountSats: priceSats,
      expiresAt: Date.now() + TOKEN_TTL_MS,
      demoNonce,
    });

    const { tokenStore } = await import("@/lib/lightning/token-store");
    await tokenStore.recordCreated(paymentHash, serviceId, priceSats);

    return NextResponse.json(
      {
        error: "Payment required",
        mode: LIGHTNING_MODE,
        paymentRequest,
        paymentHash,
        macaroon,
        amount: priceSats,
        instructions:
          "Pay the Lightning invoice, then retry with header: Authorization: L402 <macaroon>:<preimage>",
      },
      {
        status: 402,
        headers: {
          "WWW-Authenticate": `L402 macaroon="${macaroon}", invoice="${paymentRequest}"`,
        },
      }
    );
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invoice creation failed" },
      { status: 500 }
    );
  }
}
