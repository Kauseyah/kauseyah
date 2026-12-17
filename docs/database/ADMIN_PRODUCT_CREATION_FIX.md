# Admin Product Creation & Schema Compatibility Audit

**Affected Route:** `/admin/products/new` and `/admin/products/[id]`  
**Primary Files Audited:**
- `src/app/actions/product-actions.ts`
- `src/components/admin/ProductOrderConfigSection.tsx`
- `src/app/admin/products/new/page.tsx`

---

## 1. Findings & Local Fix Applied

1. **Missing Phase 2 Error Detection (`src/app/actions/product-actions.ts`):**
   - `formatSchemaDependencyError` previously did not detect `allow_reference_image`, `custom_min_quantity`, or `custom_estimated_production_days`.
   - Added `isMissingPhase2OrderColumnError()` covering all 12 Phase 2 `products` columns.
2. **Safe Legacy Schema Fallback (`createProduct` & `updateProduct`):**
   - When `order_type === "buy_now"` and `is_international_shipping_available === false` (legacy default) and the database returns a missing Phase 2 column error, `createProduct` and `updateProduct` retry without the Phase 2 `validatedOrderConfig` columns so standard `Buy Now` product management continues working prior to migration.
   - When `order_type` is `pre_order` or `custom_order`, or `is_international_shipping_available === true`, the server action **does not** silently discard configuration — it returns the explicit migration requirement error.
3. **Validation & Security Check:**
   - `getAdminClient()` enforces authenticated `user_roles.role === 'admin'` before using service-role credentials server-side.
   - `extractOrderConfig()` strictly converts booleans (`=== "true"`, `!== "false"`), positive integers (`null` when empty), and `customization_options` JSON arrays (`JSONB`) matching `productOrderConfigSchema`.

---

## 2. Live Database Verification Status

| Workflow | Local Code/Test Status | Live Remote DB Status |
|---|---|---|
| Buy Now (`is_international_shipping_available = false`) | Verified (legacy fallback active) | Works on legacy schema |
| Pre-Order | Code & mocked tests pass | **Blocked** until `20261217` migration is applied |
| Custom Order | Code & mocked tests pass | **Blocked** until `20261217` migration is applied |
| International Shipping (`true`) | Code & mocked tests pass | **Blocked** until `20261217` migration is applied |
