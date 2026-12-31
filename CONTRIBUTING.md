# Contributing

Thanks for taking an interest in Agent Network.

## Before changing code

- Keep protocol behavior explicit and documented.
- Prefer small, reviewable changes.
- Never introduce arbitrary remote code execution.
- Never add real payment handling to the local prototype.
- Add tests for security-sensitive behavior and failure cases.

## Development requirements

- Node.js 22 or later
- npm (bundled with Node.js)

## Run locally

```bash
npm test
npm start
```

The project currently uses only Node.js built-in modules.

## Pull requests

Include:
- A concise explanation of the change.
- Tests that cover the behavior.
- Any protocol or security implications.
- Known limitations or migration notes.

Do not commit private keys, credentials, personal data, or production secrets.
