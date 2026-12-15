-- ============================================================================
-- HEALTHSYNC PHARMACY ERP: PURCHASE ORDERS, GRN & PURCHASE RETURNS
-- EcoGreen / Marg / Medeil-style 5-stage workflow with atomic FEFO stock-in.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Ensure medicine_batches supports branch-scoped FEFO & purchase metadata
DO $$
BEGIN
  IF to_regclass('public.medicine_batches') IS NOT NULL THEN
    ALTER TABLE public.medicine_batches
      ADD COLUMN IF NOT EXISTS location_id text,
      ADD COLUMN IF NOT EXISTS supplier_id text,
      ADD COLUMN IF NOT EXISTS purchase_rate numeric(12,2),
      ADD COLUMN IF NOT EXISTS mrp numeric(12,2),
      ADD COLUMN IF NOT EXISTS selling_price numeric(12,2);
  END IF;
END $$;

-- 2. Purchase Orders (Header) - Does NOT add stock until GRN is confirmed
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  location_id text NOT NULL,
  po_number text NOT NULL,
  supplier_id text REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name text NOT NULL,
  supplier_gstin text,
  supplier_phone text,
  po_date date NOT NULL DEFAULT CURRENT_DATE,
  expected_delivery_date date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')),
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_orders_clinic_po_number
  ON public.purchase_orders (clinic_id, po_number);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_scope_status
  ON public.purchase_orders (clinic_id, location_id, status, po_date DESC);

-- 3. Purchase Order Line Items
CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  clinic_id uuid NOT NULL,
  location_id text NOT NULL,
  medicine_id text REFERENCES public.medicines(id) ON DELETE SET NULL,
  medicine_name text NOT NULL,
  unit_pack text NOT NULL DEFAULT 'Strips',
  ordered_qty integer NOT NULL CHECK (ordered_qty > 0),
  free_qty integer NOT NULL DEFAULT 0 CHECK (free_qty >= 0),
  received_qty integer NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  received_free_qty integer NOT NULL DEFAULT 0 CHECK (received_free_qty >= 0),
  ptr numeric(12,2) NOT NULL DEFAULT 0,
  discount_pct numeric(5,2) NOT NULL DEFAULT 0,
  gst_pct numeric(5,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_order_items_po_id
  ON public.purchase_order_items (purchase_order_id);

-- 4. Goods Receipt Notes / Supplier Purchase Invoices (GRN)
CREATE TABLE IF NOT EXISTS public.purchase_grns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  location_id text NOT NULL,
  purchase_order_id uuid REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  grn_number text NOT NULL,
  supplier_id text REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name text NOT NULL,
  supplier_invoice_no text,
  supplier_invoice_date date,
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_mode text NOT NULL DEFAULT 'credit'
    CHECK (payment_mode IN ('credit', 'cash', 'upi', 'bank', 'card')),
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'partial', 'paid')),
  payment_due_date date,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  received_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_grns_clinic_grn_number
  ON public.purchase_grns (clinic_id, grn_number);

-- DB-level duplicate supplier invoice guard
CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_grns_unique_invoice
  ON public.purchase_grns (clinic_id, supplier_id, LOWER(TRIM(supplier_invoice_no)))
  WHERE supplier_invoice_no IS NOT NULL AND TRIM(supplier_invoice_no) <> '';

CREATE INDEX IF NOT EXISTS idx_purchase_grns_scope
  ON public.purchase_grns (clinic_id, location_id, received_date DESC);

