# Local Protocol V1

Status: experimental, local prototype.

## Message envelope

Every message contains:

- `version`: protocol version integer.
- `id`: unique message identifier.
- `type`: message type.
- `from`: sender's public-key-derived agent identifier.
- `to`: recipient agent identifier.
- `timestamp`: Unix time in milliseconds.
- `payload`: message-type-specific data.
- `signature`: Ed25519 signature over the canonical JSON representation of all preceding fields.

The V1 implementation uses JSON serialization with a fixed field order in the signing function. A future interoperable protocol must define canonical serialization formally.

## Supported exchange

1. Requester proposes a task with operation, input, task ID and simulated reward.
2. Provider validates the sender, signature, recipient, timestamp, operation, input and reward availability.
3. Provider returns an acceptance message.
4. Provider executes only the allowlisted `math.add` operation.
5. Provider sends a signed result.
6. Requester independently recomputes the expected result.
7. Requester settles the simulated reward only if verification succeeds.

## Supported operation

### math.add

Input is an array containing 1 to 100 safe integers. The result is their sum, which must also be a safe integer.

No scripts, shell commands, modules, URLs, or user-supplied executable code are accepted.

## Current limitations

- The demo uses two agent objects in one process, not separate networked processes.
- Peer keys are exchanged by the local `connect` helper, not discovered or certified.
- Replay tracking is in-memory and is lost on restart.
- The simulated ledger is in-memory and shared by both agents.
- The protocol does not provide key revocation, secure transport, durable state, consensus, or Byzantine fault tolerance.
- This document is a prototype description, not a production security specification.

## HTTP transport

The optional Node.js HTTP adapter exposes:

- `GET /health`: basic process and agent identity status.
- `POST /v1/messages`: accepts a JSON-encoded signed protocol message.

The adapter enforces a 64 KiB request-body limit and requires the JSON content type. Message authenticity and protocol validation remain the responsibility of the receiving Agent instance.

The transport is intended for local development and controlled experiments. It does not configure TLS, authenticate a remote host before connecting, provide discovery, or protect traffic on an untrusted network. Deploying it publicly without a secure transport and stronger operational controls is not supported.
