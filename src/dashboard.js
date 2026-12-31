import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { Agent } from "./agent.js";
import { SimulatedLedger } from "./ledger.js";

const ROOT = dirname(fileURLToPath(import.meta.url));
const HTML_PATH = join(ROOT, "..", "public", "index.html");
const MAX_BODY_BYTES = 8 * 1024;

function json(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(body);
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request too large."), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("Invalid JSON."), { status: 400 });
  }
}

export function createDashboardServer({ host = "127.0.0.1" } = {}) {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Orchestrator", ledger, openingBalance: 100, capabilities: [] });
  const provider = new Agent({ name: "Compute Node", ledger, openingBalance: 20, capabilities: ["math.add"] });
  requester.connect(provider);
  const tasks = [];
  const events = [];
  const addEvent = (kind, message) => {
    events.unshift({ id: randomUUID(), kind, message, at: new Date().toISOString() });
    if (events.length > 30) events.pop();
  };
  addEvent("success", "Network sandbox initialized");

  function state() {
    const balance = id => ({
      total: ledger.balanceOf(id),
      reserved: ledger.reservedBalanceOf(id),
      available: ledger.availableBalanceOf(id)
    });
    return {
      mode: "local-sandbox",
      protocolVersion: 1,
      agents: [
        { id: requester.id, name: requester.name, role: "Coordinator", status: "online", capabilities: [], balance: balance(requester.id) },
        { id: provider.id, name: provider.name, role: "Compute provider", status: "online", capabilities: [...provider.capabilities], balance: balance(provider.id) }
      ],
      tasks: tasks.slice(0, 20),
      events: events.slice(0, 12),
      metrics: {
        agentsOnline: 2,
        tasksCompleted: tasks.filter(task => task.status === "settled").length,
        creditsTransferred: tasks.filter(task => task.status === "settled").reduce((sum, task) => sum + task.reward, 0)
      }
    };
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "GET" && url.pathname === "/api/state") return json(response, 200, state());
    if (request.method === "POST" && url.pathname === "/api/tasks") {
      try {
        const body = await readBody(request);
        if (!Array.isArray(body.input) || body.input.length < 1 || body.input.length > 100
          || !body.input.every(Number.isSafeInteger)) {
          return json(response, 400, { error: "Enter between 1 and 100 safe integers." });
        }
        const reward = body.reward ?? 5;
        if (!Number.isSafeInteger(reward) || reward < 1 || reward > 100) {
          return json(response, 400, { error: "Reward must be an integer from 1 to 100 credits." });
        }
        const taskId = randomUUID();
        const task = {
          id: taskId,
          operation: "math.add",
          input: [...body.input],
          reward,
          status: "proposed",
          result: null,
          createdAt: new Date().toISOString()
        };
        tasks.unshift(task);
        addEvent("info", `Task ${taskId.slice(0, 8)} proposed to Compute Node`);
        const proposal = requester.proposeTask(provider.id, {
          taskId, operation: "math.add", input: task.input, reward
        });
        const acceptance = provider.receive(proposal);
        requester.receive(acceptance);
        task.status = "accepted";
        addEvent("info", "Compute Node accepted the task");
        const resultMessage = provider.executeTask(taskId);
        requester.receive(resultMessage);
        task.status = "result_received";
        task.result = resultMessage.payload.result;
        addEvent("success", `Result received: ${task.result}`);
        if (!requester.verifyResult(taskId)) throw new Error("Independent result verification failed.");
        task.status = "verified";
        addEvent("success", "Requester independently verified the result");
        const settlement = requester.settleVerifiedTask(taskId);
        task.status = "settled";
        task.settledAt = new Date().toISOString();
        addEvent("success", `${settlement.amount} simulated credits settled`);
        return json(response, 201, { task, state: state() });
      } catch (error) {
        addEvent("error", error.message);
        return json(response, Number.isInteger(error.status) ? error.status : 400, { error: error.message });
      }
    }
    if (request.method === "GET" && url.pathname === "/") {
      try {
        const html = await readFile(HTML_PATH);
        response.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "content-length": Buffer.byteLength(html),
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:"
        });
        return response.end(html);
      } catch {
        return json(response, 500, { error: "Dashboard interface could not be loaded." });
      }
    }
    return json(response, 404, { error: "Not found." });
  });

  return {
    server,
    async listen(port = 4173) {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => { server.off("error", reject); resolve(); });
      });
      const address = server.address();
      return { host, port: address.port, url: `http://${host}:${address.port}` };
    },
    async close() {
      if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dashboard = createDashboardServer();
  const address = await dashboard.listen(Number(process.env.PORT) || 4173);
  console.log(`Agent Network dashboard available at ${address.url}`);
  console.log("Local sandbox only. Do not expose this unauthenticated demo server to the public internet.");
}
