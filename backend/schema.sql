CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS vending_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_order_id text NOT NULL UNIQUE,
  machine_id text NOT NULL DEFAULT 'FGM-COFFEE-001',
  items jsonb NOT NULL,
  total_amount numeric(10,2) NOT NULL CHECK (total_amount > 0),
  currency char(3) NOT NULL DEFAULT 'BDT',
  payment_method text NOT NULL,
  payment_status text NOT NULL DEFAULT 'pending',
  order_status text NOT NULL DEFAULT 'awaiting_payment',
  bkash_payment_id text UNIQUE,
  merchant_invoice_number text NOT NULL UNIQUE,
  bkash_trx_id text UNIQUE,
  callback_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vending_orders_public_lookup_idx
  ON vending_orders (public_order_id);

CREATE INDEX IF NOT EXISTS vending_orders_machine_queue_idx
  ON vending_orders (machine_id, payment_status, order_status, created_at);

CREATE TABLE IF NOT EXISTS vending_gateway_tokens (
  provider text PRIMARY KEY,
  encrypted_token_state text NOT NULL,
  access_expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
