# Multi-tenant isolation: shared schema with Row Level Security

All Organizations share a single PostgreSQL schema. Every table carries an `organization_id` column, and PostgreSQL Row Level Security (RLS) policies enforce that no query can read or write rows belonging to a different Organization. Isolation is enforced at the database level, not only the application level.

## Considered Options

- **Separate schema per Organization** — strong isolation but requires migrations to run once per schema; becomes operationally expensive as the Organization count grows.
- **Separate database per Organization** — maximum isolation but extreme provisioning and operational overhead; unjustified for a SaaS apartment management product.

## Consequences

- Adding a new Organization is a single row insert — no schema provisioning required.
- Database migrations run once globally, not per Organization.
- Security depends on RLS policies being correctly and completely defined. Every new table must have an RLS policy; a missing policy is a data leak. A test suite must verify cross-Organization isolation.
- The application layer must always set the correct `organization_id` context before executing queries.
