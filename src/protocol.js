import { randomUUID } from "node:crypto";
import { AgentIdentity } from "./identity.js";

export const PROTOCOL_VERSION = 1;

function messageBody(message) {
  return JSON.stringify({
    version: message.version,
    id: message.id,
    type: message.type,
    from: message.from,
    to: message.to,
    timestamp: message.timestamp,
    payload: message.payload
  });
}

export function createMessage(identity, to, type, payload) {
  if (!(identity instanceof AgentIdentity)) {
    throw new TypeError("A valid AgentIdentity is required.");
  }
  if (typeof to !== "string" || !to) {
    throw new TypeError("A recipient ID is required.");
  }
  if (typeof type !== "string" || !type) {
    throw new TypeError("A message type is required.");
  }

  const message = {
    version: PROTOCOL_VERSION,
    id: randomUUID(),
    type,
    from: identity.id,
    to,
    timestamp: Date.now(),
    payload
  };

  return {
    ...message,
    signature: identity.sign(messageBody(message))
  };
}

export function verifyMessage(message, expectedSenderId, expectedPublicKey) {
  if (!message || typeof message !== "object") return false;
  if (message.version !== PROTOCOL_VERSION) return false;
  if (typeof message.id !== "string" || typeof message.type !== "string") return false;
  if (message.from !== expectedSenderId) return false;
  if (typeof message.to !== "string" || typeof message.signature !== "string") return false;
  if (!Number.isSafeInteger(message.timestamp)) return false;

  const age = Math.abs(Date.now() - message.timestamp);
  if (age > 5 * 60 * 1000) return false;

  return AgentIdentity.verify(messageBody(message), message.signature, expectedPublicKey);
}
