import { NextRequest, NextResponse } from "next/server";
import { LIGHTNING_MODE, readMacaroon, demoPreimage } from "@/lib/lightning/l402";

/**
 * Demo-mode "payer": returns the preimage for a demo invoice, as if a
 * Lightning payment had settled. Disabled when LIGHTNING_MODE=alby.
 */
export async function POST(req: NextRequest) {
  if (LIGHTNING_MODE !== "demo") {
    return NextResponse.json({ error: "Demo payments are disabled" }, { status: 404 });
  }
  const { macaroon } = await req.json().catch(() => ({}));
  const caveats = typeof macaroon === "string" ? readMacaroon(macaroon) : null;
  if (!caveats?.demoNonce) {
    return NextResponse.json({ error: "Invalid demo macaroon" }, { status: 400 });
  }
  return NextResponse.json({ preimage: demoPreimage(caveats.demoNonce), simulated: true });
}
