import test from "node:test";
import assert from "node:assert/strict";
import { AgentIdentity } from "../src/identity.js";
import { Agent } from "../src/agent.js";
import { SimulatedLedger } from "../src/ledger.js";

test("Ed25519 identity signs and verifies messages", () => {
  const identity = AgentIdentity.generate();
  const data = "agent-network-test";
  const signature = identity.sign(data);

  assert.equal(AgentIdentity.verify(data, signature, identity.publicKeyEncoded), true);
  assert.equal(AgentIdentity.verify("tampered", signature, identity.publicKeyEncoded), false);
});

test("two agents negotiate, execute, independently verify and settle a task", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 30 });
  const provider = new Agent({ name: "Provider", ledger, openingBalance: 0 });
  requester.connect(provider);

  const taskId = "test-task-001";
  const proposal = requester.proposeTask(provider.id, {
    taskId, operation: "math.add", input: [4, 5, 6], reward: 7
  });

  const acceptance = provider.receive(proposal);
  assert.equal(requester.receive(acceptance).accepted, true);

  const resultMessage = provider.executeTask(taskId);
  requester.receive(resultMessage);
  assert.equal(requester.verifyResult(taskId), true);

  const settlement = requester.settleVerifiedTask(taskId);
  assert.equal(settlement.fromBalance, 23);
  assert.equal(settlement.toBalance, 7);
  assert.equal(requester.outboundTasks.get(taskId).status, "settled");
});

test("duplicate messages are rejected", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 20 });
  const provider = new Agent({ name: "Provider", ledger });
  requester.connect(provider);

  const proposal = requester.proposeTask(provider.id, {
    taskId: "replay-test", operation: "math.add", input: [1, 2], reward: 2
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
    taskId: "unsupported-test", operation: "run.arbitrary.code", input: [], reward: 2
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

test("a requester cannot settle before a valid result is received", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 20 });
  const provider = new Agent({ name: "Provider", ledger });
  requester.connect(provider);
  requester.proposeTask(provider.id, {
    taskId: "premature-settlement", operation: "math.add", input: [1, 2], reward: 2
  });
  assert.throws(
    () => requester.settleVerifiedTask("premature-settlement"),
    /not been independently verified/
  );
});

test("task proposals reserve credits and prevent overspending", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 20 });
  const provider = new Agent({ name: "Provider", ledger });
  requester.connect(provider);

  requester.proposeTask(provider.id, {
    taskId: "reserved-15", operation: "math.add", input: [1, 2], reward: 15
  });

  assert.equal(ledger.balanceOf(requester.id), 20);
  assert.equal(ledger.reservedBalanceOf(requester.id), 15);
  assert.equal(ledger.availableBalanceOf(requester.id), 5);

  assert.throws(() => requester.proposeTask(provider.id, {
    taskId: "would-overspend", operation: "math.add", input: [3, 4], reward: 6
  }), /Insufficient available simulated credits/);
});

test("cancelling a proposed task releases its reservation", () => {
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "Requester", ledger, openingBalance: 20 });
  const provider = new Agent({ name: "Provider", ledger });
  requester.connect(provider);

  requester.proposeTask(provider.id, {
    taskId: "cancel-me", operation: "math.add", input: [1, 2], reward: 12
  });
  assert.equal(ledger.availableBalanceOf(requester.id), 8);

  requester.cancelTask("cancel-me");
  assert.equal(ledger.availableBalanceOf(requester.id), 20);
  assert.equal(requester.outboundTasks.get("cancel-me").status, "cancelled");
});

test("agents exchange signed messages over the HTTP transport", async () => {
  const { createAgentHttpServer, sendAgentMessage } = await import("../src/transport.js");
  const ledger = new SimulatedLedger();
  const requester = new Agent({ name: "HTTP requester", ledger, openingBalance: 25 });
  const provider = new Agent({ name: "HTTP provider", ledger });
  requester.connect(provider);

  const requesterEndpoint = createAgentHttpServer(requester);
  const providerEndpoint = createAgentHttpServer(provider);
  const requesterAddress = await requesterEndpoint.listen();
  const providerAddress = await providerEndpoint.listen();

  try {
    const proposal = requester.proposeTask(provider.id, {
      taskId: "http-task-001", operation: "math.add", input: [10, 20, 12], reward: 5
    });

    const acceptance = await sendAgentMessage(providerAddress.url, proposal);
    assert.equal(requester.receive(acceptance).accepted, true);

    const result = provider.executeTask("http-task-001");
    const acknowledgement = await sendAgentMessage(requesterAddress.url, result);
    assert.equal(acknowledgement.received, true);
    assert.equal(requester.verifyResult("http-task-001"), true);

    const settlement = requester.settleVerifiedTask("http-task-001");
    assert.equal(settlement.amount, 5);
  } finally {
    await Promise.all([requesterEndpoint.close(), providerEndpoint.close()]);
  }
});

test("HTTP transport rejects unknown routes and unsupported content types", async () => {
  const { createAgentHttpServer } = await import("../src/transport.js");
  const ledger = new SimulatedLedger();
  const agent = new Agent({ name: "HTTP agent", ledger });
  const endpoint = createAgentHttpServer(agent);
  const address = await endpoint.listen();

  try {
    const unknown = await fetch(address.url + "/unknown");
    assert.equal(unknown.status, 404);

    const wrongType = await fetch(address.url + "/v1/messages", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}"
    });
    assert.equal(wrongType.status, 415);
  } finally {
    await endpoint.close();
  }
});
