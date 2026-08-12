# Supabase backend

Production project: `yieztrbgvkzfcghaqfcs`.

This directory is the version-controlled source for Supabase migrations and Edge Functions changed from this point forward. Never commit service-role keys, access tokens, Meta credentials, webhook secrets, or Vault contents.

## Deployment rules

- Database changes must be additive or backward-compatible whenever possible and applied as named migrations.
- Edge Functions that use `verify_jwt = false` must perform their own authentication or be intentionally public (for example login/register/webhooks).
- GitHub `main` remains the application source of truth; Vercel deploys the frontend from `main`.
- Production database and Edge changes must be reflected here in the same work cycle so remote state does not drift from Git.
