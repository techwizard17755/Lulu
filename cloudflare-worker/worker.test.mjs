import assert from "node:assert/strict";
import test from "node:test";
import worker, { MODEL } from "./worker.mjs";

const origin = "https://techwizard17755.github.io";

function post(body, requestOrigin = origin) {
  return new Request("https://worker.example/api/public-chat", {
    method: "POST",
    headers: { Origin: requestOrigin, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

test("rejects foreign origins before model invocation", async () => {
  let called = false;
  const response = await worker.fetch(post({ message: "hello" }, "https://invalid.example"), {
    LULU_PUBLIC_ORIGIN: origin,
    AI: { run: async () => { called = true; } }
  });

  assert.equal(response.status, 403);
  assert.equal(called, false);
});

test("rejects missing Turnstile tokens before model invocation", async () => {
  let called = false;
  const response = await worker.fetch(post({ message: "hello" }), {
    LULU_PUBLIC_ORIGIN: origin,
    TURNSTILE_SECRET_KEY: "secret",
    AI: { run: async () => { called = true; } }
  });

  assert.equal(response.status, 403);
  assert.equal(called, false);
});

test("requires a verified challenge before invoking the hosted model", async t => {
  const originalFetch = globalThis.fetch;
  let modelRequest;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(options.body.get("secret"), "secret");
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const response = await worker.fetch(post({ message: " hello ", turnstileToken: "verified" }), {
    LULU_PUBLIC_ORIGIN: origin,
    TURNSTILE_SECRET_KEY: "secret",
    AI: {
      run: async (model, input) => {
        modelRequest = { model, input };
        return { choices: [{ message: { content: "  Hello from the hosted model.  " } }] };
      }
    }
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  assert.deepEqual(await response.json(), {
    reply: "Hello from the hosted model.",
    provider: "cloudflare-workers-ai",
    model: MODEL
  });
  assert.equal(modelRequest.model, MODEL);
  assert.deepEqual(modelRequest.input.messages.map(item => item.role), ["system", "user"]);
  assert.equal(modelRequest.input.messages[1].content, "hello");
  assert.equal(modelRequest.input.max_completion_tokens, 384);
});

test("enforces input bounds before inference", async () => {
  let called = false;
  const response = await worker.fetch(post({ message: "x".repeat(2001), turnstileToken: "unused" }), {
    LULU_PUBLIC_ORIGIN: origin,
    TURNSTILE_SECRET_KEY: "secret",
    AI: { run: async () => { called = true; } }
  });

  assert.equal(response.status, 413);
  assert.equal(called, false);
});
