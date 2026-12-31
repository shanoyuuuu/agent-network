import { randomUUID } from "node:crypto";
import { Agent } from "./agent.js";
import { SimulatedLedger } from "./ledger.js";

const ledger = new SimulatedLedger();
const requester = new Agent({
  name: "Requester",
  ledger,
  openingBalance: 100
});
const provider = new Agent({
  name: "Provider",
  ledger,
  openingBalance: 10,
  capabilities: ["math.add"]
});

requester.connect(provider);

const taskId = randomUUID();
const reward = 12;
const proposal = requester.createMessage(provider.id, "task.proposed", {
  taskId,
  operation: "math.add",
  input: [17, 25, 8],
  reward
});

const acceptance = provider.receive(proposal);
requester.receive(acceptance);

const resultMessage = provider.executeTask(taskId);
requester.receive(resultMessage);

const result = resultMessage.payload.result;
if (!provider.verifyResult(taskId, result)) {
  throw new Error("Independent result verification failed.");
}

const settlement = ledger.settleTask(taskId, requester.id, provider.id, reward);

console.log("Agent Network · local V1 demonstration");
console.log("---------------------------------------");
console.log(`Task: ${taskId}`);
console.log("Negotiation: accepted");
console.log("Operation: 17 + 25 + 8");
console.log(`Verified result: ${result}`);
console.log(`Simulated reward: ${settlement.amount} credits`);
console.log(`Requester balance: ${ledger.balanceOf(requester.id)}`);
console.log(`Provider balance: ${ledger.balanceOf(provider.id)}`);
console.log("\nNote: both agents and the simulated ledger run in one local process.");
