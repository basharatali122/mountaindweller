-- MountainDweller v2 fix (2026-12-05): edge functions run as service_role.
-- The core schema granted table privileges to anon/authenticated only, so
-- upload-payment-proof failed at the deposit_requests insert with
-- "permission denied for table deposit_requests" (storage upload succeeded,
-- insert 403). delete-user and the Safepay functions need the same access.
-- service_role is the trusted backend role (bypasses RLS by design); grant
-- it full table access in public, plus default privileges for future tables.

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
