import { randomUUID } from "node:crypto";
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
    if (typeof name !== "string" || !name.trim()) throw new TypeError("Agent name is required.");
    if (!ledger || typeof ledger.register !== "function") throw new TypeError("A ledger is required.");

    this.name = name.trim();
    this.identity = AgentIdentity.generate();
    this.ledger = ledger;
    this.capabilities = new Set(capabilities);
    this.peers = new Map();
    this.seenMessages = new Set();
    this.inboundTasks = new Map();
    this.outboundTasks = new Map();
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
    if (!this.peers.has(to)) throw new Error("Cannot message an unknown peer.");
    return createMessage(this.identity, to, type, payload);
  }

  proposeTask(to, { operation, input, reward, taskId = randomUUID() }) {
    if (!this.peers.has(to)) throw new Error("Cannot message an unknown peer.");
    if (typeof taskId !== "string" || !taskId) throw new Error("Invalid task ID.");
    if (operation !== "math.add" || !isValidAddInput(input)) {
      throw new Error("Unsupported operation or invalid input.");
    }
    if (!Number.isSafeInteger(reward) || reward <= 0) {
      throw new Error("Reward must be a positive safe integer.");
    }
    if (this.outboundTasks.has(taskId)) throw new Error("Task ID already exists.");

    this.ledger.reserve(taskId, this.id, to, reward);
    this.outboundTasks.set(taskId, {
      providerId: to,
      operation,
      input: [...input],
      reward,
      status: "proposed"
    });

    try {
      return this.createMessage(to, "task.proposed", {
        taskId, operation, input: [...input], reward
      });
    } catch (error) {
      this.ledger.release(taskId, this.id);
      this.outboundTasks.delete(taskId);
      throw error;
    }
  }

  cancelTask(taskId) {
    const task = this.outboundTasks.get(taskId);
    if (!task || !["proposed", "accepted"].includes(task.status)) {
      throw new Error("Only a proposed or accepted task can be cancelled.");
    }
    this.ledger.release(taskId, this.id);
    task.status = "cancelled";
    return true;
  }

  receive(message) {
    if (!message || !this.peers.has(message.from)) {
      throw new Error("Message sender is not a known peer.");
    }
    if (message.to !== this.id) throw new Error("Message is addressed to another agent.");
    if (this.seenMessages.has(message.id)) throw new Error("Duplicate message rejected.");

    const publicKey = this.peers.get(message.from);
    if (!verifyMessage(message, message.from, publicKey)) {
      throw new Error("Message signature or protocol validation failed.");
    }
    if (!message.payload || typeof message.payload !== "object" || Array.isArray(message.payload)) {
      throw new Error("Message payload is invalid.");
    }

    let response;
    if (message.type === "task.proposed") {
      response = this.#receiveProposal(message);
    } else if (message.type === "task.accepted") {
      const task = this.outboundTasks.get(message.payload.taskId);
      if (!task || task.providerId !== message.from || task.status !== "proposed") {
        throw new Error("Unexpected task acceptance.");
      }
      const reservation = this.ledger.reservationOf(message.payload.taskId);
      if (!reservation || reservation.from !== this.id || reservation.to !== message.from) {
        throw new Error("Task reward reservation is missing or invalid.");
      }
      task.status = "accepted";
      response = { accepted: true, taskId: message.payload.taskId };
    } else if (message.type === "task.result") {
      const task = this.outboundTasks.get(message.payload.taskId);
      if (!task || task.providerId !== message.from || task.status !== "accepted") {
        throw new Error("Unexpected task result.");
      }
      if (message.payload.operation !== task.operation || !Number.isSafeInteger(message.payload.result)) {
        throw new Error("Task result payload is invalid.");
      }
      this.receivedResults.set(message.payload.taskId, message.payload);
      task.status = "result_received";
      response = { received: true, taskId: message.payload.taskId };
    } else {
      throw new Error("Unsupported message type.");
    }

    this.seenMessages.add(message.id);
    return response;
  }

  #receiveProposal(message) {
    const { taskId, operation, input, reward } = message.payload;
    if (typeof taskId !== "string" || !taskId) throw new Error("Invalid task ID.");
    if (this.inboundTasks.has(taskId)) throw new Error("Task already exists.");
    if (operation !== "math.add" || !this.capabilities.has(operation)) {
      throw new Error("Requested capability is not available.");
    }
    if (!isValidAddInput(input)) throw new Error("Invalid input for math.add.");
    if (!Number.isSafeInteger(reward) || reward <= 0) {
      throw new Error("Reward must be a positive safe integer.");
    }

    const reservation = this.ledger.reservationOf(taskId);
    if (!reservation
      || reservation.from !== message.from
      || reservation.to !== this.id
      || reservation.amount !== reward) {
      throw new Error("Requester has not reserved the exact task reward.");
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

    const result = task.input.reduce((sum, value) => sum + value, 0);
    if (!Number.isSafeInteger(result)) throw new Error("Result exceeds the safe integer range.");
    task.status = "completed";

    return this.createMessage(task.requesterId, "task.result", {
      taskId, operation: task.operation, result
    });
  }

  verifyResult(taskId) {
    const task = this.outboundTasks.get(taskId);
    const received = this.receivedResults.get(taskId);
    if (!task || task.status !== "result_received" || !received) return false;
    if (received.operation !== task.operation || !Number.isSafeInteger(received.result)) return false;
    const expected = task.input.reduce((sum, value) => sum + value, 0);
    return Number.isSafeInteger(expected) && received.result === expected;
  }

  settleVerifiedTask(taskId) {
    const task = this.outboundTasks.get(taskId);
    if (!task || task.status !== "result_received" || !this.verifyResult(taskId)) {
      throw new Error("Task result has not been independently verified.");
    }
    const settlement = this.ledger.settleTask(taskId, this.id, task.providerId, task.reward);
    task.status = "settled";
    return settlement;
  }
}
