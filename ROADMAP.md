# Roadmap

## V1 · Local protocol prototype

- [x] Ed25519 agent identities
- [x] Signed protocol messages
- [x] Known-peer authentication
- [x] Duplicate-message rejection within an agent process
- [x] Allowlisted deterministic task execution
- [x] Independent result verification
- [x] Simulated credit settlement
- [x] Automated tests
- [ ] Separate operating-system processes and authenticated transport
- [ ] Persistent task and replay state
- [ ] Formal protocol specification and threat model

## Later research

- Peer discovery without a central directory
- Secure transport and peer authentication
- Key rotation and revocation
- Capability descriptions and versioning
- Resource limits, quotas and cancellation
- Independent validation strategies
- Sybil resistance and reputation abuse
- Distributed ledger consistency and double-spend resistance
- Deployment, observability and operational recovery

## Explicitly out of scope for V1

- Real money or payment processing
- Blockchain integration
- Arbitrary code execution supplied by remote agents
- Production-grade decentralization or Byzantine fault tolerance
