# Phase 8 — Client Approval Checklist

The following 5 business and operational decisions are required before activating gated production workflows:

- [ ] **1. Pre-Order Payment Policy:** Choose one:
  - Full payment during order placement (`full_upfront`), OR
  - Advance payment with balance before dispatch (`advance_balance`), OR
  - Payment after manufacturing confirmation (`after_confirmation`).
- [ ] **2. Custom Order Payment Policy:** Choose one:
  - Customer submits request $\rightarrow$ Admin sends quotation $\rightarrow$ Customer approves and pays (`quotation_based`), OR
  - Initial advance (`advance_balance`), OR
  - Full payment at request submission (`full_upfront`).
- [ ] **3. International Shipping Countries & Rates:**
  - Confirm allowed destination countries and international shipping fee calculation rules (`calculateShipping`).
- [ ] **4. WhatsApp Business Cloud API Credentials & Templates:**
  - Provide `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ADMIN_NUMBER`, and Meta-approved template names (if using template messages outside the 24-hour window).
- [ ] **5. Phase 2 Supabase Migration Authorization:**
  - Approve execution of `supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql` against production after taking a fresh backup.
