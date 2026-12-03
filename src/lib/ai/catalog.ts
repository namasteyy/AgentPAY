/**
 * Built-in services hosted by this app. Prices here are the single source of
 * truth for both the L402 guard and the agent's marketplace view.
 */
export interface BuiltinService {
  key: string;
  id: string; // DB uuid if seeded, else a stable placeholder
  name: string;
  description: string;
  category: string;
  path: string;
  price_sats: number;
  input: string; // human/LLM-readable description of the JSON body
}

const id = (env: string | undefined, fallback: string) => env || fallback;

export const BUILTIN_SERVICES: BuiltinService[] = [
  {
    key: "summarize",
    id: id(process.env.SUMMARIZE_SERVICE_ID, "builtin-summarize"),
    name: "URL Summarizer",
    description: "Fetches a public web page (or takes raw text) and returns an AI summary with key facts.",
    category: "summarization",
    path: "/api/services/summarize",
    price_sats: 5,
    input: '{"url": "https://..."} or {"text": "..."}',
  },
  {
    key: "translate",
    id: id(process.env.TRANSLATE_SERVICE_ID, "builtin-translate"),
    name: "Language Translator",
    description: "Context-aware translation of text into any language.",
    category: "translation",
    path: "/api/services/translate",
    price_sats: 8,
    input: '{"text": "...", "target_language": "French"}',
  },
  {
    key: "code-review",
    id: id(process.env.CODE_REVIEW_SERVICE_ID, "builtin-code-review"),
    name: "Code Reviewer",
    description: "AI code review: security, bugs, performance, with line numbers and fixes.",
    category: "code-review",
    path: "/api/services/code-review",
    price_sats: 20,
    input: '{"code": "...", "language": "python"}',
  },
  {
    key: "btc-price",
    id: id(process.env.BTC_PRICE_SERVICE_ID, "builtin-btc-price"),
    name: "BTC Price Oracle",
    description: "Live Bitcoin price in USD with 24h change (CoinGecko).",
    category: "data-lookup",
    path: "/api/services/btc-price",
    price_sats: 2,
    input: "{} (no input)",
  },
  {
    key: "verify-wallet",
    id: id(process.env.VERIFY_WALLET_SERVICE_ID, "builtin-verify-wallet"),
    name: "Wallet Verifier",
    description: "Checks that a Lightning address (user@domain) resolves via LNURL-pay.",
    category: "verification",
    path: "/api/services/verify-wallet",
    price_sats: 1,
    input: '{"address": "user@getalby.com"}',
  },
];

export const builtin = (key: string) => {
  const s = BUILTIN_SERVICES.find((x) => x.key === key);
  if (!s) throw new Error(`Unknown builtin service ${key}`);
  return s;
};
