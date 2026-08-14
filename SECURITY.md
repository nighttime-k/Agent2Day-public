# Security Policy

## Supported version

Security fixes are applied to the latest snapshot on the default branch.

## Reporting a vulnerability

Do not open a public issue containing exploit details, credentials, personal data, or production infrastructure information. Use GitHub's private vulnerability reporting/security advisory feature for this repository. Include affected paths, reproduction steps, impact, and a suggested remediation when possible.

## Secret handling

- Never commit `.env`, service-account JSON, private keys, provider tokens, GitHub tokens, Cloudflare R2 secrets, or exported n8n credentials.
- Start from `.env.example`; every value is a placeholder or local development default.
- Use separate development and production projects with least-privilege service accounts.
- Rotate a credential immediately if it appears in a commit, log, issue, workflow export, build artifact, or screenshot.
- Keep server-only values out of client-prefixed environment variables.

## Deployment checklist

Before deploying a fork, review Firebase rules, CORS origins, admin authorization, webhook authentication, rate limits, outbound URL handling, R2 bucket policy, CSP directives, logging redaction, and n8n execution-data retention. Run a secret scanner against the complete Git history and generated build artifacts.
