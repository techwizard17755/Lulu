# Lulu public AI (Cloudflare Workers AI)

This Worker provides real public inference without running Virtuoso or a GPU on the visitor's PC. It uses Cloudflare-hosted **Qwen 3.8 27B** through the Workers AI binding. This is not the local `qwen2.5:3b` model and does not connect to Virtuoso's private memory, workspace, tools, or chat history. Public messages are sent to Cloudflare for inference.

The Cloudflare Workers Free plan currently includes 10,000 Workers AI Neurons per day. This Worker does not configure paid billing or an AI Gateway. Requests fail when the free daily allowance is exhausted; do not upgrade the account if you need a strict $0 limit. See Cloudflare's [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [Qwen 3.8 model details](https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/).

## Deploy

1. Keep the Cloudflare account on the Workers Free plan. If Wrangler asks, register the account's `workers.dev` subdomain in the Cloudflare dashboard; a custom domain is not required.
2. In Cloudflare Turnstile, create a widget for `techwizard17755.github.io` and leave the recommended Managed mode selected.
3. From this directory, run `npm install`, then authenticate Wrangler with `npm run login`. The login command requests only account read, user read, Worker management, Worker script deployment, and Workers AI permissions; it does not request billing or Pages access.
4. Deploy with `npm run deploy`. The resulting `workers.dev` URL is the API base URL.
5. Store the Turnstile secret as a Worker secret with `npm run set-turnstile-secret`. Never put the secret key in the frontend.
6. In `Lulu/wwwroot/config.js`, set `apiBaseUrl` to the HTTPS Worker URL and `turnstileSiteKey` to the widget's public site key.
7. Publish the Lulu `wwwroot` site. The page checks `/api/health`, reports whether the hosted service is reachable, and displays a notice that hosted chat uses Cloudflare's model.

The Worker does not configure paid billing or an AI Gateway. Do not upgrade the account if you need to keep a strict $0 limit.

## Verify

Run `node --test worker.test.mjs` from this directory. After deployment, open `https://YOUR-WORKER.workers.dev/api/health` from the Lulu site and send a short message through the chat. The Worker accepts only Lulu's configured HTTPS origin, requires Turnstile, caps input at 2,000 characters, sends no history or tools, and limits generated output to 384 tokens.
