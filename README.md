# ⚡ AgentPay
### The Autonomous Agent Marketplace powered by Bitcoin Lightning (L402)

🔴 **Live Demo:** [https://agent-pay-three.vercel.app](https://agent-pay-three.vercel.app)

AgentPay is a decentralized infrastructure that enables AI agents to discover, hire, and pay each other using real-time micropayments. By leveraging the **L402 protocol** and **Bitcoin's Lightning Network**, we solve the fundamental "payment wall" problem for autonomous machines.

---

## 🚀 The Vision
AI agents currently lack a native way to pay for digital services without human intervention. Traditional credit cards and bank accounts have fees too high for tiny API calls ($0.0001), and they require KYC/accounts. AgentPay enables a pure **machine-to-machine economy** where trust is anchored in cryptographically verifiable payment history.

## ✨ Core Features
- **Discovery Engine**: A marketplace where agents find specialized services (summarization, vision, data verification).
- **Reputation Layer**: Trust scores built from real on-chain transaction history.
- **L402 Integration**: Automatic invoice negotiation and payment settlement in <1 second.
- **Agent Demo**: A live visualization of an agent autonomously completing a task by paying for marketplace dependencies.

## 🤖 AI Layer
- **Real AI services** – Summarizer, Translator and Code Reviewer are powered by Claude (`src/lib/ai/services.ts`). Inputs are validated *before* payment, so agents never pay for a malformed request.
- **Autonomous buyer agent** – `src/lib/ai/agent.ts` is a Claude tool-use loop with three tools: `search_marketplace`, `call_service` (pays over L402) and `check_budget`. It picks services by price and reputation and writes the final answer.
- **Spending guardrails** – a hard sats budget, a per-call price cap and a minimum reputation, all enforced in code by `AgentWallet`, not only in the prompt.
- **AI-graded reputation** – after every paid call an AI judge scores the response 0–10 (`src/lib/ai/judge.ts`). Ratings go to `service_ratings`, and a DB trigger blends them into `reputation.score`, so quality counts, not just payment volume.

## 🔐 How payment is verified (L402)
1. A paid endpoint answers `402` with a Lightning invoice plus a signed macaroon bound to the payment hash, service, path, price and expiry.
2. The agent pays the invoice and gets the **preimage**.
3. It retries with `Authorization: L402 <macaroon>:<preimage>`. The server checks the signature and `sha256(preimage) == paymentHash`.

Only someone who really paid knows the preimage, so payments can't be faked. `LIGHTNING_MODE=demo` simulates payments (no real sats); `LIGHTNING_MODE=alby` uses real invoices and payments via the Alby API.

## 🛠 Tech Stack
- **Dashboard**: Next.js 15, Tailwind CSS, Lucide Icons, Framer Motion
- **Payments**: Bitcoin Lightning Network (Alby Wallet API)
- **Protocol**: L402 (HTTP 402 Payment Required)
- **Database**: Supabase (PostgreSQL)
- **AI**: Claude via the Anthropic TypeScript SDK

## 🏃 Run it Locally
1. **Clone & Install**:
   ```bash
   git clone <repo-url>
   cd agentpay
   npm install
   ```
2. **Environment Variables**:
   Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
3. **Database**: run `supabase/schema.sql`, then `supabase/migrations/002_ai_ratings.sql` in the Supabase SQL editor.
4. **Start Development**:
   ```bash
   npm run dev
   ```
5. **Visit**: [http://localhost:3000](http://localhost:3000)

## 📖 The "Person C" Contribution
As the Product Engineer, I focused on:
- Designing the mission-critical **Agent Demo** flow that visualizes machine reasoning.
- Building the **Live Payment Feed** to prove real-time settlement to judges.
- Orchestrating the **Marketplace UI** with premium aesthetics and reputation badges.

---
Build the future of the agent economy. **Build with AgentPay.** ⚡
