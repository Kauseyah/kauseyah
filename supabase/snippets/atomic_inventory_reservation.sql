-- =====================================================================
-- Kauseyah: Production Inventory Concurrency & Reservation Migration
-- File: supabase/snippets/atomic_inventory_reservation.sql
-- Description: Atomic reservation and decrement for products and JSONB variants.
-- Status: PENDING CLIENT AUTHORIZATION (DO NOT EXECUTE WITHOUT APPROVAL)
-- =====================================================================

CREATE OR REPLACE FUNCTION reserve_cart_inventory(
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_item JSONB;
  v_product_id UUID;
  v_quantity INT;
  v_size TEXT;
  v_color TEXT;
  
  v_product RECORD;
  v_variants JSONB;
  v_new_variants JSONB;
  v_elem JSONB;
  v_matched BOOLEAN;
  v_var_stock INT;
  v_new_var_stock INT;
  v_parent_stock INT;
  v_new_parent_stock INT;
  v_has_variant_stocks BOOLEAN;
  
  v_reservations JSONB := '[]'::jsonb;
BEGIN
  -- Validate input
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'No items provided for reservation');
  END IF;

  -- Process each item sequentially with row-level locks
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_quantity := COALESCE((v_item->>'quantity')::INT, 1);
    v_size := v_item->>'size';
    v_color := v_item->>'color';

    IF v_quantity <= 0 THEN
      RAISE EXCEPTION 'Invalid reservation quantity: %', v_quantity;
    END IF;

    -- Row-level lock FOR UPDATE ensures serialized access across concurrent transactions
    SELECT * INTO v_product
    FROM products
    WHERE id = v_product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found during reservation', v_product_id;
    END IF;

    v_variants := v_product.variants;
    v_parent_stock := COALESCE(v_product.stock, 0);

    -- Check if product has variants and a variant was specified
    IF v_variants IS NOT NULL AND jsonb_typeof(v_variants) = 'array' AND jsonb_array_length(v_variants) > 0 AND (v_size IS NOT NULL OR v_color IS NOT NULL) THEN
      v_matched := FALSE;
      v_new_variants := '[]'::jsonb;
      v_new_parent_stock := 0;
      v_has_variant_stocks := FALSE;

      FOR v_elem IN SELECT * FROM jsonb_array_elements(v_variants)
      LOOP
        -- Check matching criteria
        IF (v_size IS NULL OR v_elem->>'size' = v_size) AND
           (v_color IS NULL OR v_elem->>'color' = v_color) AND
           NOT v_matched THEN
          
          v_matched := TRUE;

          -- Verify individual variant stock
          IF v_elem ? 'stock' AND (v_elem->>'stock') ~ '^-?\d+$' THEN
            v_var_stock := (v_elem->>'stock')::INT;
            IF v_var_stock < v_quantity THEN
              RAISE EXCEPTION 'Insufficient variant stock for "%" (Variant: %). Available: %, Requested: %', 
                v_product.name, COALESCE(v_size, v_color), v_var_stock, v_quantity;
            END IF;

            v_new_var_stock := v_var_stock - v_quantity;
            v_elem := jsonb_set(v_elem, '{stock}', to_jsonb(v_new_var_stock));
            v_has_variant_stocks := TRUE;
            v_new_parent_stock := v_new_parent_stock + v_new_var_stock;
          ELSE
            -- Variant has no stock property; validate against parent stock
            IF v_parent_stock < v_quantity THEN
              RAISE EXCEPTION 'Insufficient stock for "%". Available: %, Requested: %', 
                v_product.name, v_parent_stock, v_quantity;
            END IF;
          END IF;
        ELSE
          IF v_elem ? 'stock' AND (v_elem->>'stock') ~ '^-?\d+$' THEN
            v_has_variant_stocks := TRUE;
            v_new_parent_stock := v_new_parent_stock + (v_elem->>'stock')::INT;
          END IF;
        END IF;

        v_new_variants := v_new_variants || jsonb_build_array(v_elem);
      END LOOP;

      IF NOT v_matched THEN
        RAISE EXCEPTION 'Variant "%" not found on product "%"', COALESCE(v_size, v_color), v_product.name;
      END IF;

      -- If variant stocks are maintained, parent stock MUST equal the exact sum of variants
      IF NOT v_has_variant_stocks THEN
        v_new_parent_stock := GREATEST(0, v_parent_stock - v_quantity);
      END IF;

      -- Perform atomic update
      UPDATE products
      SET stock = v_new_parent_stock,
          variants = v_new_variants,
          updated_at = NOW()
      WHERE id = v_product_id;

      v_reservations := v_reservations || jsonb_build_object(
        'product_id', v_product_id,
        'variant_size', v_size,
        'variant_color', v_color,
        'new_stock', v_new_parent_stock
      );

    ELSE
      -- Simple product (no variants)
      IF v_parent_stock < v_quantity THEN
        RAISE EXCEPTION 'Insufficient stock for "%". Available: %, Requested: %', 
          v_product.name, v_parent_stock, v_quantity;
      END IF;

      v_new_parent_stock := v_parent_stock - v_quantity;

      -- Conditional atomic update
      UPDATE products
      SET stock = v_new_parent_stock,
          updated_at = NOW()
      WHERE id = v_product_id AND stock >= v_quantity;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Concurrent modification detected on "%". Stock was claimed by another checkout.', v_product.name;
      END IF;

      v_reservations := v_reservations || jsonb_build_object(
        'product_id', v_product_id,
        'new_stock', v_new_parent_stock
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'reservations', v_reservations
  );

EXCEPTION
  WHEN OTHERS THEN
    -- Any exception rolls back all updates within this atomic transaction
    RETURN jsonb_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$$;
