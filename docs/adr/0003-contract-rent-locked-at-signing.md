# Rent amount is locked on the Contract, not derived from the Unit's current price

Each Contract stores the agreed monthly rent amount at the time of signing. Monthly invoices are generated using the Contract's rent amount, not the Unit's current base price.

## Consequences

- An Owner can update a Unit's base price (e.g., to reflect market rates for new tenants) without affecting any existing Contract or historical Invoice.
- The Unit's base price is only a default suggestion when creating a new Contract — the admin can override it before signing.
- Developers must not replace the Contract's rent field with a live lookup to Unit.base_price, even if they appear to be the same value today.
