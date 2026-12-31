# Agent Network

An experimental protocol for independent software agents to discover one another, authenticate messages, negotiate bounded tasks, and verify results.

## Status

**Prototype in development.** The first version is intended to run locally with two independent agents. It will use cryptographic identities and signed messages, a restricted task format, independent result verification, and simulated credits.

This repository does not yet implement a production decentralized network. The initial ledger is simulated, and real payments, blockchain settlement, public peer discovery, and arbitrary remote code execution are out of scope.

## V1 goals

- Give each agent an Ed25519 cryptographic identity.
- Authenticate signed protocol messages.
- Reject invalid and duplicate messages.
- Negotiate a small, allowlisted task.
- Execute the task in a constrained runtime.
- Verify the result independently.
- Track simulated credits for the demonstration.
- Include automated tests and clear security limitations.

## Development

Requirements and run instructions will be added with the first executable implementation.

## Security

Do not use this prototype to handle real funds, secrets, or untrusted executable code. It is an educational engineering prototype, not a production security system.
