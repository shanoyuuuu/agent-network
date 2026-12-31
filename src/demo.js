import { Agent } from "./agent.js";
import { SimulatedLedger } from "./ledger.js";

const ledger = new SimulatedLedger();
const requester = new Agent({ name: "Requester", ledger, openingBalance: 100 });
const provider = new Agent({
  name: "Provider",
  ledger,
  openingBalance: 10,
  capabilities: ["math.add"]
});

requester.connect(provider);

const taskId = "demo-task-001";
const reward = 12;
const proposal = requester.proposeTask(provider.id, {
  taskId,
  operation: "math.add",
  input: [17, 25, 8],
  reward
});

const acceptance = provider.receive(proposal);
requester.receive(acceptance);

const resultMessage = provider.executeTask(taskId);
requester.receive(resultMessage);

if (!requester.verifyResult(taskId)) {
  throw new Error("Independent result verification failed.");
}

const settlement = requester.settleVerifiedTask(taskId);

console.log("Agent Network · local V1 demonstration");
console.log("---------------------------------------");
console.log(`Task: ${taskId}`);
console.log("Negotiation: accepted");
console.log("Operation: 17 + 25 + 8");
console.log(`Verified result: ${resultMessage.payload.result}`);
console.log(`Simulated reward: ${settlement.amount} credits`);
console.log(`Requester balance: ${ledger.balanceOf(requester.id)}`);
console.log(`Provider balance: ${ledger.balanceOf(provider.id)}`);
console.log("\nNote: both agents and the simulated ledger run in one local process.");
