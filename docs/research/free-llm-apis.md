# Free LLM API options research (Bakery take-home)

Checked: 2026-11-26. All prices, limits and terms below were read on that date from the cited pages unless stated otherwise. Markers are the same as in `llm-and-speech-free-tiers.md`: **[INFERENCE]** is my own reasoning, **[NOT FOUND]** means no primary source confirmed it, and **[UNVERIFIED]** marks user reports or anything else not confirmed on an official page. Gemini's own free tier is covered in that file and ruled out by its EEA clause, so it is not repeated here.

Load used for every check: 150 requests/day in bursts of 5/min, each about 5,000 input + 300 output tokens. That is about 5,300 tokens per request, 26,500 tokens in a burst minute and 795,000 tokens per day **[INFERENCE]**. Criteria: (1) no payment, ideally no card; (2) allowed in a public app used from the EEA; (3) limits cover the load; (4) JSON Schema output or a reliable JSON mode; (5) works with the AI SDK.

## Key facts

- **Only Vercel AI Gateway meets all five criteria, with two caveats.** Free credits require a valid payment method on the team (a card on file, which is not charged), and the current docs publish neither the credit amount nor the free-tier rate limits. Its free subset includes `openai/gpt-4.1-mini`, `openai/gpt-5-mini`, `google/gemini-2.5-flash-lite`, `mistral/mistral-small` and `alibaba/qwen3.7-flash`, but no Claude Haiku and no Gemini 3.x model.
- **Review-day cost at Gateway list prices:** USD 0.03 to 0.37 for 150 requests on those models **[INFERENCE]**, so even a small monthly credit covers it. The often-quoted "USD 5 every 30 days" is not on the live pages **[UNVERIFIED]**.
- **Hobby term:** Vercel's terms limit Hobby to "personal or non-commercial use" without defining it. An unpaid job-application demo for a fictional shop fits that reading **[INFERENCE]**, and the clause already covers the app's hosting.
- **Mistral fails criterion 1:** its docs say Free mode "doesn't include API access", and API keys need billing activation and pay-as-you-go.
- **Groq fails criterion 3 on paper:** free-plan text models allow 8K tokens/min and 200K tokens/day, which is about 1 request/min and 37/day at 5,300 tokens. Prompt caching on gpt-oss might stretch this, because cached tokens do not count toward limits.
- **Cerebras fails criterion 2:** the free tier is "not intended for production use". It is also a one-time USD 5 credit that needs a card and expires after 30 days.
- **Cloudflare Workers AI fails criterion 3 or 4:** 10,000 free neurons/day buy only 51 to 66 requests on the models documented for JSON mode. The models cheap enough for 150/day are not on the JSON-mode list.
- **OpenRouter fails criterion 3, or criterion 1:** free models allow 50 requests/day unless you have bought at least 10 credits.
- **Also excluded:** GitHub Models (retired on 30 Jul 2026), Cohere trial keys and NVIDIA's API catalog (no production use), Hugging Face (no free credits for free users), SambaNova (20 requests/day) and OpenAI's complimentary tokens (a positive balance is required).

## 1. Vercel AI Gateway (meets all five, with caveats)