-- 5. GRN Line Items
CREATE TABLE IF NOT EXISTS public.purchase_grn_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_id uuid NOT NULL REFERENCES public.purchase_grns(id) ON DELETE CASCADE,
  purchase_order_item_id uuid REFERENCES public.purchase_order_items(id) ON DELETE SET NULL,
  clinic_id uuid NOT NULL,
  location_id text NOT NULL,
  medicine_id text REFERENCES public.medicines(id) ON DELETE SET NULL,
  medicine_name text NOT NULL,
  batch_number text NOT NULL,
  expiry_date date NOT NULL,
  received_qty integer NOT NULL CHECK (received_qty >= 0),
  free_qty integer NOT NULL DEFAULT 0 CHECK (free_qty >= 0),
  ptr numeric(12,2) NOT NULL DEFAULT 0,
  discount_pct numeric(5,2) NOT NULL DEFAULT 0,
  gst_pct numeric(5,2) NOT NULL DEFAULT 0,
  mrp numeric(12,2) NOT NULL DEFAULT 0,
  selling_price numeric(12,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  batch_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_grn_items_grn_id
  ON public.purchase_grn_items (grn_id);

-- 6. Purchase Returns / Expiry Debit Notes
CREATE TABLE IF NOT EXISTS public.purchase_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  location_id text NOT NULL,
  return_number text NOT NULL,
  supplier_id text REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name text NOT NULL,
  grn_id uuid REFERENCES public.purchase_grns(id) ON DELETE SET NULL,
  medicine_id text REFERENCES public.medicines(id) ON DELETE SET NULL,
  medicine_name text NOT NULL,
  batch_id text,
  batch_number text NOT NULL,
  return_qty integer NOT NULL CHECK (return_qty > 0),
  return_reason text NOT NULL DEFAULT 'expired'
    CHECK (return_reason IN ('expired', 'near_expiry', 'damaged', 'excess', 'other')),
  credit_amount numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_returns_clinic_ret_number
  ON public.purchase_returns (clinic_id, return_number);

-- 7. Helper: Sequential Document Number Generator (PO-YYYY-XXXX, GRN-YYYY-XXXX, RET-YYYY-XXXX)
CREATE OR REPLACE FUNCTION public.next_pharmacy_doc_number(
  p_clinic_id uuid,
  p_prefix text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year text := to_char(CURRENT_DATE, 'YYYY');
  v_prefix text := UPPER(TRIM(COALESCE(p_prefix, 'PO')));
  v_pattern text := v_prefix || '-' || v_year || '-%';
  v_max_seq integer := 0;
BEGIN
  IF v_prefix = 'PO' THEN
    SELECT COALESCE(MAX(NULLIF(regexp_replace(po_number, '^.*-(\d+)$', '\1'), po_number)::integer), 0)
    INTO v_max_seq
    FROM public.purchase_orders
    WHERE clinic_id = p_clinic_id AND po_number LIKE v_pattern;
  ELSIF v_prefix = 'GRN' THEN
    SELECT COALESCE(MAX(NULLIF(regexp_replace(grn_number, '^.*-(\d+)$', '\1'), grn_number)::integer), 0)
    INTO v_max_seq
    FROM public.purchase_grns
    WHERE clinic_id = p_clinic_id AND grn_number LIKE v_pattern;
  ELSIF v_prefix = 'RET' THEN
    SELECT COALESCE(MAX(NULLIF(regexp_replace(return_number, '^.*-(\d+)$', '\1'), return_number)::integer), 0)
    INTO v_max_seq
    FROM public.purchase_returns
    WHERE clinic_id = p_clinic_id AND return_number LIKE v_pattern;
  END IF;

  RETURN v_prefix || '-' || v_year || '-' || LPAD((v_max_seq + 1)::text, 4, '0');
END;
$$;

-- 8. Atomic RPC: Confirm GRN & Stock-In into medicine_batches
CREATE OR REPLACE FUNCTION public.receive_purchase_order_grn(
  p_clinic_id uuid,
  p_location_id text,
  p_purchase_order_id uuid,
  p_supplier_invoice_no text,
  p_supplier_invoice_date date DEFAULT CURRENT_DATE,
  p_payment_mode text DEFAULT 'credit',
  p_payment_status text DEFAULT 'pending',
  p_payment_due_date date DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_received_by text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_allow_excess boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po record;
  v_grn_id uuid;
  v_grn_number text;
  v_item jsonb;
  v_po_item record;
  v_med_id text;
  v_med_name text;
  v_batch_no text;
  v_expiry date;
  v_rec_qty integer;
  v_free_qty integer;
  v_total_add integer;
  v_ptr numeric(12,2);
  v_disc_pct numeric(5,2);
  v_gst_pct numeric(5,2);
  v_mrp numeric(12,2);
  v_sell_price numeric(12,2);
  v_base_amt numeric(12,2);
  v_disc_amt numeric(12,2);
  v_tax_amt numeric(12,2);
  v_line_total numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_total_disc numeric(12,2) := 0;
  v_total_tax numeric(12,2) := 0;
  v_grand_total numeric(12,2) := 0;
  v_batch_id text;
  v_pending_items integer := 0;
  v_new_po_status text;
  v_clean_inv text := NULLIF(TRIM(COALESCE(p_supplier_invoice_no, '')), '');
  v_pay_mode text := LOWER(TRIM(COALESCE(p_payment_mode, 'credit')));
  v_pay_status text := LOWER(TRIM(COALESCE(p_payment_status, 'pending')));
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'EMPTY_ITEMS', 'error_message', 'At least one GRN item is required.');
  END IF;

  -- Lock PO header row to prevent concurrent double-GRN
  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_purchase_order_id
    AND clinic_id = p_clinic_id
    AND location_id = p_location_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'PO_NOT_FOUND', 'error_message', 'Purchase Order not found for this branch.');
  END IF;

  IF v_po.status IN ('draft', 'cancelled') THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_PO_STATUS', 'error_message', 'Cannot receive stock for a Draft or Cancelled PO.');
  END IF;

  IF v_po.status = 'received' AND NOT p_allow_excess THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'PO_ALREADY_RECEIVED', 'error_message', 'This Purchase Order is already fully received.');
  END IF;

  -- Duplicate supplier invoice check
  IF v_clean_inv IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.purchase_grns
    WHERE clinic_id = p_clinic_id
      AND supplier_id IS NOT DISTINCT FROM v_po.supplier_id
      AND LOWER(TRIM(supplier_invoice_no)) = LOWER(v_clean_inv)
  ) THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'DUPLICATE_INVOICE', 'error_message', 'Supplier invoice number already recorded.');
  END IF;

  IF v_pay_mode NOT IN ('credit', 'cash', 'upi', 'bank', 'card') THEN
    v_pay_mode := 'credit';
  END IF;
  IF v_pay_status NOT IN ('pending', 'partial', 'paid') THEN
    v_pay_status := CASE WHEN v_pay_mode = 'credit' THEN 'pending' ELSE 'paid' END;
  END IF;

  v_grn_number := public.next_pharmacy_doc_number(p_clinic_id, 'GRN');

  INSERT INTO public.purchase_grns (
    clinic_id, location_id, purchase_order_id, grn_number,
    supplier_id, supplier_name, supplier_invoice_no, supplier_invoice_date,
    payment_mode, payment_status, payment_due_date, notes, received_by
  ) VALUES (
    p_clinic_id, p_location_id, p_purchase_order_id, v_grn_number,
    v_po.supplier_id, v_po.supplier_name, v_clean_inv, p_supplier_invoice_date,
    v_pay_mode, v_pay_status, p_payment_due_date, p_notes, p_received_by
  )
  RETURNING id INTO v_grn_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_rec_qty  := GREATEST(0, COALESCE((v_item->>'received_qty')::integer, 0));
    v_free_qty := GREATEST(0, COALESCE((v_item->>'free_qty')::integer, 0));
    v_total_add := v_rec_qty + v_free_qty;
    CONTINUE WHEN v_total_add <= 0;

    v_batch_no := NULLIF(TRIM(COALESCE(v_item->>'batch_number', '')), '');
    IF v_batch_no IS NULL THEN
      RAISE EXCEPTION 'Batch number is required for all received items';
    END IF;

    v_expiry := NULLIF(TRIM(COALESCE(v_item->>'expiry_date', '')), '')::date;
    IF v_expiry IS NULL THEN
      RAISE EXCEPTION 'Expiry date is required for batch %', v_batch_no;
    END IF;

    v_po_item := NULL;
    IF NULLIF(v_item->>'purchase_order_item_id', '') IS NOT NULL THEN
      SELECT * INTO v_po_item
      FROM public.purchase_order_items
      WHERE id = (v_item->>'purchase_order_item_id')::uuid
        AND purchase_order_id = p_purchase_order_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid purchase_order_item_id';
      END IF;

      IF NOT p_allow_excess AND (v_po_item.received_qty + v_rec_qty) > v_po_item.ordered_qty THEN
        RAISE EXCEPTION 'Over-receipt blocked for % (ordered %, already received %, attempting %)',
          v_po_item.medicine_name, v_po_item.ordered_qty, v_po_item.received_qty, v_rec_qty;
      END IF;
    END IF;

    v_med_id   := COALESCE(NULLIF(TRIM(v_item->>'medicine_id'), ''), v_po_item.medicine_id);
    v_med_name := COALESCE(NULLIF(TRIM(v_item->>'medicine_name'), ''), v_po_item.medicine_name, 'Medicine');
    v_ptr      := COALESCE((v_item->>'ptr')::numeric, v_po_item.ptr, 0);
    v_disc_pct := COALESCE((v_item->>'discount_pct')::numeric, v_po_item.discount_pct, 0);
    v_gst_pct  := COALESCE((v_item->>'gst_pct')::numeric, v_po_item.gst_pct, 0);
    v_mrp      := COALESCE((v_item->>'mrp')::numeric, v_ptr);
    v_sell_price := COALESCE((v_item->>'selling_price')::numeric, v_mrp);

    v_base_amt   := ROUND(v_rec_qty * v_ptr, 2);
    v_disc_amt   := ROUND(v_base_amt * (v_disc_pct / 100.0), 2);
    v_tax_amt    := ROUND((v_base_amt - v_disc_amt) * (v_gst_pct / 100.0), 2);
    v_line_total := (v_base_amt - v_disc_amt) + v_tax_amt;

    v_subtotal    := v_subtotal + v_base_amt;
    v_total_disc  := v_total_disc + v_disc_amt;
    v_total_tax   := v_total_tax + v_tax_amt;
    v_grand_total := v_grand_total + v_line_total;

    -- Stock-In to medicine_batches (branch-scoped FEFO)
    v_batch_id := NULL;
    IF v_med_id IS NOT NULL AND to_regclass('public.medicine_batches') IS NOT NULL THEN
      SELECT id::text INTO v_batch_id
      FROM public.medicine_batches
      WHERE medicine_id::text = v_med_id
        AND location_id = p_location_id
        AND LOWER(TRIM(batch_number)) = LOWER(v_batch_no)
        AND expiry_date = v_expiry
      LIMIT 1
      FOR UPDATE;

      IF v_batch_id IS NOT NULL THEN
        UPDATE public.medicine_batches
        SET available_quantity = COALESCE(available_quantity, 0) + v_total_add,
            purchase_rate = v_ptr,
            mrp = v_mrp,
            selling_price = v_sell_price,
            supplier_id = COALESCE(v_po.supplier_id, supplier_id)
        WHERE id::text = v_batch_id;
      ELSE
        INSERT INTO public.medicine_batches (
          medicine_id, location_id, supplier_id, batch_number, expiry_date,
          available_quantity, purchase_rate, mrp, selling_price
        ) VALUES (
          v_med_id, p_location_id, v_po.supplier_id, v_batch_no, v_expiry,
          v_total_add, v_ptr, v_mrp, v_sell_price
        )
        RETURNING id::text INTO v_batch_id;
      END IF;
    END IF;

    INSERT INTO public.purchase_grn_items (
      grn_id, purchase_order_item_id, clinic_id, location_id,
      medicine_id, medicine_name, batch_number, expiry_date,
      received_qty, free_qty, ptr, discount_pct, gst_pct, mrp, selling_price,
      line_total, batch_id
    ) VALUES (
      v_grn_id, v_po_item.id, p_clinic_id, p_location_id,
      v_med_id, v_med_name, v_batch_no, v_expiry,
      v_rec_qty, v_free_qty, v_ptr, v_disc_pct, v_gst_pct, v_mrp, v_sell_price,
      v_line_total, v_batch_id
    );

    IF v_po_item.id IS NOT NULL THEN
      UPDATE public.purchase_order_items
      SET received_qty = received_qty + v_rec_qty,
          received_free_qty = received_free_qty + v_free_qty
      WHERE id = v_po_item.id;
    END IF;
  END LOOP;

  UPDATE public.purchase_grns
  SET subtotal = v_subtotal,
      discount_amount = v_total_disc,
      tax_amount = v_total_tax,
      total_amount = v_grand_total
  WHERE id = v_grn_id;

  SELECT COUNT(*) INTO v_pending_items
  FROM public.purchase_order_items
  WHERE purchase_order_id = p_purchase_order_id
    AND received_qty < ordered_qty;

  v_new_po_status := CASE WHEN v_pending_items = 0 THEN 'received' ELSE 'partially_received' END;

  UPDATE public.purchase_orders
  SET status = v_new_po_status,
      updated_at = now()
  WHERE id = p_purchase_order_id;

  RETURN jsonb_build_object(
    'success', true,
    'grn_id', v_grn_id,
    'grn_number', v_grn_number,
    'po_status', v_new_po_status,
    'subtotal', v_subtotal,
    'discount_amount', v_total_disc,
    'tax_amount', v_total_tax,
    'total_amount', v_grand_total
  );
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('success', false, 'error_code', 'DUPLICATE_INVOICE', 'error_message', 'Supplier invoice number already exists.');
END;
$$;

