# Security and data handling

- Never commit API keys, service-role keys, LiveKit secrets, payment secrets, personal tokens or production environment files.
- Public frontend environment variables are not secret. Privileged service credentials must remain in server-side secret stores.
- Local audio loading in the initial workspace is local-only; do not upload track files without explicit product consent and a documented feature.
- Future APIs must authenticate every request, authorize every resource, validate input, rate-limit abuse and record security-relevant audit events.
- Supabase access must use least-privilege policies and row-level security. Never ship a service-role key to the client.
- LiveKit tokens must be short-lived and issued by a trusted backend after membership/permission checks.
- Third-party resource files must be reviewed for malware, provenance, licensing and compatibility before execution or redistribution.
- Native plug-ins require signed manifests, explicit permissions, compatibility checks and process isolation where feasible.
- Security incidents, unsupported codecs, device failures and cloud outages must fail safely without corrupting local music libraries or interrupting unrelated playback.
