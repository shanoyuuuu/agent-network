import test from "node:test";
import assert from "node:assert/strict";
import { AgentIdentity } from "../src/identity.js";
import { Agent } from "../src/agent.js";
import { SimulatedLedger } from "../src/ledger.js";

test("Ed25519 identity signs and verifies messages", () => {
  const identity = AgentIdentity.generate();
  const data = "agent-network-test";
  const signature = identity.sign(data);

  assert.equal(
    AgentIdentity.verify(data, signature, identity.publicKeyEncoded),
    true
  );
  assert.equal(
    AgentIdentity.verify("tampered", signature, identity.publicKeyEncoded),
    false
  );
});

test("two agents negotiate, execute, verify and settle a task", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 30 });
  const provider = new Agent({ name: "Provider", ledger, openingBalance: 0 });
  requester.connect(provider);

  const taskId = "test-task-001";
  const proposal = requester.createMessage(provider.id, "task.proposed", {
    taskId,
    operation: "math.add",
    input: [4, 5, 6],
    reward: 7
  });

  const acceptance = provider.receive(proposal);
  assert.equal(requester.receive(acceptance).accepted, true);

  const resultMessage = provider.executeTask(taskId);
  requester.receive(resultMessage);
  assert.equal(provider.verifyResult(taskId, resultMessage.payload.result), true);

  const settlement = ledger.settleTask(taskId, requester.id, provider.id, 7);
  assert.equal(settlement.fromBalance, 23);
  assert.equal(settlement.toBalance, 7);
});

test("duplicate messages are rejected", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 20 });
  const provider = new Agent({ name: "Provider", ledger });
  requester.connect(provider);

  const proposal = requester.createMessage(provider.id, "task.proposed", {
    taskId: "replay-test",
    operation: "math.add",
    input: [1, 2],
    reward: 2
  });

  provider.receive(proposal);
  assert.throws(() => provider.receive(proposal), /Duplicate message/);
});

test("unsupported operations are rejected", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 20 });
  const provider = new Agent({ name: "Provider", ledger });
  requester.connect(provider);

  const proposal = requester.createMessage(provider.id, "task.proposed", {
    taskId: "unsupported-test",
    operation: "run.arbitrary.code",
    input: [],
    reward: 2
  });

  assert.throws(() => provider.receive(proposal), /capability is not available/);
});

test("a task cannot be settled twice", () => {
  const ledger = new SimulatedLedger();
  ledger.register("alice", 10);
  ledger.register("bob", 0);
  ledger.settleTask("once", "alice", "bob", 3);
  assert.throws(() => ledger.settleTask("once", "alice", "bob", 3), /already been settled/);
});
