/**
 * Buyer-side L402 client used by agents.
 *
 * - Enforces a hard spending budget (sats) and a per-call price cap.
 * - Pays real invoices through Alby (LIGHTNING_MODE=alby, buyer's ALBY_ACCESS_TOKEN)
 *   or uses the demo payer endpoint (LIGHTNING_MODE=demo).
 * - Caches credentials per URL so a paid token is reused until it expires.
 */
import { LIGHTNING_MODE } from "@/lib/lightning/l402";

export class BudgetExceededError extends Error {}

export interface PaidResponse {
  response: Response;
  paidSats: number;
  paymentHash?: string;
}

export class AgentWallet {
  private credentials = new Map<string, string>();
  spentSats = 0;

  constructor(
    private readonly budgetSats: number,
    private readonly albyToken: string | undefined = process.env.ALBY_ACCESS_TOKEN
  ) {}

  get remainingSats() {
    return this.budgetSats - this.spentSats;
  }

  async callWithPayment(
    url: string,
    options: RequestInit = {},
    maxPriceSats = Infinity
  ): Promise<PaidResponse> {
    const withAuth = (cred: string): RequestInit => ({
      ...options,
      headers: { ...(options.headers as Record<string, string>), Authorization: `L402 ${cred}` },
    });

    const cached = this.credentials.get(url);
    if (cached) {
      const res = await fetch(url, withAuth(cached));
      if (res.status !== 402 && res.status !== 401) return { response: res, paidSats: 0 };
      this.credentials.delete(url);
    }

    const challenge = await fetch(url, options);
    if (challenge.status !== 402) return { response: challenge, paidSats: 0 };

    const { macaroon, paymentRequest, paymentHash, amount } = await challenge.json();
    if (!macaroon || !paymentRequest || typeof amount !== "number") {
      throw new Error("Malformed L402 challenge from service");
    }
    if (amount > maxPriceSats) {
      throw new BudgetExceededError(
        `Service asked ${amount} sats but the listed price was ${maxPriceSats} sats - refusing to pay`
      );
    }
    if (amount > this.remainingSats) {
      throw new BudgetExceededError(
        `Payment of ${amount} sats would exceed the remaining budget (${this.remainingSats} sats)`
      );
    }

    const preimage = await this.pay(paymentRequest, macaroon, new URL(url).origin);
    this.spentSats += amount;

    const cred = `${macaroon}:${preimage}`;
    this.credentials.set(url, cred);
    return { response: await fetch(url, withAuth(cred)), paidSats: amount, paymentHash };
  }

  private async pay(invoice: string, macaroon: string, origin: string): Promise<string> {
    if (LIGHTNING_MODE === "alby") {
      if (!this.albyToken) throw new Error("Agent wallet has no ALBY_ACCESS_TOKEN");
      const res = await fetch("https://api.getalby.com/payments/bolt11", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.albyToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ invoice }),
      });
      if (!res.ok) throw new Error(`Lightning payment failed: HTTP ${res.status}`);
      const data = await res.json();
      if (!data.payment_preimage) throw new Error("Payment returned no preimage");
      return data.payment_preimage;
    }

    // Demo mode: simulated payment, no sats move.
    const res = await fetch(`${origin}/api/demo/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ macaroon }),
    });
    if (!res.ok) throw new Error(`Demo payment failed: HTTP ${res.status}`);
    const { preimage } = await res.json();
    return preimage;
  }
}
