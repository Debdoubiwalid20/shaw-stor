CREATE TABLE app.orders (
  id uuid PRIMARY KEY,
  ref text NOT NULL UNIQUE,
  idempotency_key uuid NOT NULL UNIQUE,
  customer_name text NOT NULL,
  phone text NOT NULL,
  email text,
  city text NOT NULL,
  address text NOT NULL,
  note text,
  items jsonb NOT NULL,
  subtotal integer NOT NULL,
  discount integer NOT NULL DEFAULT 0,
  promo text,
  ship_method text NOT NULL,
  ship_cost integer NOT NULL,
  pay_method text NOT NULL,
  total integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL,
  updated_at timestamptz,
  carrier text,
  tracking_no text,
  eta text
);
CREATE INDEX orders_created_at_idx ON app.orders (created_at);
CREATE INDEX orders_status_idx ON app.orders (status);
