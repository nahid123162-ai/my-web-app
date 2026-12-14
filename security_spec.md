# Security Specification — DBBL AGENT PRO

## 1. Core Data Invariants
1. **Strict Outlet Isolation**: Every outlet-scoped record (`employees`, `customers`, `kyc_records`, `attendance`, `leave_requests`, `remittances`, `documents`, `reports`, `notifications`, `audit_logs`) MUST include a valid `outletId` matching an existing `/outlets/{outletId}` document (or `'ALL'` only for Super Admin audit/notification records). Outlet-scoped roles (`outlet_owner`, `outlet_manager`, `employee`) can only read or mutate records matching their assigned `outletId`.
2. **No Self-Assigned Privilege Escalation**: A newly authenticated user registering their own `/users/{uid}` document cannot assign themselves `super_admin`, `area_manager`, `sales_manager`, `outlet_owner`, or `outlet_manager` unless verified as the bootstrapped Super Admin email (`nahid47567@gmail.com` with `email_verified == true`), and non-admins can never modify their `role` or `outletId` after creation.
3. **ATM Card Masking & Zero Secret Storage**: `atm_cards`, `atm_card_transfers`, and `atm_card_deliveries` must NEVER store full card numbers (PAN), PINs, or CVVs. `maskedCardRef` MUST strictly match `^XXXX-XXXX-XXXX-[0-9]{4}$`.
4. **Atomic Inter-Outlet Card Transfer**: A transferred card's `currentOutletId` MUST NOT change to `toOutletId` when a transfer is created. It transitions to `pending_transfer` at `fromOutletId`, and only changes `currentOutletId` to `toOutletId` atomically when the receiving outlet (or Super Admin) confirms the transfer. Duplicate concurrent transfers are blocked.
5. **Single Delivery Guarantee & Terminal Lock**: An ATM card with `status == 'delivered'` is terminally locked against re-delivery or transfer (unless Super Admin overrides). Creating an `atm_card_deliveries` record requires `atm_cards/{cardId}` to transition atomically to `delivered`.
6. **Immutable Audit Trail**: `audit_logs` and `atm_card_movements` are append-only (`update` and `delete` strictly denied for all users).
7. **Server Timestamps & Strict Key Allowlists**: Every document creation enforces `createdAt == request.time`, every update enforces `updatedAt == request.time`, and `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)` rejects shadow/ghost fields.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Role Escalation (`users`)**: User creates `/users/{uid}` with `role: 'super_admin'` and unverified email.
2. **Self-Promotion Update (`users`)**: Employee updates `/users/{uid}` changing `role` from `'employee'` to `'outlet_owner'` or adding ghost field `isAdmin: true`.
3. **Email Spoofing (`outlets`)**: User with `email: 'nahid47567@gmail.com'` and `email_verified: false` attempts to create an outlet.
4. **Cross-Outlet Read/Scraping (`customers`)**: Employee of `OUTLET_A` attempts to `list` or `get` `/customers` where `outletId == 'OUTLET_B'`.
5. **Cross-Outlet Write (`remittances`)**: Manager of `OUTLET_A` attempts to create a remittance record with `outletId: 'OUTLET_B'`.
6. **Full Card PAN Injection (`atm_cards`)**: User attempts to create `/atm_cards/{id}` with `maskedCardRef: '4111-2222-3333-4444'` or an extra `cvv: '123'` shadow field.
7. **Unauthorized Stock Theft via Direct Outlet Reassignment (`atm_cards`)**: User updates `atm_cards/{id}` `currentOutletId` from `OUTLET_A` to `OUTLET_B` without an atomic confirmed `atm_card_transfers` doc.
8. **Duplicate Transfer Attack (`atm_card_transfers`)**: Sender attempts to create a second transfer for a card currently in `status: 'pending_transfer'`.
9. **Double Delivery Attack (`atm_card_deliveries`)**: Employee attempts to create a second delivery record for a card already in `status: 'delivered'`.
10. **Audit Log Tampering (`audit_logs`)**: User or manager attempts to `update` or `delete` an existing `/audit_logs/{logId}` entry.
11. **Resource Poisoning (`outlets`)**: Attacker attempts to write a 200-character document ID or a 5,000-character `name` string.
12. **Client Timestamp Backdating (`kyc_records`)**: User attempts to create a KYC record with a forged past `createdAt` timestamp instead of `request.time`.
