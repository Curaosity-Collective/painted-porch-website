# Migrations from before this project's database (archived)

These 96 files, dated 2026-01-18 to 2026-05-05 20:30 UTC, used to sit in `supabase/migrations/`.
None of them ever ran on this site's production database: its migration history starts at
`20260505220525`, when the current Lovable Cloud project was created. They most likely came over
from the earlier Painted Porch project this site was built from `[INFER]`.

They were moved here on 2026-12-03 so that nothing that builds a database from
`supabase/migrations/` (a local reset, a fresh project, the move in `MIGRATION.md`) runs them.
Seven of the tables they create don't exist in production (`admin_audit_log`,
`admin_notifications`, `error_logs`, `failed_analyses`, `scoring_audit_log`,
`test_invoice_numbers`, `user_roles`).

Decision: PPS-DEC-0029, open item 11, resolved 2026-12-03. PPS Admin, approving the
recommendation to move them: "Yes, move them as recommended and merge both".

Kept for history only. Do not run them, and do not move them back.
