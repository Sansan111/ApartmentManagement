# Apartment Management Platform

A SaaS platform that lets apartment businesses manage their properties, tenants, billing, maintenance, and communications through a web admin dashboard and a tenant mobile app.

## Language

### SaaS Layer

**Organization**:
An apartment business that subscribes to the platform. The top-level unit of data isolation — every database row belongs to exactly one Organization, enforced via PostgreSQL Row Level Security (see ADR-0001).
_Avoid_: Tenant (reserved for the residential renter), Client, Customer, Account

**Owner**:
A user role within an Organization with full access — building configuration, billing, financial reports, and staff management.

**Staff**:
A user role within an Organization with operational access only — meter readings, maintenance, tenant chat. Cannot access financial summaries or building configuration.
_Avoid_: Manager (too vague; use Staff consistently in code)

### Onboarding

**Unit Auto-Generation**:
During Organization setup, an admin specifies a Building name, number of floors, and units per floor. The system generates Unit records pre-named using floor-prefixed numbering (e.g., 5 floors × 10 units = units 101–110, 201–210, … 501–510). Individual unit names can be edited afterward. Generation is uniform — all floors get the same unit count; surplus units can be deleted manually.

### Physical Hierarchy

**Organization → Building → Floor → Unit** is the strict physical hierarchy. An Organization has many Buildings; a Building has many Floors; a Floor has many Units.

**Building**:
A physical structure owned or managed by an Organization. Contains one or more Floors.

**Floor**:
A level within a Building. Contains one or more Units.

**Unit**:
A self-contained apartment that is the smallest rentable space. Has its own door, meter readings, and billing. One Unit has at most one active Contract at any time. Status: `Vacant` (no active Contract, available to rent) or `Occupied` (active Contract exists). Automatically transitions to `Vacant` when its Contract is Terminated.
_Avoid_: Room, Apartment (too generic)

**Tenant**:
A person who rents a Unit from an Organization. Has access to the mobile app.
_Avoid_: Renter, Resident, Customer

### Tenancy & Billing

**Contract**:
The formal agreement between a Tenant and a Unit, created at move-in. Holds the locked monthly rent amount, deposit paid, start date, and end date. The active Contract is the source of truth for billing — an Invoice is always generated from the Contract's rent amount, not the Unit's current base price. Status lifecycle: `Active` → `Expired (Month-to-Month)` (end date passed, no action taken; billing continues) → `Terminated` (move-out completed, Settlement issued). Renewal creates a new Contract; the prior deposit can be rolled over rather than refunded and re-collected.
_Avoid_: Lease, Tenancy, Rental Agreement

**Move-in Invoice**:
A one-time invoice generated immediately when a Contract is created. Contains: prorated rent for the remaining days of the move-in month, plus the Deposit amount. Collected on the day the Contract is signed. Not the same as a regular monthly Invoice.

**Invoice**:
A recurring monthly bill auto-generated in Draft state on the 1st of each month for every active Contract. Contains: rent (from Contract), water charge (meter delta × rate snapshot), electricity charge (meter delta × rate snapshot), all Recurring Fees on the Contract, and any Ad-hoc Charges added before publishing. Admin reviews and publishes each Draft before tenants can see it. Once Published, an Invoice is immutable — it cannot be edited, only voided (see ADR-0002).
_Avoid_: Bill, Statement

**Invoice Status**:
Lifecycle: `Draft` (auto-generated, not yet visible to Tenant) → `Published` (visible to Tenant, awaiting payment) → `Paid` (Payment approved, Receipt issued).

**Meter Reading**:
An admin-entered current value for water or electricity on a Unit. The system calculates the charge as: (current reading − previous reading) × Organization's rate. The previous reading is fetched automatically. The move-in reading recorded at Contract creation is the baseline for the first monthly Invoice — it produces no charge on its own (delta = 0 at that point).

**Prorated Rent**:
The fractional rent charged on a Move-in Invoice when a Tenant moves in partway through a month. Calculated as: (monthly rent ÷ days in month) × remaining days in the month.

**Recurring Fee**:
A named, fixed monthly charge attached to a Contract (e.g., Parking, Wi-Fi, Furniture rental). Automatically included on every Invoice generated from that Contract.
_Avoid_: Add-on, Extra charge

**Ad-hoc Charge**:
A one-time charge added to a specific Invoice (e.g., late payment penalty, maintenance cost recovery). Not recurring. May be linked to a Maintenance Job.
_Avoid_: One-time fee, Extra

### Payments & Receipts

**Payment**:
A record of a Tenant settling an Invoice. Has a method (Bank Transfer or Cash) and a status that moves through the verification workflow.

**Transfer Slip**:
An image uploaded by the Tenant as proof of a bank transfer payment. Reviewed by an Owner or Staff before the Invoice is marked Paid.
_Avoid_: Proof of payment, Receipt (a Receipt is issued after approval, not before)

