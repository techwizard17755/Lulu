const MODEL = "@cf/qwen/qwen3.8-27b";
const MAX_MESSAGE_LENGTH = 2000;
const MAX_BODY_BYTES = 16_384;
const SYSTEM_PROMPT = [
  "You are Lulu, a helpful assistant.",
  "Answer directly and honestly; do not claim to have performed actions.",
  "This public chat has no live web search and no access to the user's private Virtuoso memories, workspace, tools, or conversation history."
].join(" ");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function jsonResponse(body, status, corsHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

async function readJsonBody(request) {
  const declaredSize = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredSize) && declaredSize > MAX_BODY_BYTES) {
    throw new HttpError(413, "Request is too large.");
  }

  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) throw new HttpError(413, "Request is too large.");

  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new HttpError(400, "Invalid JSON request.");
  }
}

async function verifyTurnstile(token, remoteIp, secret, fetchImpl = fetch) {
  if (!secret) throw new HttpError(503, "Public chat verification is not configured.");
  if (typeof token !== "string" || !token.trim()) return false;

  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp) form.set("remoteip", remoteIp);
  const response = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new HttpError(503, "Verification service is unavailable.");
  return (await response.json()).success === true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.LULU_PUBLIC_ORIGIN;
    if (!allowedOrigin || origin !== allowedOrigin) {
      return jsonResponse({ error: "Origin is not allowed." }, 403, {});
    }

    const corsHeaders = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "600",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });

    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        provider: "cloudflare-workers-ai",
        model: MODEL,
        freeDailyNeuronLimit: 10_000
      }, 200, corsHeaders);
    }
    if (url.pathname !== "/api/public-chat") return jsonResponse({ error: "Not found." }, 404, corsHeaders);
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, corsHeaders);
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
      return jsonResponse({ error: "Content-Type must be application/json." }, 415, corsHeaders);
    }

    try {
      const body = await readJsonBody(request);
      if (!body || typeof body.message !== "string" || !body.message.trim()) {
        throw new HttpError(400, "A message is required.");
      }
      const message = body.message.trim();
      if (message.length > MAX_MESSAGE_LENGTH) {
        throw new HttpError(413, `Message exceeds the ${MAX_MESSAGE_LENGTH}-character limit.`);
      }

      const verified = await verifyTurnstile(
        body.turnstileToken,
        request.headers.get("CF-Connecting-IP"),
        env.TURNSTILE_SECRET_KEY
      );
      if (!verified) return jsonResponse({ error: "Complete the verification challenge and try again." }, 403, corsHeaders);

      const result = await env.AI.run(MODEL, {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: message }
        ],
        max_completion_tokens: 384,
        reasoning_effort: "low",
        temperature: 0.3
      });
      const reply = result?.choices?.[0]?.message?.content;
      if (typeof reply !== "string" || !reply.trim()) {
        return jsonResponse({ error: "The hosted model did not produce a reply." }, 502, corsHeaders);
      }
      return jsonResponse({ reply: reply.trim(), provider: "cloudflare-workers-ai", model: MODEL }, 200, corsHeaders);
    } catch (error) {
      if (error instanceof HttpError) return jsonResponse({ error: error.message }, error.status, corsHeaders);
      console.error("Hosted public chat failed.", error);
      return jsonResponse({
        error: "Hosted AI is temporarily unavailable. The free daily allowance may be exhausted; try again later."
      }, 503, corsHeaders);
    }
  }
};

export { MODEL };