- **Every team gets a free tier:** "Every Vercel team account gets access to both a free tier and a paid tier for AI Gateway Credits" (https://vercel.com/docs/ai-gateway/pricing, updated 8 Sep 2026). Personal accounts are now Hobby teams (https://vercel.com/docs/plans/hobby), so Hobby is included **[INFERENCE]**. The FAQ calls it "a monthly included credit, not an expiring trial" (https://vercel.com/docs/ai-gateway/faq). Credits start with your first Gateway request. Buying credits moves the team to the paid tier, after which "the monthly free credit no longer applies" (pricing page).
- **Amount and renewal:** none of the pricing, rate-limits, FAQ or getting-started pages, nor the landing page (https://vercel.com/ai-gateway), states an amount or a renewal date as served on 26 Nov 2026 **[NOT FOUND]**. Search-engine snippets of Vercel pages show "USD 5 every 30 days" **[UNVERIFIED]**. A community thread titled "AI Gateway $5 Monthly Free Credit Not Renewed" reports a Hobby team that missed its October credit (https://community.vercel.com/t/ai-gateway-5-monthly-free-credit-not-renewed/51695; I read only the title and snippet) **[UNVERIFIED]**.
- **Card:** "To use free AI Gateway Credits, add a valid payment method to your team" (https://vercel.com/docs/ai-gateway/getting-started, updated 2 Oct 2026). The link opens an add-credit-card dialog. Without a card, requests fail with 403 `customer_verification_required` (FAQ). Auto-reload is off by default (pricing page), and a team with no positive balance gets 402 (FAQ), so the card is not charged unless you buy credits **[INFERENCE]**.
- **Rate limits:** the free tier has "a lower limit per model". The page "describes behavior rather than fixed numbers" because "Limits can change", and the free tier cannot get higher limits. Going over returns 429, sometimes with `retry-after` (https://vercel.com/docs/ai-gateway/rate-limits). Per-model numbers: **[NOT FOUND]**; the docs say to ask Support from the dashboard.
- **Production use:** none of the pricing, rate-limits or FAQ pages restrict what free credits may be used for **[NOT FOUND]**.
- **Models:** "The free tier includes a subset of models, not the full catalog" (pricing page). I took the subset from the `availableToFreeTier` flags (the page's "Free Credit" column) in the page data of https://vercel.com/ai-gateway/models?freeTier=true. About 240 of 440 entries are flagged, many of them embedding, speech or image models. Prices, the `structured-output` tag and the `zdr`/`no_training` fields come from the public catalog at https://ai-gateway.vercel.sh/v1/models.

| Free-tier model | USD per 1M in / out | Per request | 150 requests | Catalog notes |
|---|---|---|---|---|
| `openai/gpt-4.1-mini` | 0.40 / 1.60 | 0.0025 | 0.37 | structured output; zdr all; no_training all |
| `openai/gpt-5-mini` | 0.25 / 2.00 | 0.0019 or more | 0.28 or more | reasoning tokens add output cost **[INFERENCE]** |
| `google/gemini-2.5-flash-lite` | 0.10 / 0.40 | 0.0006 | 0.09 | structured output; zdr some; regions eu, us |
| `mistral/mistral-small` | 0.15 / 0.60 | 0.0009 | 0.14 | structured output; zdr all; no_training all |
| `alibaba/qwen3.7-flash` | 0.03 / 0.13 | 0.0002 | 0.03 | structured output; zdr all; no_training all |
| `openai/gpt-oss-120b` | 0.10 / 0.50 | 0.0007 | 0.10 | structured output; zdr some |

- **Other free-tier text models:** `openai/gpt-5-nano`, `gpt-4.1-nano`, `gpt-4o-mini`, `mistral/ministral-14b`, `amazon/nova-lite`, `deepseek/deepseek-v3.1` and `zai/glm-4.7-flash`.
- **Not in the free subset:** `anthropic/claude-haiku-5.5` (0.10 / 0.50), `google/gemini-3.5-flash-lite` (0.30 / 2.50) and every Gemini 3.x model.
- **Avoid the promotional "Free" models** such as `nvidia/nemotron-3.5-lightning-free` and `stealth/glyph-cluster`, whose entries say the provider may keep prompts and outputs (same models page).
- **Other free-tier restrictions (pricing page):** per-request Zero Data Retention needs "Pro, Enterprise, or purchased credits". EU regional endpoints are Pro and Enterprise only, and Hobby requests to them fail with 403. BYOK needs the paid tier.
- **Data:** Vercel does not train on prompts and does not keep prompt or response content. What the upstream provider does with the data is a separate question (FAQ).
- **Hobby clause:** "You shall only use the Services under a Hobby plan for your personal or non-commercial use" (https://vercel.com/legal/terms, §4, updated 19 Oct 2026). The terms do not define commercial use, and the "Examples of fair use" sections came back empty from https://vercel.com/docs/limits/fair-use-guidelines **[NOT FOUND]**. An unpaid job-application demo for a fictional bakery, with no sales, ads or payments, reads as non-commercial. The same clause already covers the app's Hobby hosting, so the Gateway adds no new exposure **[INFERENCE]**.
- **EEA:** I found no regional restriction in the Gateway docs I read **[NOT FOUND]**. Through the Gateway, Vercel is the API customer of Google or OpenAI, so Gemini's EEA "Paid Services" clause binds Vercel, not you **[INFERENCE]**.
- **AI SDK:** the FAQ lists the AI SDK as a supported path, and apps deployed on Vercel can authenticate with OIDC instead of an API key (FAQ). I did not open https://vercel.com/docs/ai-gateway/sdks-and-apis/ai-sdk.
- **Model to try first:** `openai/gpt-4.1-mini`. It is not a reasoning model, so latency and output length are predictable. OpenAI reports MMMLU 78.5% for 4.1 mini, 87.3% for GPT-4.1 and 66.9% for 4.1 nano, but names no languages (https://openai.com/index/gpt-4-1/). Evidence for Czech, Slovak, Ukrainian, Russian and Vietnamese: **[NOT FOUND]**. Second choice: `google/gemini-2.5-flash-lite`, the same family as the paid fallback. Cheapest: `alibaba/qwen3.7-flash`.

## 2. Mistral AI (fails criterion 1)

- **Docs:** Free mode "doesn't include API access", and "Creating API keys and using the API require billing activation and pay-as-you-go" (https://docs.mistral.ai/admin/billing-usage/usage-limits, undated).
- **Conflicting sources:** a help-centre article dated 12 Aug 2026 calls Free mode "the default", with the lowest limits, "intended for evaluation and prototyping". It is unclear about API keys (https://help.mistral.ai/en/articles/698531-why-am-i-hitting-api-rate-limits-and-how-do-i-increase-them). A search result for the Mistral Vibe 2.0 post says free API use remains available on the Experiment plan (https://mistral.ai/news/mistral-vibe-2-0/, not opened) **[UNVERIFIED]**.
- **Stopped here:** I did not check the phone requirement, limits, models or training terms. Mistral models are still reachable at no cost through the Vercel Gateway (`mistral/mistral-small`, section 1).

## 3. Groq (fails criterion 3)

Free-plan limits, from the "Free Plan Limits" tab, which is the one rendered on the server (https://console.groq.com/docs/rate-limits). Limits apply per organization.

| Model | RPM | RPD | TPM | TPD |
|---|---|---|---|---|
| `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` | 30 | 1K | 8K | 200K |
| `openai/gpt-oss-safeguard-20b` | 3 | 1K | 2K | 200K |

- **Why it fails:** 200K TPD divided by 5,300 tokens is about 37 requests a day, and 8K TPM fits one request a minute **[INFERENCE]**.
- **Caching loophole:** prompt caching is automatic on the three gpt-oss models. "Cached tokens do not count towards your rate limits", but they "are subtracted from your limits after processing". The cache expires "after 2 hours without use" (elsewhere the page says "a few hours"). Whether the free plan gets caching is not stated (https://console.groq.com/docs/prompt-caching) **[NOT FOUND]**. If about 4,500 prompt tokens hit the cache, a request counts about 800 tokens. That would allow about 250 requests a day and 10 a minute **[INFERENCE]**, but cache hits are not guaranteed.
- **JSON Schema:** strict mode (constrained decoding) on `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` and `meta-models/muse-spark-open`. The page's own comparison table lists only the two gpt-oss models. JSON object mode works on all models. Structured Outputs do not support streaming or tool use, and strict mode needs every property in `required` plus `additionalProperties: false` (https://console.groq.com/docs/structured-outputs).
- **Data:** nothing is retained by default. Inputs and outputs may be logged for up to 30 days for troubleshooting or abuse checks, and any customer can turn on Zero Data Retention. Data is stored in Google Cloud in the US, with standard contractual clauses for transfers (https://console.groq.com/docs/your-data).
- **Not confirmed:** whether a card is needed, whether the free plan allows production use, and EEA availability **[NOT FOUND]**. A search result says the agreement adds region-specific terms based on billing address (https://console.groq.com/docs/legal/contractual-framework-overview, not opened).
- **AI SDK:** there is an official Groq provider, with object generation for every listed model (https://ai-sdk.dev/providers/ai-sdk-providers).
- **Model to try:** `openai/gpt-oss-120b`, for strict JSON and caching. I did not check multilingual evidence.

## 4. Cerebras (fails criterion 2)

- **Terms:** the free tier is "For development, evaluation, and experimentation; not intended for production use". "Add a valid payment method to receive a one-time $5 promotional credit", which "expires 30 days after activation". Access pauses when the credit runs out, and you are not charged (https://www.cerebras.ai/pricing; the docs pricing URL redirects there).
- **Free Trial limits:** `gpt-oss-120b` gets 5 RPM, 30K uncached / 90K total TPM, and 1M tokens per hour and per day. `qwen-3.8-27b` gets 300 RPM and 150K uncached / 750K total TPM (750K is a temporary raise from 450K). Without a verified payment method, the API stays inactive (https://inference-docs.cerebras.ai/support/rate-limits).
- **JSON Schema:** strict mode on `qwen-3.8-27b` and `gpt-oss-120b` (shared inference). Not supported: `oneOf`, `allOf`, `pattern`, `format` and `minItems`/`maxItems`; schema text is capped at 5,000 characters (https://inference-docs.cerebras.ai/capabilities/structured-outputs).
- **AI SDK:** an official provider exists (AI SDK providers page). I did not check data or EEA terms.

## 5. Cloudflare Workers AI (fails criterion 3, or 4)

- **Allocation:** 10,000 neurons/day on both Workers Free and Workers Paid, reset at 00:00 UTC. On Free, further requests "fail with an error" (https://developers.cloudflare.com/workers-ai/platform/pricing/).
- **JSON mode:** set `response_format` to `json_object` or `json_schema`. It is documented for six models only: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `llama-3-8b-instruct`, `llama-3.1-8b-instruct`, `@hf/nousresearch/hermes-2-pro-mistral-7b`, `@hf/thebloke/deepseek-coder-6.7b-instruct-awq` and `@cf/deepseek-ai/deepseek-r1-distill-qwen-32b`. It is best effort: "Workers AI can't guarantee that the model responds according to the requested JSON Schema". Failures return "JSON Mode couldn't be met", and streaming is not supported (https://developers.cloudflare.com/workers-ai/features/json-mode/).
- **Neurons per request (5,000 in + 300 out), worked out from the pricing table [INFERENCE]:**

| Model | Neurons/request | Requests/day | JSON mode documented |
|---|---|---|---|
| `llama-3.3-70b-instruct-fp8-fast` | 195 | 51 | yes |
| `llama-3.1-8b-instruct` | 151 | 66 | yes |
| `llama-3.1-8b-instruct-fp8-fast` | 31 | 322 | no (only the non-fast variant is listed) |
| `gpt-oss-120b` / `gpt-oss-20b` | 180 / 99 | 55 / 101 | no |
| `mistral-small-3.1-24b-instruct` | 175 | 57 | no |
| `gemma-4-26b-a4b-it` | 54 | 186 | no |
| `glm-4.7-flash` | 38 | 260 | no |

- **Other models:** `qwen3-30b-a3b-fp8` (32 neurons) has been deprecated since 20 Nov 2026, and its page lists no JSON mode (https://developers.cloudflare.com/workers-ai/models/qwen3-30b-a3b-fp8/).
- **Not checked:** production terms, the card requirement and the AI SDK provider.

## 6. OpenRouter (fails criterion 3, or 1)

- **Limits on `:free` models:** 20 requests/min. 50 requests/day if you have bought fewer than 10 credits, 1,000/day with at least 10. A negative balance blocks free models too (https://openrouter.ai/docs/api-reference/limits).
- **Logging:** "There are separate settings for paid and free models", and opting out of training stops routing to providers that train. The page does not say whether free endpoints log prompts (https://openrouter.ai/docs/features/privacy-and-logging) **[NOT FOUND]**.
- **AI SDK:** OpenRouter is not in the AI SDK's official provider list.

## 7. Other providers

- **GitHub Models:** excluded. "As of July 30, 2026, GitHub Models has been fully retired" (https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models).
- **Cohere trial keys:** excluded (criterion 2). They are free, limited to 1,000 calls a month and 20 requests/min per chat model (https://docs.cohere.com/docs/rate-limits), and "not permitted to be used for production or commercial purposes" (https://cohere.com/pricing).
- **NVIDIA build/NIM:** excluded (criterion 2). Section 1.2 of the API Trial Terms grants access "for limited trial purposes only and without use of the API Service or Generated Content in production". Without a subscription, use is limited to "internal testing and evaluation purposes" (https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf, PDF dated 7 Oct 2025).
- **Hugging Face Inference Providers:** excluded (criterion 1). Free users get no monthly credits; PRO users get USD 2.00 (https://huggingface.co/docs/inference-providers/pricing).
- **SambaNova Cloud:** excluded (criterion 3). The Free Tier (no payment method linked) gives `gpt-oss-120b` and `gemma-4-31B-it` 20 RPM, 20 RPD and 200,000 TPD (https://docs.sambanova.ai/docs/en/models/rate-limits).
- **OpenAI complimentary tokens:** excluded (criterion 1). "Some organizations may qualify", and "You need a positive account balance to use OpenAI models and the free tokens". The program also means sharing your traffic with OpenAI. The article does not mention EEA eligibility (https://help.openai.com/en/articles/10306912-sharing-feedback-evaluation-and-fine-tuning-data-and-api-inputs-and-outputs-with-openai) **[NOT FOUND]**.

## Implications for the design

(Recommendations based on the facts above, not sourced claims.)

1. **One provider seam:** call the model through the AI SDK and keep the model ID in an env var (a Gateway string such as `openai/gpt-4.1-mini`). Switching to another free-tier model or to the paid Gemini fallback is then a config change.
2. **Never buy Gateway credits on this team:** any purchase ends the free tier. If the paid fallback is needed, pay Google directly (`@ai-sdk/google`, USD 5 prepay) and keep the Gateway free tier for development.
3. **Burst-test early:** add the card, send 10 requests in one minute with the real 5,000-token prompt, and record the 429s and the credit balance shown in the dashboard. The free-tier limits are unpublished and can change.
4. **Errors:** honour `retry-after` on 429 with bounded retries (the AI SDK retries twice by default, per the Gateway rate-limits page). Treat 402 and 403 as "free credit unavailable" and show a friendly message.
5. **One schema for every provider:** keep it flat, with every property required (nullable rather than optional) and `additionalProperties: false`. That satisfies the OpenAI, Groq and Cerebras strict modes and the Gemini subset. Still validate with zod.
6. **Personal data:** send only the request text and the catalog. Prefer models whose catalog entry shows `no_training: all`, because per-request ZDR is not available on free credits.
7. **Compare models with the eval set:** run it on `gpt-4.1-mini`, `gemini-2.5-flash-lite` and `qwen3.7-flash` through the Gateway and on the paid `gemini-3.5-flash-lite`, then pick by accuracy per language.

## Recommendation

- **Best zero-cost option:** the Vercel AI Gateway free tier with `openai/gpt-4.1-mini` (alternatives: `google/gemini-2.5-flash-lite`, `alibaba/qwen3.7-flash`). It works with the AI SDK, supports structured output, has no EEA restriction that I found, and a review day uses USD 0.03 to 0.37 of credit. The downsides are a card on the Vercel team (not charged) and unpublished limits.
- **Runner-up:** the Groq free plan with `openai/gpt-oss-120b`. It has strict JSON Schema and an official AI SDK provider, but it fits the load only if prompt caching keeps counted tokens under 8K/min and 200K/day. Use it for development or as a second key, not as the only backend on review day.
- **Fallback:** Gemini 3.5 Flash-Lite on the paid tier with the USD 5 prepay (about USD 0.34 per review day, see `llm-and-speech-free-tiers.md`). If the owner will not put a card on any account, nothing here covers the load reliably. Groq and Cloudflare Workers AI (`glm-4.7-flash`, about 260 requests/day, no documented JSON mode) are the only ones left, and neither one's card requirement was confirmed.
