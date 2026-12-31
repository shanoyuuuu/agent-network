import { AgentIdentity } from "./identity.js";
import { createMessage, verifyMessage } from "./protocol.js";

function isValidAddInput(input) {
  return Array.isArray(input)
    && input.length >= 1
    && input.length <= 100
    && input.every(Number.isSafeInteger);
}

export class Agent {
  constructor({ name, ledger, openingBalance = 0, capabilities = ["math.add"] }) {
    if (typeof name !== "string" || !name.trim()) {
      throw new TypeError("Agent name is required.");
    }
    this.name = name.trim();
    this.identity = AgentIdentity.generate();
    this.ledger = ledger;
    this.capabilities = new Set(capabilities);
    this.peers = new Map();
    this.seenMessages = new Set();
    this.inboundTasks = new Map();
    this.receivedResults = new Map();

    ledger.register(this.identity.id, openingBalance);
  }

  get id() {
    return this.identity.id;
  }

  connect(peer) {
    if (!(peer instanceof Agent) || peer.id === this.id) {
      throw new TypeError("A different Agent instance is required.");
    }
    this.peers.set(peer.id, peer.identity.publicKeyEncoded);
    peer.peers.set(this.id, this.identity.publicKeyEncoded);
  }

  createMessage(to, type, payload) {
    if (!this.peers.has(to)) {
      throw new Error("Cannot message an unknown peer.");
    }
    return createMessage(this.identity, to, type, payload);
  }

  receive(message) {
    if (!message || !this.peers.has(message.from)) {
      throw new Error("Message sender is not a known peer.");
    }
    if (message.to !== this.id) {
      throw new Error("Message is addressed to another agent.");
    }
    if (this.seenMessages.has(message.id)) {
      throw new Error("Duplicate message rejected.");
    }

    const publicKey = this.peers.get(message.from);
    if (!verifyMessage(message, message.from, publicKey)) {
      throw new Error("Message signature or protocol validation failed.");
    }

    this.seenMessages.add(message.id);

    if (message.type === "task.proposed") {
      return this.#receiveProposal(message);
    }
    if (message.type === "task.accepted") {
      return { accepted: true, taskId: message.payload.taskId };
    }
    if (message.type === "task.result") {
      this.receivedResults.set(message.payload.taskId, message.payload);
      return { received: true, taskId: message.payload.taskId };
    }

    throw new Error("Unsupported message type.");
  }

  #receiveProposal(message) {
    const { taskId, operation, input, reward } = message.payload ?? {};
    if (typeof taskId !== "string" || !taskId) throw new Error("Invalid task ID.");
    if (this.inboundTasks.has(taskId)) throw new Error("Task already exists.");
    if (operation !== "math.add" || !this.capabilities.has(operation)) {
      throw new Error("Requested capability is not available.");
    }
    if (!isValidAddInput(input)) throw new Error("Invalid input for math.add.");
    if (!Number.isSafeInteger(reward) || reward <= 0) {
      throw new Error("Reward must be a positive safe integer.");
    }
    if (!this.ledger.canTransfer(message.from, reward)) {
      throw new Error("Requester has insufficient simulated credits.");
    }

    this.inboundTasks.set(taskId, {
      requesterId: message.from,
      operation,
      input: [...input],
      reward,
      status: "accepted"
    });

    return this.createMessage(message.from, "task.accepted", { taskId });
  }

  executeTask(taskId) {
    const task = this.inboundTasks.get(taskId);
    if (!task || task.status !== "accepted") {
      throw new Error("Task is not accepted or does not exist.");
    }

    // Only the explicitly allowlisted operation is executable.
    const result = task.input.reduce((sum, value) => sum + value, 0);
    task.status = "completed";

    return this.createMessage(task.requesterId, "task.result", {
      taskId,
      operation: task.operation,
      result
    });
  }

  verifyResult(taskId, result) {
    const task = this.inboundTasks.get(taskId);
    if (!task || task.status !== "completed") return false;
    if (!Number.isSafeInteger(result)) return false;
    const expected = task.input.reduce((sum, value) => sum + value, 0);
    return result === expected;
  }
}
