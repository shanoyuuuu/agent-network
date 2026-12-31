import { createServer } from "node:http";

const MAX_BODY_BYTES = 64 * 1024;

function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body exceeds the 64 KiB limit.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must contain valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

export function createAgentHttpServer(agent, { host = "127.0.0.1" } = {}) {
  if (!agent || typeof agent.receive !== "function") {
    throw new TypeError("A valid agent is required.");
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/health") {
      return sendJson(response, 200, {
        status: "ok",
        agentId: agent.id,
        protocolVersion: 1
      });
    }

    if (request.method !== "POST" || url.pathname !== "/v1/messages") {
      return sendJson(response, 404, { error: "Not found." });
    }

    if (!request.headers["content-type"]?.startsWith("application/json")) {
      return sendJson(response, 415, { error: "Content-Type must be application/json." });
    }

    try {
      const message = await readJson(request);
      const result = agent.receive(message);
      return sendJson(response, 200, { ok: true, result });
    } catch (error) {
      const status = Number.isInteger(error.statusCode) ? error.statusCode : 400;
      return sendJson(response, status, {
        error: status === 400 ? "Message rejected." : error.message
      });
    }
  });

  return {
    server,
    async listen(port = 0) {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.off("error", reject);
          resolve();
        });
      });
      const address = server.address();
      return { host, port: address.port, url: `http://${host}:${address.port}` };
    },
    async close() {
      if (!server.listening) return;
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    }
  };
}

export async function sendAgentMessage(url, message, { timeoutMs = 5000 } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) {
    throw new TypeError("timeoutMs must be between 1 and 60000.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(new URL("/v1/messages", url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
      signal: controller.signal
    });

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(body?.error ?? `Remote agent returned HTTP ${response.status}.`);
    }
    if (!body?.ok) throw new Error("Remote agent returned an invalid response.");
    return body.result;
  } finally {
    clearTimeout(timer);
  }
}