**Receipt**:
An official document automatically generated when a Payment is approved. Confirms the Invoice is settled. Viewable and downloadable by the Tenant in the mobile app.
_Avoid_: Confirmation, Invoice (an Invoice is the request; a Receipt is the proof of settlement)

**Payment Status**:
The lifecycle state of a Payment: `Unpaid` → `Pending Verification` (slip uploaded, awaiting admin review) → `Paid` (approved, Receipt issued). Bank Transfer payments that are rejected return to `Unpaid`.

### Communication & Notifications

**Parcel**:
A physical delivery logged by Staff when it arrives at reception for a Tenant. Records: Unit number, optional photo, optional note (e.g., carrier name). Status: `Awaiting Pickup` (Tenant notified via push notification) → `Collected` (Staff confirms pickup). Pending parcels are visible in the admin dashboard.

**Announcement**:
A one-way message broadcast from Owner or Staff to Tenants. Targeted at All Tenants, a specific Building, or a specific Floor. Delivered as a push notification AND persisted as a scrollable feed in the Tenant mobile app. Tenants cannot reply to Announcements.
_Avoid_: Notification (too generic), Message (reserved for Chat)

**Chat**:
A persistent, one-on-one message thread between a single Tenant and the admin team (Owner + Staff). Strictly Tenant ↔ Admin — Tenants cannot message each other. Supports image attachments. Acts as a unified support inbox: one thread per Tenant for all topics.
_Avoid_: Support ticket, Direct message

### Maintenance

**Maintenance Job**:
A record of a repair or service task for a Unit or a common area. Captures: location (Unit reference or free-text common area name), description, status, parts used, total cost, reporter identity, and optional photos. Can be created by a Tenant (via mobile app) or by Staff/Owner (via dashboard). Linked from Ad-hoc Charges and Deductions where relevant.

**Maintenance Job Status**:
Lifecycle: `Open` (reported, not yet actioned) → `In Progress` (Staff is working on it) → `Resolved` (work complete).

**Parts Requisition**:
A list of materials and components used in a Maintenance Job, with quantities and costs. Used to track operational expenses per job.
_Avoid_: Inventory item, Stock request

## Example Dialogue

> **Dev:** When a new Organization signs up and adds their building, what exactly gets created in the database?
>
> **Domain expert:** The Organization record comes first — that's the SaaS customer. Then they create a Building under it, add Floors, and auto-generate Units. At that point all Units are Vacant. No Tenants exist yet.
>
> **Dev:** When does a Tenant get created?
>
> **Domain expert:** When an Owner creates a Contract. The Contract links a Tenant to a Unit, locks in the rent amount, records the deposit paid, and logs the move-in meter readings as baselines. The system immediately generates a Move-in Invoice for the prorated rent plus deposit. The Unit becomes Occupied.
>
> **Dev:** If the Owner raises the Unit's price next month, does the existing tenant's rent change?
>
> **Domain expert:** No. The rent lives on the Contract, not the Unit. The Unit's base price is just a suggestion for the next Contract. Existing Contracts are never touched.
>
> **Dev:** What does the 1st of the month trigger?
>
> **Domain expert:** Draft Invoices are auto-generated for every active Contract — including Expired Month-to-Month ones. The Owner reviews each Draft, inputs the current water and electricity Meter Readings, adds any Ad-hoc Charges, then publishes. The system calculates utility charges using the delta from the previous reading times the Organization's current rate, and stores that rate as a snapshot on the Invoice.
>
> **Dev:** A tenant sends a Transfer Slip. Is that the Receipt?
>
> **Domain expert:** No — a Transfer Slip is what the Tenant submits as evidence of payment. It puts the Invoice into Pending Verification. The Receipt is what the system generates after an Owner or Staff approves. The Tenant downloads the Receipt; they never "download" the Transfer Slip back.
>
> **Dev:** At move-out, the Tenant owes two months of unpaid Invoices. The deposit is 5,000 THB, the damage Deductions are 1,000 THB, and the outstanding Invoice total is 3,200 THB. What does the Settlement return?
>
> **Domain expert:** 5,000 − 1,000 − 3,200 = 800 THB returned to the Tenant. If the numbers had gone negative, the Tenant would owe the Organization the shortfall.

### Move-out & Settlement

**Deposit**:
An amount paid by the Tenant at Contract signing, held by the Organization. Returned at move-out minus Deductions and any outstanding Invoice balances.

**Deduction**:
A line item subtracted from the Deposit at move-out. Either linked to a Maintenance Job (for repairs) or entered as free text with an amount (for simple items like cleaning fees or lost keys).

**Settlement**:
The final financial calculation performed when a Contract ends. Formula: Deposit − Deductions (physical damage) − outstanding Invoice balances = amount returned to Tenant. A negative result means the Tenant owes money beyond the deposit.
_Avoid_: Move-out calculation, Final bill
