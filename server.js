"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const host = "127.0.0.1";
const port = Number(process.env.LULU_PORT || 5401);
const virtuosoUrl = process.env.VIRTUOSO_URL || "http://127.0.0.1:3210";
const root = path.join(__dirname, "wwwroot");

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

async function proxy(req, res, upstreamPath) {
  try {
    let body = "";
    for await (const chunk of req) body += chunk;
    const response = await fetch(`${virtuosoUrl}${upstreamPath}`, {
      method: req.method,
      headers: { "Content-Type": "application/json" },
      body: req.method === "POST" ? body : undefined,
      signal: AbortSignal.timeout(300000)
    });
    const text = await response.text();
    res.writeHead(response.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(text);
  } catch (error) {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Virtuoso is unavailable.", details: error.message }));
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${host}:${port}`);

  if (url.pathname === "/api/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ status: "ok", name: "Lulu", host: "local-node", virtuosoUrl }));
    return;
  }
  if (url.pathname === "/api/chat" && req.method === "POST") {
    await proxy(req, res, "/api/chat");
    return;
  }
  if (url.pathname === "/api/profile" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      name: "Lulu",
      role: "Personal assistant",
      note: "Lulu routes conversations to Virtuoso's local model. No independent consciousness or human beliefs are claimed."
    }));
    return;
  }
  if (url.pathname === "/api/history" && req.method === "GET") {
    try {
      const response = await fetch(`${virtuosoUrl}/api/state`, { signal: AbortSignal.timeout(10000) });
      const data = await response.json();
      const tasks = Array.isArray(data.state?.tasks) ? data.state.tasks : [];
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(tasks.map(task => [
        { role: "user", content: task.message, createdAt: task.createdAt },
        { role: "assistant", content: task.reply, createdAt: task.createdAt }
      ]).flat().reverse()));
    } catch (error) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Conversation history is unavailable.", details: error.message }));
    }
    return;
  }

  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const target = path.resolve(root, "." + pathname);
  if (target !== root && !target.startsWith(root + path.sep)) {
    res.writeHead(403); res.end("Forbidden"); return;
  }

  fs.readFile(target, (error, body) => {
    if (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 500);
      res.end(error.code === "ENOENT" ? "Not found" : "Server error");
      return;
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(target).toLowerCase() || ""] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(body);
  });
});

server.listen(port, host, () => console.log(`Lulu listening at http://${host}:${port}`));
