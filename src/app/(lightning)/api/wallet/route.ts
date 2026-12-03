import { NextResponse } from "next/server";
import { LIGHTNING_MODE } from "@/lib/lightning/l402";

export async function GET() {
  if (LIGHTNING_MODE === "demo") {
    return NextResponse.json({
      mode: "demo",
      balance_sats: Number(process.env.AGENT_BUDGET_SATS || 100),
      lightning_address: "demo wallet (simulated sats)",
    });
  }

  const token = process.env.ALBY_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ error: "Missing ALBY_ACCESS_TOKEN" }, { status: 503 });
  try {
    const headers = { Authorization: `Bearer ${token}` };
    const [bal, me] = await Promise.all([
      fetch("https://api.getalby.com/balance", { headers }).then((r) => r.json()),
      fetch("https://api.getalby.com/user/me", { headers }).then((r) => r.json()).catch(() => ({})),
    ]);
    return NextResponse.json({
      mode: "alby",
      balance_sats: bal.balance,
      lightning_address: me.lightning_address ?? "alby wallet",
    });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Wallet error" }, { status: 502 });
  }
}
