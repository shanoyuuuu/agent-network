# V1 Security Threat Model

## Assets

- Agent private signing keys.
- Integrity and authenticity of protocol messages.
- Correctness of task inputs and results.
- Integrity of the simulated credit ledger.
- Availability of the local demonstration.

## Trust assumptions

- The local process and its runtime are not compromised.
- Each agent's private key remains private.
- The peer public key installed by the local connection step is correct.
- The Node.js runtime and built-in cryptography implementation are trusted.

These assumptions are strong and are not suitable for an open public network.

## Controls implemented

- Ed25519 signatures authenticate message contents against a known public key.
- Recipient and sender identifiers are checked.
- Messages older than the accepted time window are rejected.
- Duplicate message IDs are rejected within the current process.
- Task operations are allowlisted; arbitrary code is never evaluated.
- Inputs and rewards are type- and range-checked.
- The requester recomputes the expected result before simulated settlement.

## Known gaps

- No secure transport: messages are currently passed directly between local objects.
- No persistent replay cache: restarting an agent clears duplicate-message history.
- No key rotation, revocation, recovery, or secure key storage.
- No decentralized peer discovery or protection against malicious peer advertisements.
- No Sybil resistance, reputation guarantees, or collusion resistance.
- No durable or distributed ledger, consensus, or double-spend protection across nodes.
- No process isolation, CPU/memory quotas, deadlines, or network rate limiting.
- No formal canonical JSON standard or cross-implementation test vectors.
- The local ledger and agents share one process and trust boundary.

## Security posture

This is an educational prototype only. Do not use it to store secrets, execute untrusted code, or transfer real value. Passing the current tests does not establish production security.
