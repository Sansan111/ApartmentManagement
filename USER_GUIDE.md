# Apartment Management System — User Guide

## Table of Contents
1. [First-Time Setup](#1-first-time-setup)
2. [Buildings & Units](#2-buildings--units)
3. [Creating a Contract (Move-in)](#3-creating-a-contract-move-in)
4. [Meter Readings & Invoices](#4-meter-readings--invoices)
5. [Payments](#5-payments)
6. [Maintenance](#6-maintenance)
7. [Chat](#7-chat)
8. [Announcements](#8-announcements)
9. [Parcels](#9-parcels)
10. [Move-out Settlement](#10-move-out-settlement)
11. [Staff Management](#11-staff-management)
12. [Organization Settings](#12-organization-settings)
13. [Dashboard](#13-dashboard)

---

## 1. First-Time Setup

### Register your organization
1. Go to http://localhost:5173
2. Click **Register**
3. Fill in:
   - **Your name** — this becomes your Owner account name
   - **Email & password** — your login credentials
   - **Organization name** — your apartment business name (e.g. "Sunshine Apartments")
4. Click **Register** — you'll be logged in as **Owner**

### Set utility rates (do this before creating any contracts)
Go to **Settings** in the left sidebar and set:
- **Water rate** — price per unit (฿/unit)
- **Electricity rate** — price per unit (฿/unit)
- **Overdue threshold** — how many days after due date an invoice becomes overdue

---

## 2. Buildings & Units

### Add a building manually
1. Go to **Buildings & Units** → click **Add Building**
2. Enter the building name → **Save**
3. Inside the building, click **Add Floor** → enter the floor number
4. On each floor, click **Add Unit** → enter unit name and base price

### Auto-generate a full building
1. Click **Auto-generate Building**
2. Enter:
   - Building name
   - Number of floors
   - Units per floor
   - Base price per unit
3. Click **Generate** — units are named like 101, 102... 201, 202...

### Edit a unit
- Click on a building to open its detail page
- Click **Edit** next to any unit to change its name or base price

---

## 3. Creating a Contract (Move-in)

> A contract links a tenant to a unit. Creating one automatically generates the first invoice.

1. Go to **Contracts** → click **New Contract**
2. Fill in all sections:

### Unit
- Select a **vacant unit** from the dropdown

### Contract Terms
- **Start date** — move-in date
- **End date** — contract end date
- **Monthly rent** — auto-filled from unit base price (editable)
- **Deposit** — security deposit amount

### Move-in Meter Readings
- Enter the **water** and **electricity** meter readings on move-in day
- These are baseline readings — they produce no charge on the first invoice

### Recurring Fees
- Add any fixed monthly fees beyond rent (e.g. Parking ฿500, Internet ฿300)
- Click **+ Add fee** to add more rows

### Tenant Account
- Enter the tenant's name, email, phone, and an initial password
- A mobile app account is created automatically — the tenant uses this to log in on their phone

3. Click **Create Contract**
   - The unit status changes to **Occupied**
   - A **Move-in Invoice** is generated (prorated rent for the first partial month)

---

## 4. Meter Readings & Invoices

### Monthly workflow

**On the 1st of each month** the system auto-generates draft invoices for all active contracts. Your monthly job is:

#### Step 1 — Enter meter readings
1. Go to **Meter Readings**
2. You'll see all invoices waiting for readings, one at a time
3. For each unit, enter the current **water** and **electricity** readings
4. The system shows you a live charge preview
5. Click **Save & Next** to move to the next unit

#### Step 2 — Publish invoices
1. Go to **Invoices**
2. Filter by **Draft**
3. Click into each invoice → click **Publish**
4. The tenant can now see the invoice on their mobile app

### Add an ad-hoc charge
- Open any **Draft** invoice
- Scroll to **Add Ad-hoc Charge**
- Enter a description and amount → **Add**
- This appears as a line item on the invoice

### Manually generate invoices
- Go to **Invoices** → click **Generate This Month's Invoices**
- Useful if the auto-generation didn't run or you want to trigger it early

### Void an invoice
- Open the invoice → click **Void**
- Enter a reason → confirm
- A voided invoice is permanently cancelled

---

## 5. Payments

### Tenant pays by bank transfer
The tenant uploads a transfer slip on their mobile app. It appears in your queue.

1. Go to **Payments** — you'll see pending verifications
2. Click **View Slip** to see the transfer image
3. Click **Approve** → a PDF receipt is generated and sent to the tenant
4. Click **Reject** (with a reason) → the invoice goes back to published

### Record a cash payment
1. Go to **Payments** → click **Record Cash Payment**
2. Select the invoice, enter amount → **Confirm**
3. A receipt is generated immediately

---

## 6. Maintenance

### Tenant submits a request (mobile app)
Tenants report issues from the app. You see them appear in **Maintenance**.

### Admin workflow
1. Go to **Maintenance** — see all open jobs
2. Click on a job to open the detail page
3. Click **Mark In Progress** when work begins
4. Add **Parts** used (name, quantity, unit cost) — total cost is calculated automatically
5. Click **Mark Resolved** when done — the tenant is notified

### Create a job yourself
1. Click **New Job** on the Maintenance page
2. Select unit or enter a common area name
3. Describe the issue → **Submit**

---

## 7. Chat

- Go to **Chat** — see all tenant conversations in the left panel
- Click a conversation to open it
- Type a message and hit **Send**
- New messages appear in real time (unread count badge on the left)
- Tenants message you from the mobile app

---

## 8. Announcements

### Send an announcement
1. Go to **Announcements** → click **New Announcement**
2. Enter **Title** and **Message**
3. Choose the **Audience**:
   - **All Tenants** — everyone in your organization
   - **Specific Building** — select a building
   - **Specific Floor** — select building then floor
4. Click **Send** — tenants receive a push notification

Past announcements are shown as a feed, newest first.

---

## 9. Parcels

### Log a parcel arrival
1. Go to **Parcels** → click **Log Arrival**
2. Select the **unit** the parcel is for
3. Add an optional note (e.g. "DHL, large box")
4. Click **Log** — the tenant is notified to pick it up

### Mark as collected
- On the Parcels page, find the parcel in **Awaiting Pickup**
- Click **Collected** when the tenant picks it up
- Switch to the **Collected** tab to see history

---

## 10. Move-out Settlement

> This is irreversible. It terminates the contract and marks the unit vacant.

1. Go to **Contracts** → open the active contract
2. Click **Move-out** (red button, Owner only)
3. Review the **Settlement Summary**:
   - Deposit held
   - Outstanding unpaid invoices (deducted automatically)
4. Add **Deductions** for damages (e.g. "Broken window ฿2,000")
5. Optionally enter the **move-out meter readings** for a final partial-month utility charge
6. The bottom line shows **Return to Tenant** (green) or **Tenant Owes** (red)
7. Click **Confirm Move-out** → contract is terminated, unit becomes vacant

---

## 11. Staff Management

> Only the Owner can manage staff.

### Invite a staff member
1. Go to **Staff** → click **Invite Staff**
2. Enter their name and email → **Send Invite**
3. They receive an email with a link to set their password
4. They log in at http://localhost:5173 with the **Staff** role

### Staff permissions
| Feature | Owner | Staff |
|---|---|---|
| Dashboard | ✓ | — |
| Buildings & Units | ✓ | ✓ |
| Contracts | ✓ | ✓ |
| Invoices & Payments | ✓ | ✓ |
| Meter Readings | ✓ | ✓ |
| Maintenance | ✓ | ✓ |
| Chat | ✓ | ✓ |
| Announcements | ✓ | ✓ |
| Parcels | ✓ | ✓ |
| Staff Management | ✓ | — |
| Settings | ✓ | — |

### Deactivate a staff member
- Click **Deactivate** next to their name — they lose access immediately

---

## 12. Organization Settings

Go to **Settings** (Owner only):

- **Water Rate** — ฿ per unit consumed (e.g. 18.00)
- **Electricity Rate** — ฿ per unit consumed (e.g. 7.00)
- **Overdue Threshold** — days after due date before an invoice is flagged overdue (e.g. 7)

Click **Save Settings** to apply. New rates apply to the next billing cycle.

---

## 13. Dashboard

The dashboard (Owner only) shows:

- **Occupancy** — occupied vs vacant units per building
- **This Month's Revenue** — total paid invoices
- **Pending Verification** — bank transfers waiting for approval
- **Revenue Chart** — last 12 months bar chart
- **Expiring Contracts** — contracts ending within 30 days
- **Month-to-Month** — contracts past their end date still running

---

## Typical Monthly Checklist

| When | Task |
|---|---|
| 1st of month | System auto-generates draft invoices |
| 1st–3rd | Enter meter readings (Meter Readings page) |
| 1st–5th | Publish all invoices |
| Ongoing | Approve/reject bank transfer payments |
| Ongoing | Respond to maintenance requests and chat |
| End of month | Review expiring contracts on Dashboard |
