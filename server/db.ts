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
      monthly_fee INTEGER NOT NULL DEFAULT 110 CHECK (monthly_fee >= 0 AND monthly_fee <= 500000),
      registration_fee INTEGER NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
      discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (discount_percent >= 0),
      profile_picture TEXT NOT NULL DEFAULT '',
      note VARCHAR(200) NOT NULL DEFAULT '',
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
      amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
      expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE expenses ALTER COLUMN amount TYPE NUMERIC(10, 2) USING amount::numeric(10, 2);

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

    ALTER TABLE members ADD COLUMN IF NOT EXISTS profile_picture TEXT NOT NULL DEFAULT '';
    ALTER TABLE members ADD COLUMN IF NOT EXISTS note VARCHAR(200) NOT NULL DEFAULT '';
    ALTER TABLE members DROP CONSTRAINT IF EXISTS members_discount_percent_check;
    ALTER TABLE walk_in_customers ADD COLUMN IF NOT EXISTS receipt_data_url TEXT NOT NULL DEFAULT '';
    ALTER TABLE member_payments ADD COLUMN IF NOT EXISTS receipt_data_url TEXT NOT NULL DEFAULT '';
    ALTER TABLE beverage_sales ADD COLUMN IF NOT EXISTS receipt_data_url TEXT NOT NULL DEFAULT '';
    ALTER TABLE beverage_sales ADD COLUMN IF NOT EXISTS note VARCHAR(200) NOT NULL DEFAULT '';
    ALTER TABLE members ADD COLUMN IF NOT EXISTS language VARCHAR(24) NOT NULL DEFAULT 'English';
    ALTER TABLE members ADD COLUMN IF NOT EXISTS door_access VARCHAR(24) NOT NULL DEFAULT 'Face ID';

    CREATE TABLE IF NOT EXISTS walk_in_promotions (
      id SERIAL PRIMARY KEY,
      customer_name VARCHAR(100) NOT NULL,
      phone VARCHAR(24) NOT NULL,
      promotion_type VARCHAR(32) NOT NULL DEFAULT 'Review' CHECK (promotion_type IN ('Review', 'TikTok', 'Instagram', 'Free')),
      visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_walkin_promos_date ON walk_in_promotions(visit_date);

    ALTER TABLE walk_in_promotions ADD COLUMN IF NOT EXISTS receipt_data_url TEXT NOT NULL DEFAULT '';
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS receipt_data_url TEXT NOT NULL DEFAULT '';

    CREATE TABLE IF NOT EXISTS stock_items (
      id SERIAL PRIMARY KEY,
      item_name VARCHAR(100) NOT NULL UNIQUE,
      category VARCHAR(32) NOT NULL DEFAULT 'Other',
      unit_price INTEGER NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
      current_stock INTEGER NOT NULL DEFAULT 0,
      month_start_stock INTEGER NOT NULL DEFAULT 0,
      month_key VARCHAR(7) NOT NULL DEFAULT '',
      is_custom BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS app_migrations (
      name VARCHAR(100) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sharwan_records (
      record_date DATE PRIMARY KEY,
      yesterday_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
      today_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
      amount_with_staff NUMERIC(10, 2) NOT NULL DEFAULT 0,
      sharwan_expense NUMERIC(10, 2) NOT NULL DEFAULT 0,
      expense_note VARCHAR(200) NOT NULL DEFAULT '',
      grand_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // One-time migration: shift legacy auto-expired members into Inactive
  // so future manual "Expired" marks stay Expired permanently.
  const mig = await pool.query(
    "SELECT 1 FROM app_migrations WHERE name = 'shift_expired_to_inactive_v1'"
  );
  if (!mig.rowCount) {
    await pool.query(
      "UPDATE members SET status = 'Inactive', updated_at = NOW() WHERE status = 'Expired'"
    );
    await pool.query(
      "INSERT INTO app_migrations (name) VALUES ('shift_expired_to_inactive_v1')"
    );
  }

  // One-time migration v2: split old Protein sales (with timezone-safe +-2 day matching)
  // so beverage_sales.amount shows only the paid portion (e.g. Creatine 190 - 140 = 50,
  // ISO Ject 550 - 400 = 150, Shakers 25 - 25 = 0).
  const protMigV2 = await pool.query(
    "SELECT 1 FROM app_migrations WHERE name = 'split_protein_pending_sales_v2'"
  );
  if (!protMigV2.rowCount) {
    const pendings = await pool.query(
      `SELECT id, pending_amount, note, created_at::date AS pdate
       FROM pending_payments
       WHERE note LIKE '[%]%' AND note NOT LIKE '%(Paid:%' AND pending_amount > 0
       ORDER BY created_at ASC`
    );
    for (const pp of pendings.rows) {
      const rawNote = String(pp.note || '');
      const match = rawNote.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (!match) continue;
      const itemName = match[1].trim();
      const restNote = match[2].trim();
      const pendingAmt = Number(pp.pending_amount || 0);
      const saleRes = await pool.query(
        `SELECT id, amount FROM beverage_sales
         WHERE category = 'Proteins'
           AND LOWER(item_name) = LOWER($1)
           AND (note IS NULL OR note = '')
           AND amount >= $2
           AND sale_date BETWEEN ($3::date - INTERVAL '2 days') AND ($3::date + INTERVAL '2 days')
         ORDER BY ABS(sale_date - $3::date) ASC, created_at DESC
         LIMIT 1`,
        [itemName, pendingAmt, pp.pdate]
      );
      if (saleRes.rowCount) {
        const sale = saleRes.rows[0];
        const totalAmt = Number(sale.amount || 0);
        const paidAmt = Math.max(0, Math.round((totalAmt - pendingAmt) * 100) / 100);
        const formattedNote = `Paid: ${paidAmt} RM | Pending: ${pendingAmt} RM (${restNote || rawNote})`.slice(0, 200);
        await pool.query(
          `UPDATE beverage_sales SET amount = $2, note = $3 WHERE id = $1`,
          [sale.id, paidAmt, formattedNote]
        );
        await pool.query(
          `UPDATE pending_payments SET note = $2, updated_at = NOW() WHERE id = $1`,
          [pp.id, `[${itemName}] ${restNote} (Paid: ${paidAmt} RM)`.slice(0, 200)]
        );
      }
    }
    await pool.query(
      "INSERT INTO app_migrations (name) VALUES ('split_protein_pending_sales_v2')"
    );
  }

  // One-time migration: sync member statuses with the 5-day Inactive -> day 6 Expired rule
  const statusMig = await pool.query(
    "SELECT 1 FROM app_migrations WHERE name = 'sync_5day_inactive_expired_v1'"
  );
  if (!statusMig.rowCount) {
    await pool.query(
      `UPDATE members SET status = 'Inactive', updated_at = NOW()
       WHERE status = 'Active'
         AND renewal_date < CURRENT_DATE
         AND renewal_date >= CURRENT_DATE - INTERVAL '5 days'`
    );
    await pool.query(
      `UPDATE members SET status = 'Expired', updated_at = NOW()
       WHERE status IN ('Active', 'Inactive')
         AND renewal_date < CURRENT_DATE - INTERVAL '5 days'`
    );
    await pool.query(
      "INSERT INTO app_migrations (name) VALUES ('sync_5day_inactive_expired_v1')"
    );
  }

  // Seed default stock items if empty
  const monthKey = new Date().toISOString().slice(0, 7);
  const existingStock = await pool.query('SELECT COUNT(*)::int AS cnt FROM stock_items');
  if (Number(existingStock.rows[0]?.cnt ?? 0) === 0) {
    const defaults = [
      ['Yellow', 'Drinks', 7, 0, 0, monthKey, false],
      ['Yellow Red', 'Drinks', 5, 17, 17, monthKey, false],
      ['Yellow Orange', 'Drinks', 5, 15, 15, monthKey, false],
      ['Yellow Yellow', 'Drinks', 5, 10, 10, monthKey, false],
      ['Black Red', 'Drinks', 5, 7, 7, monthKey, false],
      ['Water', 'Water', 2, 10, 10, monthKey, false],
      ['Whey Depot', 'Proteins', 5, 9, 9, monthKey, false],
      ['Coffee Blend', 'Proteins', 30, 20, 20, monthKey, false],
      ['Creatine', 'Proteins', 190, 1, 1, monthKey, false],
      ['ISO Ject', 'Proteins', 550, 2, 2, monthKey, false],
      ['Carnigen', 'Proteins', 200, 2, 2, monthKey, false],
      ['EVP', 'Proteins', 230, 4, 4, monthKey, false],
    ];
    for (const d of defaults) {
      await pool.query(
        `INSERT INTO stock_items (item_name, category, unit_price, current_stock, month_start_stock, month_key, is_custom)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (item_name) DO NOTHING`,
        d
      );
    }
  }
}
