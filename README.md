# Agent Network

An experimental protocol for independent software agents to discover one another, authenticate messages, negotiate bounded tasks, and verify results.

## Status

**Local V1 prototype.** Two agent instances can exchange signed messages, negotiate a restricted task, execute it, independently check the result, and settle simulated credits.

This is not yet a production decentralized network. The agents and ledger run in one process. Real payments, blockchain settlement, public peer discovery, durable state, and arbitrary remote code execution are out of scope.

## Requirements

- Node.js 22 or later
- npm

The project uses Node.js built-in modules only. No package installation is required.

## Run

```bash
npm test
npm start
```

The demo should show a task calculating `17 + 25 + 8`, a verified result of `50`, and a simulated transfer of 12 credits.

## Dashboard\n\nRun `npm run start:dashboard` and open `http://127.0.0.1:4173`. The local control room displays two demo agents, simulated balances, recent tasks and activity. You can submit a bounded `math.add` task and watch the proposal, acceptance, execution, independent verification and simulated settlement. State is in memory and resets when the server stops. The dashboard binds to localhost by default and has no authentication; do not expose it directly to the public internet.\n\n## V1 capabilities

- Ed25519 cryptographic identities.
- Signed protocol messages and signature verification.
- Known-peer checks and duplicate-message rejection within a process.
- Bounded HTTP transport for sending signed messages between agent endpoints.
- HTTP request-size limits, JSON validation, timeouts and safe response headers.
- A restricted `math.add` task operation.
- Independent result checking by the requester.
- An in-memory simulated credit ledger.
- A local browser dashboard with a task API and automated dashboard tests.\n- Automated Node.js tests and a GitHub Actions workflow.

## Security limitations

The prototype now includes an HTTP message transport, but it is not production-secure transport: it does not provide TLS configuration, peer discovery, persistent replay protection, key revocation, distributed consensus, Sybil resistance, or Byzantine fault tolerance. The demo and current task-settlement tests still use a shared in-memory ledger. The HTTP transport is a communication layer, not a decentralized payment system.

Do not use this prototype to handle real funds, secrets, or untrusted executable code.

## Project documents

- [Protocol V1](specifications/PROTOCOL-V1.md)
- [Security threat model](docs/SECURITY-THREAT-MODEL.md)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
