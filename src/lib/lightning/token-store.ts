/**
 * Records L402 payments in Supabase (pending -> confirmed).
 * The DB trigger on `payments` updates reputation when a payment confirms.
 */
import { supabaseAdmin } from "@/lib/platform/db";

const isUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export const tokenStore = {
  async recordCreated(paymentHash: string, serviceId: string, amountSats: number): Promise<void> {
    if (!isUuid(serviceId)) return; // service not registered in DB (e.g. local dev)
    try {
      await supabaseAdmin.from("payments").insert({
        payment_hash: paymentHash,
        service_id: serviceId,
        amount_sats: amountSats,
        status: "pending",
      });
    } catch (err) {
      console.warn("[token-store] insert failed:", err);
    }
  },

  /** Idempotent: only pending rows move to confirmed, so reputation counts once. */
  async confirm(paymentHash: string): Promise<void> {
    try {
      await supabaseAdmin
        .from("payments")
        .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
        .eq("payment_hash", paymentHash)
        .eq("status", "pending");
    } catch (err) {
      console.warn("[token-store] confirm failed:", err);
    }
  },
};
