import 'dotenv/config';
import pg from 'pg';

const { Pool, types } = pg;

// Return PostgreSQL DATE (OID 1082) as raw 'YYYY-MM-DD' strings without timezone conversion
types.setTypeParser(1082, (val: string) => val);

const connectionString =
  process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/gym';

export const pool = new Pool({
  connectionString,
});

export async function ensureSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS members (
      member_id VARCHAR(32) PRIMARY KEY,
      full_name VARCHAR(100) NOT NULL,
      phone VARCHAR(24) NOT NULL,
      address VARCHAR(250) NOT NULL,
      monthly_fee INTEGER NOT NULL DEFAULT 4500 CHECK (monthly_fee >= 0 AND monthly_fee <= 500000),
      registration_fee INTEGER NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
      discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
      start_date DATE NOT NULL,
      renewal_date DATE NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Expired', 'Inactive')),
      has_id_card BOOLEAN NOT NULL DEFAULT FALSE,
      id_card_thumb TEXT NOT NULL DEFAULT '',
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_by VARCHAR(100) NOT NULL DEFAULT 'admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS member_cards (
      member_id VARCHAR(32) PRIMARY KEY REFERENCES members(member_id) ON DELETE CASCADE,
      image_data_url TEXT NOT NULL,
      mime_type VARCHAR(64) NOT NULL,
      updated_by VARCHAR(100) NOT NULL DEFAULT 'admin',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id VARCHAR(64) PRIMARY KEY,
      member_id VARCHAR(32) NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
      date DATE NOT NULL,
      month_key VARCHAR(7) NOT NULL,
      member_month_key VARCHAR(48) NOT NULL,
      status VARCHAR(16) NOT NULL CHECK (status IN ('Present', 'Absent')),
      note VARCHAR(200) NOT NULL DEFAULT '',
      marked_by VARCHAR(100) NOT NULL DEFAULT 'admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (member_id, date)
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_member_month ON attendance(member_month_key);
    CREATE INDEX IF NOT EXISTS idx_members_renewal_date ON members(renewal_date);

    CREATE TABLE IF NOT EXISTS walk_in_customers (
      id SERIAL PRIMARY KEY,
      customer_name VARCHAR(100) NOT NULL,
      phone VARCHAR(24) NOT NULL,
      payment_method VARCHAR(16) NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'Scan')),
      amount INTEGER NOT NULL DEFAULT 500 CHECK (amount >= 0),
      visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE walk_in_customers ADD COLUMN IF NOT EXISTS amount INTEGER NOT NULL DEFAULT 500;

    CREATE INDEX IF NOT EXISTS idx_walk_ins_visit_date ON walk_in_customers(visit_date);

    CREATE TABLE IF NOT EXISTS member_payments (
      id SERIAL PRIMARY KEY,
      member_id VARCHAR(32) NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK (amount >= 0),
      payment_method VARCHAR(16) NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'Scan')),
      payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
      note VARCHAR(200) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_member_payments_date ON member_payments(payment_date);

    CREATE TABLE IF NOT EXISTS beverage_sales (
      id SERIAL PRIMARY KEY,
      category VARCHAR(16) NOT NULL CHECK (category IN ('Water', 'Drinks', 'Proteins')),
      item_name VARCHAR(100) NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
      amount INTEGER NOT NULL CHECK (amount >= 0),
      payment_method VARCHAR(16) NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'Scan')),
      sale_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_beverage_sales_date ON beverage_sales(sale_date);

    ALTER TABLE members ADD COLUMN IF NOT EXISTS registration_fee INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE members ADD COLUMN IF NOT EXISTS discount_percent INTEGER NOT NULL DEFAULT 0;

    CREATE TABLE IF NOT EXISTS staff_payments (
      id SERIAL PRIMARY KEY,
      staff_name VARCHAR(100) NOT NULL,
      phone VARCHAR(24) NOT NULL,
      amount INTEGER NOT NULL CHECK (amount >= 0),
      payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_staff_payments_date ON staff_payments(payment_date);

    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      description VARCHAR(200) NOT NULL,
      amount INTEGER NOT NULL CHECK (amount >= 0),
      expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);

    CREATE TABLE IF NOT EXISTS pending_payments (
      id SERIAL PRIMARY KEY,
      member_id VARCHAR(32) NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
      pending_amount INTEGER NOT NULL CHECK (pending_amount >= 0),
      note VARCHAR(200) NOT NULL DEFAULT '',
      payment_method VARCHAR(16) NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'Scan')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_pending_payments_member ON pending_payments(member_id);
  `);
}
