# Published invoices are immutable and store a rate snapshot

Once an Invoice is published (moved out of Draft), it cannot be modified. The exact utility rates used to calculate water and electricity charges are stored directly on the Invoice record at generation time, not referenced live from the Organization's current settings.

## Consequences

- Changing the Organization's utility rates never affects historical invoices — only future Drafts pick up the new rate.
- The Invoice record is a permanent, auditable document. Tenants and admins can always see exactly how a charge was calculated, even years later.
- Developers must not normalize the rate out of the Invoice table to avoid "duplication" — the snapshot is intentional and load-bearing.
- If an invoice needs correction after publishing, it must be voided and a new one issued (rather than edited in place).