-- 9. Atomic RPC: Purchase Return / Expiry Return (deducts batch stock)
DROP FUNCTION IF EXISTS public.create_purchase_return(uuid, text, uuid, integer, uuid, text, uuid, text, numeric, text, text);
DROP FUNCTION IF EXISTS public.create_purchase_return(uuid, text, uuid, integer, text, text, uuid, text, numeric, text, text);
DROP FUNCTION IF EXISTS public.create_purchase_return(uuid, text, text, integer, text, text, uuid, text, numeric, text, text);

CREATE OR REPLACE FUNCTION public.create_purchase_return(
  p_clinic_id uuid,
  p_location_id text,
  p_batch_id text,
  p_return_qty integer,
  p_supplier_id text DEFAULT NULL,
  p_supplier_name text DEFAULT 'Supplier',
  p_grn_id uuid DEFAULT NULL,
  p_return_reason text DEFAULT 'expired',
  p_credit_amount numeric DEFAULT 0,
  p_notes text DEFAULT NULL,
  p_created_by text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch record;
  v_med_name text := 'Medicine';
  v_ret_num text;
  v_ret_id uuid;
  v_reason text := LOWER(TRIM(COALESCE(p_return_reason, 'expired')));
BEGIN
  IF p_return_qty IS NULL OR p_return_qty <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_QTY', 'error_message', 'Return quantity must be greater than zero.');
  END IF;

  IF v_reason NOT IN ('expired', 'near_expiry', 'damaged', 'excess', 'other') THEN
    v_reason := 'other';
  END IF;

  SELECT * INTO v_batch
  FROM public.medicine_batches
  WHERE id::text = p_batch_id
    AND (location_id IS NULL OR location_id = p_location_id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'BATCH_NOT_FOUND', 'error_message', 'Medicine batch not found for this branch.');
  END IF;

  IF COALESCE(v_batch.available_quantity, 0) < p_return_qty THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INSUFFICIENT_BATCH_STOCK', 'error_message', 'Available batch quantity is less than return quantity.');
  END IF;

  IF v_batch.medicine_id IS NOT NULL AND to_regclass('public.medicines') IS NOT NULL THEN
    SELECT COALESCE(brand_name, generic_name, 'Medicine') INTO v_med_name
    FROM public.medicines
    WHERE id::text = v_batch.medicine_id::text
    LIMIT 1;
  END IF;

  UPDATE public.medicine_batches
  SET available_quantity = available_quantity - p_return_qty
  WHERE id::text = v_batch.id::text;

  v_ret_num := public.next_pharmacy_doc_number(p_clinic_id, 'RET');

  INSERT INTO public.purchase_returns (
    clinic_id, location_id, return_number, supplier_id, supplier_name,
    grn_id, medicine_id, medicine_name, batch_id, batch_number,
    return_qty, return_reason, credit_amount, notes, created_by
  ) VALUES (
    p_clinic_id, p_location_id, v_ret_num,
    COALESCE(p_supplier_id, v_batch.supplier_id::text), COALESCE(NULLIF(TRIM(p_supplier_name), ''), 'Supplier'),
    p_grn_id, v_batch.medicine_id::text, v_med_name, v_batch.id::text, v_batch.batch_number,
    p_return_qty, v_reason, COALESCE(p_credit_amount, 0), p_notes, p_created_by
  )
  RETURNING id INTO v_ret_id;

  RETURN jsonb_build_object(
    'success', true,
    'return_id', v_ret_id,
    'return_number', v_ret_num,
    'remaining_batch_qty', v_batch.available_quantity - p_return_qty
  );
END;
$$;

-- 10. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.purchase_orders,
  public.purchase_order_items,
  public.purchase_grns,
  public.purchase_grn_items,
  public.purchase_returns
TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.next_pharmacy_doc_number(uuid, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order_grn(uuid, text, uuid, text, date, text, text, date, text, text, jsonb, boolean) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_purchase_return(uuid, text, text, integer, text, text, uuid, text, numeric, text, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
