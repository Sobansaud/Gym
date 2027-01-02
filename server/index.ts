import 'dotenv/config';
import express from 'express';
import { ensureSchema, pool } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.json({ limit: '5mb' }));

function mapMemberRow(row: Record<string, unknown>) {
  return {
    memberId: row.member_id as string,
    fullName: row.full_name as string,
    phone: row.phone as string,
    address: (row.address as string) || '',
    monthlyFee: Number(row.monthly_fee),
    registrationFee: Number(row.registration_fee ?? 0),
    discountPercent: Number(row.discount_percent ?? 0),
    profilePicture: (row.profile_picture as string) || '',
    receiptDataUrl: (row.receipt_data_url as string) || '',
    note: (row.note as string) || '',
    language: ((row.language as string) || 'English') as 'English' | 'Chinese' | 'Burmese' | 'Malay',
    doorAccess: ((row.door_access as string) || 'Face ID') as 'Face ID' | 'Fingerprint' | 'Password' | 'Not Yet',
    startDate: row.start_date as string,
    renewalDate: row.renewal_date as string,
    status: row.status as 'Active' | 'Expired' | 'Inactive',
    hasIdCard: Boolean(row.has_id_card),
    idCardThumb: (row.id_card_thumb as string) || '',
    isDemo: Boolean(row.is_demo),
    createdBy: (row.created_by as string) || 'admin',
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

function mapAttendanceRow(row: Record<string, unknown>) {
  return {
    id: row.id as string,
    memberId: row.member_id as string,
    date: row.date as string,
    monthKey: row.month_key as string,
    memberMonthKey: row.member_month_key as string,
    status: row.status as 'Present' | 'Absent',
    note: (row.note as string) || '',
    markedBy: (row.marked_by as string) || 'admin',
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'gym' });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// List all members
app.get('/api/members', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM members ORDER BY created_at DESC'
    );
    res.json(result.rows.map(mapMemberRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Create a member
app.post('/api/members', async (req, res) => {
  const {
    memberId,
    fullName,
    phone,
    address = '',
    monthlyFee = 110,
    registrationFee = 0,
    discountPercent = 0,
    profilePicture = '',
    receiptDataUrl = '',
    note = '',
    language = 'English',
    doorAccess = 'Face ID',
    paymentMethod,
    firstPaymentAmount,
    startDate,
    renewalDate,
    status,
    imageDataUrl,
    thumbDataUrl,
    mimeType,
    createdBy = 'admin',
  } = req.body;

  const id = String(memberId || '').trim();
  const trimmedNote = String(note || '').trim().slice(0, 200);
  if (!id) {
    res.status(400).json({ error: 'Member ID is required.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT member_id FROM members WHERE member_id = $1',
      [id]
    );
    if (existing.rowCount && existing.rowCount > 0) {
      await client.query('ROLLBACK');
      res.status(409).json({
        error: `Member ID "${id}" already exists. Please choose a unique Member ID.`,
      });
      return;
    }

    const trimmedName = String(fullName || '').trim();
    const dupName = await client.query(
      'SELECT member_id, full_name FROM members WHERE LOWER(TRIM(full_name)) = LOWER($1)',
      [trimmedName]
    );
    if (dupName.rowCount && dupName.rowCount > 0) {
      await client.query('ROLLBACK');
      res.status(409).json({
        error: `A member named "${trimmedName}" already exists (${dupName.rows[0].member_id}). Phone numbers can be the same, but Member Name must be unique.`,
      });
      return;
    }

    const hasIdCard = Boolean(imageDataUrl && thumbDataUrl);
    const feeVal = Math.max(0, Math.round(Number(monthlyFee) || 0));
    const inserted = await client.query(
      `INSERT INTO members (
        member_id, full_name, phone, address, monthly_fee,
        registration_fee, discount_percent, profile_picture, receipt_data_url, note,
        language, door_access,
        start_date, renewal_date, status, has_id_card, id_card_thumb,
        is_demo, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, FALSE, $18)
      RETURNING *`,
      [
        id,
        String(fullName || '').trim(),
        String(phone || '').trim(),
        String(address || '').trim(),
        feeVal,
        Math.max(0, Math.round(Number(registrationFee) || 0)),
        Math.max(0, Math.round(Number(discountPercent) || 0)),
        String(profilePicture || ''),
        String(receiptDataUrl || ''),
        trimmedNote,
        String(language || 'English'),
        String(doorAccess || 'Face ID'),
        startDate,
        renewalDate,
        status || 'Active',
        hasIdCard,
        hasIdCard ? String(thumbDataUrl) : '',
        createdBy,
      ]
    );

    if (hasIdCard) {
      await client.query(
        `INSERT INTO member_cards (member_id, image_data_url, mime_type, updated_by)
         VALUES ($1, $2, $3, $4)`,
        [id, imageDataUrl, mimeType || 'image/jpeg', createdBy]
      );
    }

    // Auto-create pending payment if a note was provided during signup
    if (trimmedNote) {
      const numMatch = trimmedNote.match(/\d+/);
      const pendingAmt = numMatch ? Math.max(0, Number(numMatch[0])) : 0;
      await client.query(
        `INSERT INTO pending_payments (member_id, pending_amount, note, payment_method)
         VALUES ($1, $2, $3, $4)`,
        [id, pendingAmt, trimmedNote, paymentMethod === 'Scan' ? 'Scan' : 'Cash']
      );
    }

    // Auto-record first payment in Today's Member Cash / Scan when adding a new member
    if (paymentMethod === 'Cash' || paymentMethod === 'Scan') {
      const payAmt = Math.max(
        0,
        Math.round(
          Number(firstPaymentAmount !== undefined ? firstPaymentAmount : feeVal) || 0
        )
      );
      const todayPayDate = new Date().toISOString().slice(0, 10);
      await client.query(
        `INSERT INTO member_payments (member_id, amount, payment_method, payment_date, note, receipt_data_url)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          id,
          payAmt,
          paymentMethod,
          todayPayDate,
          `Renewed until ${renewalDate}`,
          String(receiptDataUrl || ''),
        ]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(mapMemberRow(inserted.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Update a member
app.put('/api/members/:memberId', async (req, res) => {
  const id = req.params.memberId;
  const {
    fullName,
    phone,
    address = '',
    monthlyFee = 110,
    registrationFee = 0,
    discountPercent = 0,
    profilePicture,
    receiptDataUrl,
    note = '',
    language = 'English',
    doorAccess = 'Face ID',
    startDate,
    renewalDate,
    status,
    imageDataUrl,
    thumbDataUrl,
    mimeType,
    removeIdCard,
    updatedBy = 'admin',
  } = req.body;

  const trimmedNote = String(note || '').trim().slice(0, 200);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const current = await client.query(
      'SELECT has_id_card, id_card_thumb, profile_picture, receipt_data_url, note FROM members WHERE member_id = $1',
      [id]
    );
    if (!current.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: `Member "${id}" not found.` });
      return;
    }

    const trimmedName = String(fullName || '').trim();
    if (trimmedName) {
      const dupName = await client.query(
        'SELECT member_id FROM members WHERE LOWER(TRIM(full_name)) = LOWER($1) AND member_id <> $2',
        [trimmedName, id]
      );
      if (dupName.rowCount && dupName.rowCount > 0) {
        await client.query('ROLLBACK');
        res.status(409).json({
          error: `Another member named "${trimmedName}" already exists (${dupName.rows[0].member_id}). Phone numbers can be the same, but Member Name must be unique.`,
        });
        return;
      }
    }

    let nextHasIdCard = Boolean(current.rows[0].has_id_card);
    let nextThumb = String(current.rows[0].id_card_thumb || '');
    const nextProfilePic =
      profilePicture !== undefined
        ? String(profilePicture || '')
        : String(current.rows[0].profile_picture || '');
    const nextReceiptDataUrl =
      receiptDataUrl !== undefined
        ? String(receiptDataUrl || '')
        : String(current.rows[0].receipt_data_url || '');
    const prevNote = String(current.rows[0].note || '');

    if (removeIdCard) {
      nextHasIdCard = false;
      nextThumb = '';
      await client.query('DELETE FROM member_cards WHERE member_id = $1', [id]);
    } else if (imageDataUrl && thumbDataUrl) {
      nextHasIdCard = true;
      nextThumb = String(thumbDataUrl);
      await client.query(
        `INSERT INTO member_cards (member_id, image_data_url, mime_type, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (member_id) DO UPDATE SET
           image_data_url = EXCLUDED.image_data_url,
           mime_type = EXCLUDED.mime_type,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [id, imageDataUrl, mimeType || 'image/jpeg', updatedBy]
      );
    }

    const updated = await client.query(
      `UPDATE members SET
        full_name = $2,
        phone = $3,
        address = $4,
        monthly_fee = $5,
        registration_fee = $6,
        discount_percent = $7,
        profile_picture = $8,
        receipt_data_url = $9,
        note = $10,
        language = $11,
        door_access = $12,
        start_date = $13,
        renewal_date = $14,
        status = $15,
        has_id_card = $16,
        id_card_thumb = $17,
        updated_at = NOW()
      WHERE member_id = $1
      RETURNING *`,
      [
        id,
        String(fullName || '').trim(),
        String(phone || '').trim(),
        String(address || '').trim(),
        Math.max(0, Math.round(Number(monthlyFee) || 0)),
        Math.max(0, Math.round(Number(registrationFee) || 0)),
        Math.max(0, Math.round(Number(discountPercent) || 0)),
        nextProfilePic,
        nextReceiptDataUrl,
        trimmedNote,
        String(language || 'English'),
        String(doorAccess || 'Face ID'),
        startDate,
        renewalDate,
        status || 'Active',
        nextHasIdCard,
        nextThumb,
      ]
    );

    if (trimmedNote && trimmedNote !== prevNote) {
      const numMatch = trimmedNote.match(/\d+/);
      const pendingAmt = numMatch ? Math.max(0, Number(numMatch[0])) : 0;
      await client.query(
        `INSERT INTO pending_payments (member_id, pending_amount, note, payment_method)
         VALUES ($1, $2, $3, 'Cash')`,
        [id, pendingAmt, trimmedNote]
      );
    }

    await client.query('COMMIT');
    res.json(mapMemberRow(updated.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Delete a member (cascades to member_cards and attendance)
app.delete('/api/members/:memberId', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM members WHERE member_id = $1',
      [req.params.memberId]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Get member ID card
app.get('/api/members/:memberId/card', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM member_cards WHERE member_id = $1',
      [req.params.memberId]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Card not found.' });
      return;
    }
    const row = result.rows[0];
    res.json({
      memberId: row.member_id,
      imageDataUrl: row.image_data_url,
      mimeType: row.mime_type,
      updatedBy: row.updated_by,
      updatedAt: new Date(row.updated_at).toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Upload or replace member ID card
app.put('/api/members/:memberId/card', async (req, res) => {
  const id = req.params.memberId;
  const { imageDataUrl, thumbDataUrl, mimeType, updatedBy = 'admin' } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO member_cards (member_id, image_data_url, mime_type, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (member_id) DO UPDATE SET
         image_data_url = EXCLUDED.image_data_url,
         mime_type = EXCLUDED.mime_type,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [id, imageDataUrl, mimeType || 'image/jpeg', updatedBy]
    );
    await client.query(
      `UPDATE members SET has_id_card = TRUE, id_card_thumb = $2, updated_at = NOW() WHERE member_id = $1`,
      [id, thumbDataUrl || '']
    );
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

function addMonthsStr(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const targetDay = dt.getDate();
  dt.setMonth(dt.getMonth() + months);
  if (dt.getDate() !== targetDay) {
    dt.setDate(0);
  }
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addOneMonthStr(dateStr: string): string {
  return addMonthsStr(dateStr, 1);
}

// Mark member expired (moves to Expired Members list)
app.patch('/api/members/:memberId/expire', async (req, res) => {
  const id = req.params.memberId;
  try {
    const result = await pool.query(
      `UPDATE members SET
        status = 'Expired',
        updated_at = NOW()
      WHERE member_id = $1
      RETURNING *`,
      [id]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    res.json(mapMemberRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Mark member inactive (moves to Inactive list)
app.patch('/api/members/:memberId/inactive', async (req, res) => {
  const id = req.params.memberId;
  try {
    const result = await pool.query(
      `UPDATE members SET
        status = 'Inactive',
        updated_at = NOW()
      WHERE member_id = $1
      RETURNING *`,
      [id]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    res.json(mapMemberRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Renew membership / update payment date (and log member_payments)
app.patch('/api/members/:memberId/renew', async (req, res) => {
  const id = req.params.memberId;
  const { renewalDate, monthlyFee, paymentMethod = 'Cash' } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const todayStr = new Date().toISOString().slice(0, 10);
    const nextStatus = renewalDate < todayStr ? 'Inactive' : 'Active';
    const fee = Math.round(Number(monthlyFee) || 0);
    const result = await client.query(
      `UPDATE members SET
        renewal_date = $2,
        monthly_fee = $3,
        status = $4,
        updated_at = NOW()
      WHERE member_id = $1
      RETURNING *`,
      [id, renewalDate, fee, nextStatus]
    );
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const method = paymentMethod === 'Scan' ? 'Scan' : 'Cash';
    await client.query(
      `INSERT INTO member_payments (member_id, amount, payment_method, payment_date, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, fee, method, todayStr, `Membership renewed until ${renewalDate}`]
    );

    await client.query('COMMIT');
    res.json(mapMemberRow(result.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Attendance by date
app.get('/api/attendance', async (req, res) => {
  const dateStr = String(req.query.date || '');
  if (!dateStr) {
    res.status(400).json({ error: 'date query parameter is required.' });
    return;
  }
  try {
    const result = await pool.query(
      'SELECT * FROM attendance WHERE date = $1',
      [dateStr]
    );
    res.json(result.rows.map(mapAttendanceRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Attendance for a member in a month
app.get('/api/attendance/member/:memberId', async (req, res) => {
  const memberId = req.params.memberId;
  const monthKey = String(req.query.monthKey || '');
  if (!monthKey) {
    res.status(400).json({ error: 'monthKey query parameter is required.' });
    return;
  }
  try {
    const memberMonthKey = `${memberId}__${monthKey}`;
    const result = await pool.query(
      'SELECT * FROM attendance WHERE member_month_key = $1 ORDER BY date ASC',
      [memberMonthKey]
    );
    res.json(result.rows.map(mapAttendanceRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Mark / update attendance
app.put('/api/attendance', async (req, res) => {
  const { memberId, date, status, note = '', markedBy = 'admin' } = req.body;
  if (!memberId || !date || !status) {
    res.status(400).json({ error: 'memberId, date, and status are required.' });
    return;
  }
  const id = `${memberId}__${date}`;
  const monthKey = String(date).slice(0, 7);
  const memberMonthKey = `${memberId}__${monthKey}`;

  try {
    const result = await pool.query(
      `INSERT INTO attendance (
        id, member_id, date, month_key, member_month_key, status, note, marked_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        note = EXCLUDED.note,
        marked_by = EXCLUDED.marked_by,
        updated_at = NOW()
      RETURNING *`,
      [id, memberId, date, monthKey, memberMonthKey, status, String(note).slice(0, 200), markedBy]
    );
    res.json(mapAttendanceRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Clear attendance
app.delete('/api/attendance/:memberId/:date', async (req, res) => {
  const id = `${req.params.memberId}__${req.params.date}`;
  try {
    await pool.query('DELETE FROM attendance WHERE id = $1', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

function mapWalkInRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    customerName: row.customer_name as string,
    phone: row.phone as string,
    paymentMethod: row.payment_method as 'Cash' | 'Scan',
    amount: Number(row.amount ?? 7),
    receiptDataUrl: (row.receipt_data_url as string) || '',
    visitDate: row.visit_date as string,
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

// Search distinct previous walk-in customers by name/phone
app.get('/api/walk-ins/history', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT ON (LOWER(customer_name), phone)
         id, customer_name, phone, payment_method, amount, visit_date, created_at, updated_at, receipt_data_url
       FROM walk_in_customers
       ORDER BY LOWER(customer_name), phone, created_at DESC
       LIMIT 200`
    );
    res.json(result.rows.map(mapWalkInRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// List walk-in customers by date
app.get('/api/walk-ins', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const result = await pool.query(
      'SELECT * FROM walk_in_customers WHERE visit_date = $1 ORDER BY created_at DESC',
      [dateStr]
    );
    res.json(result.rows.map(mapWalkInRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Add walk-in customer
app.post('/api/walk-ins', async (req, res) => {
  const { customerName, phone, paymentMethod, amount = 7, visitDate, receiptDataUrl = '' } = req.body;
  const name = String(customerName || '').trim();
  const phoneStr = String(phone || '').trim();
  const method = paymentMethod === 'Scan' ? 'Scan' : 'Cash';
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const date = visitDate || new Date().toISOString().slice(0, 10);

  if (!name || !phoneStr) {
    res.status(400).json({ error: 'Customer name and phone number are required.' });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO walk_in_customers (customer_name, phone, payment_method, amount, visit_date, receipt_data_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [name, phoneStr, method, amt, date, String(receiptDataUrl || '')]
    );
    res.status(201).json(mapWalkInRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Update walk-in customer
app.put('/api/walk-ins/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { customerName, phone, paymentMethod, amount = 500, visitDate, receiptDataUrl } = req.body;
  const name = String(customerName || '').trim();
  const phoneStr = String(phone || '').trim();
  const method = paymentMethod === 'Scan' ? 'Scan' : 'Cash';
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const receiptVal = receiptDataUrl === undefined ? null : String(receiptDataUrl || '');

  if (!name || !phoneStr) {
    res.status(400).json({ error: 'Customer name and phone number are required.' });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE walk_in_customers SET
        customer_name = $2,
        phone = $3,
        payment_method = $4,
        amount = $5,
        visit_date = COALESCE($6, visit_date),
        receipt_data_url = COALESCE($7, receipt_data_url),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [id, name, phoneStr, method, amt, visitDate || null, receiptVal]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Walk-in customer not found.' });
      return;
    }
    res.json(mapWalkInRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Delete walk-in customer
app.delete('/api/walk-ins/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await pool.query(
      'DELETE FROM walk_in_customers WHERE id = $1',
      [id]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Walk-in customer not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

function mapMemberPaymentRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    memberId: row.member_id as string,
    fullName: (row.full_name as string) || '',
    phone: (row.phone as string) || '',
    amount: Number(row.amount),
    paymentMethod: row.payment_method as 'Cash' | 'Scan',
    paymentDate: row.payment_date as string,
    note: (row.note as string) || '',
    receiptDataUrl: (row.receipt_data_url as string) || '',
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

// List member payments (by date or all)
app.get('/api/member-payments', async (req, res) => {
  const showAll = req.query.all === 'true';
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const result = showAll
      ? await pool.query(
          `SELECT mp.*, m.full_name, m.phone
           FROM member_payments mp
           JOIN members m ON m.member_id = mp.member_id
           ORDER BY mp.payment_date DESC, mp.created_at DESC`
        )
      : await pool.query(
          `SELECT mp.*, m.full_name, m.phone
           FROM member_payments mp
           JOIN members m ON m.member_id = mp.member_id
           WHERE mp.payment_date = $1
           ORDER BY mp.created_at DESC`,
          [dateStr]
        );
    res.json(result.rows.map(mapMemberPaymentRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Record a member payment (multi-month renewal support + receipt + pending)
app.post('/api/member-payments', async (req, res) => {
  const {
    memberId,
    amount,
    paymentMethod,
    paymentDate,
    note = '',
    pendingAmount,
    months = 1,
    receiptDataUrl = '',
  } = req.body;
  const id = String(memberId || '').trim();
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const method = paymentMethod === 'Scan' ? 'Scan' : 'Cash';
  const date = paymentDate || new Date().toISOString().slice(0, 10);
  const trimmedNote = String(note || '').trim().slice(0, 200);
  const monthsCount = Math.max(1, Math.min(24, Math.round(Number(months) || 1)));

  if (!id) {
    res.status(400).json({ error: 'Member ID is required.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const memRes = await client.query(
      'SELECT start_date, renewal_date, monthly_fee FROM members WHERE member_id = $1',
      [id]
    );
    if (!memRes.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const memberFee = Number(memRes.rows[0].monthly_fee || 0);
    const toDateOnly = (v: unknown) =>
      v instanceof Date ? v.toISOString().slice(0, 10) : String(v || '').slice(0, 10);
    const startStr = toDateOnly(memRes.rows[0].start_date);
    const oldRenewal = toDateOnly(memRes.rows[0].renewal_date);
    // Always preserve the day-of-month from start_date (e.g. Start 6 Dec -> Renewal always on the 6th)
    const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(oldRenewal)
      ? oldRenewal
      : /^\d{4}-\d{2}-\d{2}$/.test(startStr)
        ? startStr
        : String(date).slice(0, 10);
    const anchorDay = /^\d{4}-\d{2}-\d{2}$/.test(startStr)
      ? Number(startStr.slice(8, 10))
      : Number(baseDate.slice(8, 10));

    const [by, bm] = baseDate.split('-').map(Number);
    const targetDt = new Date(by, (bm || 1) - 1 + monthsCount, 1);
    const maxDay = new Date(targetDt.getFullYear(), targetDt.getMonth() + 1, 0).getDate();
    const clampedDay = Math.min(anchorDay || 1, maxDay);
    const nextRenewal = `${targetDt.getFullYear()}-${String(targetDt.getMonth() + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;

    await client.query(
      `UPDATE members SET
        renewal_date = $2,
        status = 'Active',
        updated_at = NOW()
      WHERE member_id = $1`,
      [id, nextRenewal]
    );

    const monthTag = monthsCount > 1 ? ` (${monthsCount} months)` : '';
    const inserted = await client.query(
      `INSERT INTO member_payments (member_id, amount, payment_method, payment_date, note, receipt_data_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        id,
        amt,
        method,
        date,
        (trimmedNote || `Renewed until ${nextRenewal}`) + monthTag,
        String(receiptDataUrl || ''),
      ]
    );

    // If note is written or pendingAmount > 0, record in pending_payments
    let resolvedPending = Number.isFinite(Number(pendingAmount))
      ? Math.max(0, Math.round(Number(pendingAmount)))
      : 0;
    if (resolvedPending === 0 && trimmedNote) {
      const numMatch = trimmedNote.match(/\d+/);
      if (numMatch) {
        resolvedPending = Math.max(0, Number(numMatch[0]));
      } else if (memberFee > amt) {
        resolvedPending = memberFee - amt;
      }
    }

    if (trimmedNote || resolvedPending > 0) {
      await client.query(
        `INSERT INTO pending_payments (member_id, pending_amount, note, payment_method)
         VALUES ($1, $2, $3, $4)`,
        [id, resolvedPending, trimmedNote || `${resolvedPending} RM pending`, method]
      );
    }

    const full = await client.query(
      `SELECT mp.*, m.full_name, m.phone
       FROM member_payments mp
       JOIN members m ON m.member_id = mp.member_id
       WHERE mp.id = $1`,
      [inserted.rows[0].id]
    );

    await client.query('COMMIT');
    res.status(201).json(mapMemberPaymentRow(full.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Update a member payment
app.put('/api/member-payments/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { memberId, amount, note = '', receiptDataUrl } = req.body;
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const receiptVal = receiptDataUrl === undefined ? null : String(receiptDataUrl || '');
  try {
    const result = await pool.query(
      `UPDATE member_payments SET
        member_id = COALESCE($2, member_id),
        amount = $3,
        note = $4,
        receipt_data_url = COALESCE($5, receipt_data_url)
      WHERE id = $1
      RETURNING id`,
      [id, memberId || null, amt, String(note).slice(0, 200), receiptVal]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    const full = await pool.query(
      `SELECT mp.*, m.full_name, m.phone
       FROM member_payments mp
       JOIN members m ON m.member_id = mp.member_id
       WHERE mp.id = $1`,
      [id]
    );
    res.json(mapMemberPaymentRow(full.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Delete a member payment
app.delete('/api/member-payments/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await pool.query('DELETE FROM member_payments WHERE id = $1', [id]);
    if (!result.rowCount) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

function mapPendingPaymentRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    memberId: row.member_id as string,
    fullName: (row.full_name as string) || '',
    phone: (row.phone as string) || '',
    pendingAmount: Number(row.pending_amount ?? 0),
    note: (row.note as string) || '',
    paymentMethod: (row.payment_method as 'Cash' | 'Scan') || 'Cash',
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

// List all pending payments
app.get('/api/pending-payments', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT pp.*, m.full_name, m.phone
       FROM pending_payments pp
       JOIN members m ON m.member_id = pp.member_id
       ORDER BY pp.created_at DESC`
    );
    res.json(result.rows.map(mapPendingPaymentRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Pay pending payment (Paid Full or Custom amount)
app.post('/api/pending-payments/:id/pay', async (req, res) => {
  const id = Number(req.params.id);
  const { mode = 'full', customAmount, paymentDate, paymentMethod } = req.body;
  const date = paymentDate || new Date().toISOString().slice(0, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cur = await client.query(
      'SELECT * FROM pending_payments WHERE id = $1',
      [id]
    );
    if (!cur.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Pending payment record not found.' });
      return;
    }

    const row = cur.rows[0];
    const currentPending = Number(row.pending_amount ?? 0);
    const method = paymentMethod === 'Scan' ? 'Scan' : (row.payment_method === 'Scan' ? 'Scan' : 'Cash');

    let payAmt = currentPending;
    if (mode === 'custom') {
      const requested = Math.max(0, Math.round(Number(customAmount) || 0));
      if (requested <= 0) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Custom amount must be greater than 0.' });
        return;
      }
      payAmt = currentPending > 0 ? Math.min(currentPending, requested) : requested;
    }

    if (payAmt > 0) {
      await client.query(
        `INSERT INTO member_payments (member_id, amount, payment_method, payment_date, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          row.member_id,
          payAmt,
          method,
          date,
          mode === 'full'
            ? `Pending Cleared (${row.note || 'Full'})`
            : `Partial Pending Paid (${payAmt} RM)`,
        ]
      );
    }

    const remaining = Math.max(0, currentPending - payAmt);
    if (mode === 'full' || remaining <= 0) {
      await client.query('DELETE FROM pending_payments WHERE id = $1', [id]);
      await client.query('COMMIT');
      res.json({ cleared: true, paidAmount: payAmt, remainingAmount: 0 });
    } else {
      const updated = await client.query(
        `UPDATE pending_payments SET
          pending_amount = $2,
          note = $3,
          updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, remaining, `${remaining} RM pending`]
      );
      await client.query('COMMIT');
      res.json({
        cleared: false,
        paidAmount: payAmt,
        remainingAmount: remaining,
        record: updated.rows[0],
      });
    }
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Update pending payment (Admin edit)
app.put('/api/pending-payments/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { pendingAmount, note, paymentMethod } = req.body;
  const amt =
    pendingAmount !== undefined
      ? Math.max(0, Math.round((Number(pendingAmount) || 0) * 100) / 100)
      : null;
  const cleanNote = note !== undefined ? String(note).trim().slice(0, 200) : null;
  const method =
    paymentMethod === 'Scan' ? 'Scan' : paymentMethod === 'Cash' ? 'Cash' : null;

  try {
    const result = await pool.query(
      `UPDATE pending_payments SET
        pending_amount = COALESCE($2, pending_amount),
        note = COALESCE($3, note),
        payment_method = COALESCE($4, payment_method),
        updated_at = NOW()
      WHERE id = $1
      RETURNING id`,
      [id, amt, cleanNote, method]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Pending payment not found.' });
      return;
    }
    const full = await pool.query(
      `SELECT pp.*, m.full_name, m.phone
       FROM pending_payments pp
       JOIN members m ON m.member_id = pp.member_id
       WHERE pp.id = $1`,
      [id]
    );
    res.json(mapPendingPaymentRow(full.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Delete pending payment
app.delete('/api/pending-payments/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await pool.query('DELETE FROM pending_payments WHERE id = $1', [id]);
    if (!result.rowCount) {
      res.status(404).json({ error: 'Pending payment not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

function mapBeverageRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    category: row.category as string,
    itemName: (row.item_name as string) || '',
    quantity: Number(row.quantity ?? 1),
    amount: Number(row.amount ?? 0),
    paymentMethod: row.payment_method as 'Cash' | 'Scan',
    note: (row.note as string) || '',
    receiptDataUrl: (row.receipt_data_url as string) || '',
    saleDate: row.sale_date as string,
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

// List beverage / protein sales by date
app.get('/api/beverage-sales', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const result = await pool.query(
      'SELECT * FROM beverage_sales WHERE sale_date = $1 ORDER BY created_at DESC',
      [dateStr]
    );
    res.json(result.rows.map(mapBeverageRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Add beverage / protein / custom sale (and decrement stock_items + optional pending payment for Protein)
app.post('/api/beverage-sales', async (req, res) => {
  const {
    category,
    itemName = '',
    quantity = 1,
    amount,
    paymentMethod,
    saleDate,
    receiptDataUrl = '',
    note = '',
    memberId = '',
  } = req.body;
  const validCat = String(category || 'Water');
  const method = paymentMethod === 'Scan' ? 'Scan' : 'Cash';
  const qty = Math.max(1, Math.round(Number(quantity) || 1));
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const date = saleDate || new Date().toISOString().slice(0, 10);
  const label = String(itemName || '').trim() || validCat;
  const trimmedNote = String(note || '').trim().slice(0, 200);
  const targetMemberId = String(memberId || '').trim();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // If Protein sale has a pending note (e.g. "400 RM pending" on a 500 RM item),
    // record ONLY the paid portion (100 RM) in today's beverage_sales,
    // and put the pending portion (400 RM) in pending_payments.
    let pendingAmt = 0;
    let paidAmt = amt;
    let storedNote = trimmedNote;
    if (validCat === 'Proteins' && trimmedNote && targetMemberId) {
      const numMatch = trimmedNote.match(/\d+(?:\.\d+)?/);
      pendingAmt = numMatch ? Math.max(0, Math.round(Number(numMatch[0]) * 100) / 100) : 0;
      if (pendingAmt > 0 && pendingAmt <= amt) {
        paidAmt = Math.max(0, Math.round((amt - pendingAmt) * 100) / 100);
      }
      storedNote = `Paid: ${paidAmt} RM | Pending: ${pendingAmt} RM (${trimmedNote})`.slice(0, 200);
    }

    const result = await client.query(
      `INSERT INTO beverage_sales (category, item_name, quantity, amount, payment_method, sale_date, receipt_data_url, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [validCat, label, qty, paidAmt, method, date, String(receiptDataUrl || ''), storedNote]
    );

    // Automatically deduct from stock_items if a matching item exists
    await client.query(
      `UPDATE stock_items SET current_stock = GREATEST(0, current_stock - $2)
       WHERE LOWER(item_name) = LOWER($1)`,
      [label, qty]
    );

    if (validCat === 'Proteins' && trimmedNote && targetMemberId) {
      await client.query(
        `INSERT INTO pending_payments (member_id, pending_amount, note, payment_method)
         VALUES ($1, $2, $3, $4)`,
        [targetMemberId, pendingAmt, `[${label}] ${trimmedNote} (Paid: ${paidAmt} RM)`, method]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(mapBeverageRow(result.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Walk-in Promotions endpoints
function mapPromoRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    customerName: row.customer_name as string,
    phone: row.phone as string,
    promotionType: row.promotion_type as 'Review' | 'TikTok' | 'Instagram' | 'Free',
    receiptDataUrl: (row.receipt_data_url as string) || '',
    visitDate: row.visit_date as string,
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

app.get('/api/walk-in-promotions', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const result = await pool.query(
      'SELECT * FROM walk_in_promotions WHERE visit_date = $1 ORDER BY created_at DESC',
      [dateStr]
    );
    res.json(result.rows.map(mapPromoRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/walk-in-promotions', async (req, res) => {
  const { customerName, phone, promotionType = 'Review', visitDate, receiptDataUrl = '' } = req.body;
  const name = String(customerName || '').trim();
  const phoneStr = String(phone || '').trim();
  const validTypes = ['Review', 'TikTok', 'Instagram', 'Free'];
  const pType = validTypes.includes(promotionType) ? promotionType : 'Review';
  const date = visitDate || new Date().toISOString().slice(0, 10);
  if (!name || !phoneStr) {
    res.status(400).json({ error: 'Customer name and phone number are required.' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO walk_in_promotions (customer_name, phone, promotion_type, visit_date, receipt_data_url)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [name, phoneStr, pType, date, String(receiptDataUrl || '')]
    );
    res.status(201).json(mapPromoRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/walk-in-promotions/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    await pool.query('DELETE FROM walk_in_promotions WHERE id = $1', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Stock Management endpoints
function mapStockRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    itemName: row.item_name as string,
    category: row.category as string,
    unitPrice: Number(row.unit_price ?? 0),
    currentStock: Number(row.current_stock ?? 0),
    monthStartStock: Number(row.month_start_stock ?? 0),
    monthKey: (row.month_key as string) || '',
    isCustom: Boolean(row.is_custom),
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

app.get('/api/stock', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  const monthKey = dateStr.slice(0, 7);
  try {
    const [itemsRes, daySoldRes, monthSoldRes, afterDateSoldRes] = await Promise.all([
      pool.query('SELECT * FROM stock_items ORDER BY category ASC, id ASC'),
      pool.query(
        `SELECT LOWER(item_name) AS key_name, SUM(quantity)::int AS qty
         FROM beverage_sales
         WHERE sale_date = $1
         GROUP BY LOWER(item_name)`,
        [dateStr]
      ),
      pool.query(
        `SELECT LOWER(item_name) AS key_name, SUM(quantity)::int AS qty
         FROM beverage_sales
         WHERE TO_CHAR(sale_date, 'YYYY-MM') = $1
         GROUP BY LOWER(item_name)`,
        [monthKey]
      ),
      pool.query(
        `SELECT LOWER(item_name) AS key_name, SUM(quantity)::int AS qty
         FROM beverage_sales
         WHERE sale_date > $1
         GROUP BY LOWER(item_name)`,
        [dateStr]
      ),
    ]);
    const dayMap = new Map<string, number>();
    daySoldRes.rows.forEach((r) => dayMap.set(String(r.key_name), Number(r.qty)));
    const monthMap = new Map<string, number>();
    monthSoldRes.rows.forEach((r) => monthMap.set(String(r.key_name), Number(r.qty)));
    const afterMap = new Map<string, number>();
    afterDateSoldRes.rows.forEach((r) => afterMap.set(String(r.key_name), Number(r.qty)));

    const items = itemsRes.rows.map((r) => {
      const mapped = mapStockRow(r);
      const key = mapped.itemName.toLowerCase();
      const remainingOnDate = mapped.currentStock + (afterMap.get(key) || 0);
      return {
        ...mapped,
        soldOnDate: dayMap.get(key) || 0,
        soldInMonth: monthMap.get(key) || 0,
        remainingOnDate,
        monthEndStock: mapped.currentStock,
      };
    });
    res.json({ date: dateStr, monthKey, items });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/stock', async (req, res) => {
  const { itemName, category = 'Other', unitPrice = 0, currentStock = 0, isCustom = true } = req.body;
  const name = String(itemName || '').trim();
  const price = Math.max(0, Math.round(Number(unitPrice) || 0));
  const stock = Math.max(0, Math.round(Number(currentStock) || 0));
  const monthKey = new Date().toISOString().slice(0, 7);
  if (!name) {
    res.status(400).json({ error: 'Item name is required.' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO stock_items (item_name, category, unit_price, current_stock, month_start_stock, month_key, is_custom)
       VALUES ($1, $2, $3, $4, $4, $5, $6)
       ON CONFLICT (item_name) DO UPDATE SET
         category = EXCLUDED.category,
         unit_price = EXCLUDED.unit_price,
         current_stock = EXCLUDED.current_stock
       RETURNING *`,
      [name, String(category || 'Other'), price, stock, monthKey, Boolean(isCustom)]
    );
    res.status(201).json(mapStockRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/stock/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { unitPrice, currentStock, monthStartStock } = req.body;
  try {
    const result = await pool.query(
      `UPDATE stock_items SET
        unit_price = COALESCE($2, unit_price),
        current_stock = COALESCE($3, current_stock),
        month_start_stock = COALESCE($4, month_start_stock)
       WHERE id = $1
       RETURNING *`,
      [
        id,
        unitPrice !== undefined ? Math.max(0, Math.round(Number(unitPrice))) : null,
        currentStock !== undefined ? Math.max(0, Math.round(Number(currentStock))) : null,
        monthStartStock !== undefined ? Math.max(0, Math.round(Number(monthStartStock))) : null,
      ]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Stock item not found.' });
      return;
    }
    res.json(mapStockRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/stock/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    await pool.query('DELETE FROM stock_items WHERE id = $1', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Update beverage / protein sale (and keep stock_items in sync)
app.put('/api/beverage-sales/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { category, itemName = '', quantity = 1, amount, receiptDataUrl } = req.body;
  const validCat = category === 'Drinks' || category === 'Proteins' ? category : 'Water';
  const qty = Math.max(1, Math.round(Number(quantity) || 1));
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const label = String(itemName || '').trim() || validCat;
  const receiptVal = receiptDataUrl === undefined ? null : String(receiptDataUrl || '');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prev = await client.query('SELECT item_name, quantity FROM beverage_sales WHERE id = $1', [id]);
    if (!prev.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Sale record not found.' });
      return;
    }
    const oldName = String(prev.rows[0].item_name || '');
    const oldQty = Number(prev.rows[0].quantity) || 0;

    // Restore old quantity, then deduct new quantity
    await client.query(
      `UPDATE stock_items SET current_stock = current_stock + $2
       WHERE LOWER(item_name) = LOWER($1)`,
      [oldName, oldQty]
    );
    await client.query(
      `UPDATE stock_items SET current_stock = GREATEST(0, current_stock - $2)
       WHERE LOWER(item_name) = LOWER($1)`,
      [label, qty]
    );

    const result = await client.query(
      `UPDATE beverage_sales SET
        category = $2,
        item_name = $3,
        quantity = $4,
        amount = $5,
        receipt_data_url = COALESCE($6, receipt_data_url)
      WHERE id = $1
      RETURNING *`,
      [id, validCat, label, qty, amt, receiptVal]
    );
    await client.query('COMMIT');
    res.json(mapBeverageRow(result.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Delete beverage / protein sale (and restore stock_items)
app.delete('/api/beverage-sales/:id', async (req, res) => {
  const id = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'DELETE FROM beverage_sales WHERE id = $1 RETURNING item_name, quantity',
      [id]
    );
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Sale record not found.' });
      return;
    }
    const { item_name, quantity } = result.rows[0];
    await client.query(
      `UPDATE stock_items SET current_stock = current_stock + $2
       WHERE LOWER(item_name) = LOWER($1)`,
      [String(item_name || ''), Number(quantity) || 0]
    );
    await client.query('COMMIT');
    res.json({ deleted: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

function mapStaffPaymentRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    staffName: row.staff_name as string,
    phone: row.phone as string,
    amount: Number(row.amount ?? 0),
    paymentDate: row.payment_date as string,
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

// List staff payments by date
app.get('/api/staff-payments', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const result = await pool.query(
      'SELECT * FROM staff_payments WHERE payment_date = $1 ORDER BY created_at DESC',
      [dateStr]
    );
    res.json(result.rows.map(mapStaffPaymentRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Add staff payment (supports decimals/cents)
app.post('/api/staff-payments', async (req, res) => {
  const { staffName, phone, amount, paymentDate } = req.body;
  const name = String(staffName || '').trim();
  const phoneStr = String(phone || '').trim();
  const amt = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);
  const date = paymentDate || new Date().toISOString().slice(0, 10);

  if (!name || !phoneStr) {
    res.status(400).json({ error: 'Staff name and phone number are required.' });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO staff_payments (staff_name, phone, amount, payment_date)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, phoneStr, amt, date]
    );
    res.status(201).json(mapStaffPaymentRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Update staff payment (supports decimals/cents)
app.put('/api/staff-payments/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { staffName, phone, amount } = req.body;
  const name = String(staffName || '').trim();
  const phoneStr = String(phone || '').trim();
  const amt = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);

  if (!name || !phoneStr) {
    res.status(400).json({ error: 'Staff name and phone number are required.' });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE staff_payments SET
        staff_name = $2,
        phone = $3,
        amount = $4
      WHERE id = $1
      RETURNING *`,
      [id, name, phoneStr, amt]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Staff payment not found.' });
      return;
    }
    res.json(mapStaffPaymentRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Delete staff payment
app.delete('/api/staff-payments/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await pool.query('DELETE FROM staff_payments WHERE id = $1', [id]);
    if (!result.rowCount) {
      res.status(404).json({ error: 'Staff payment not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

function mapExpenseRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    description: row.description as string,
    amount: Number(row.amount ?? 0),
    expenseDate: row.expense_date as string,
    receiptDataUrl: (row.receipt_data_url as string) || '',
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

// List expenses by date
app.get('/api/expenses', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const result = await pool.query(
      'SELECT * FROM expenses WHERE expense_date = $1 ORDER BY created_at DESC',
      [dateStr]
    );
    res.json(result.rows.map(mapExpenseRow));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Add expense (supports decimals/cents & receipt)
app.post('/api/expenses', async (req, res) => {
  const { description, amount, expenseDate, receiptDataUrl = '' } = req.body;
  const desc = String(description || '').trim();
  const amt = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);
  const date = expenseDate || new Date().toISOString().slice(0, 10);

  if (!desc) {
    res.status(400).json({ error: 'Expense description is required.' });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO expenses (description, amount, expense_date, receipt_data_url)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [desc.slice(0, 200), amt, date, String(receiptDataUrl || '')]
    );
    res.status(201).json(mapExpenseRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Update expense (supports decimals/cents)
app.put('/api/expenses/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { description, amount, receiptDataUrl } = req.body;
  const desc = String(description || '').trim();
  const amt = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);
  const receiptVal = receiptDataUrl === undefined ? null : String(receiptDataUrl || '');

  if (!desc) {
    res.status(400).json({ error: 'Expense description is required.' });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE expenses SET
        description = $2,
        amount = $3,
        receipt_data_url = COALESCE($4, receipt_data_url)
      WHERE id = $1
      RETURNING *`,
      [id, desc.slice(0, 200), amt, receiptVal]
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json(mapExpenseRow(result.rows[0]));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Delete expense
app.delete('/api/expenses/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await pool.query('DELETE FROM expenses WHERE id = $1', [id]);
    if (!result.rowCount) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Grand total summary (today & date-wise range)
app.get('/api/grand-total', async (req, res) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const fromDate = String(req.query.from || todayStr);
  const toDate = String(req.query.to || fromDate);

  try {
    const [mpRes, wiRes, bevRes, spRes, expRes] = await Promise.all([
      pool.query(
        `SELECT mp.*, m.full_name, m.phone
         FROM member_payments mp
         JOIN members m ON m.member_id = mp.member_id
         WHERE mp.payment_date >= $1 AND mp.payment_date <= $2
         ORDER BY mp.payment_date DESC, mp.created_at DESC`,
        [fromDate, toDate]
      ),
      pool.query(
        `SELECT * FROM walk_in_customers
         WHERE visit_date >= $1 AND visit_date <= $2
         ORDER BY visit_date DESC, created_at DESC`,
        [fromDate, toDate]
      ),
      pool.query(
        `SELECT * FROM beverage_sales
         WHERE sale_date >= $1 AND sale_date <= $2
         ORDER BY sale_date DESC, created_at DESC`,
        [fromDate, toDate]
      ),
      pool.query(
        `SELECT * FROM staff_payments
         WHERE payment_date >= $1 AND payment_date <= $2
         ORDER BY payment_date DESC, created_at DESC`,
        [fromDate, toDate]
      ),
      pool.query(
        `SELECT * FROM expenses
         WHERE expense_date >= $1 AND expense_date <= $2
         ORDER BY expense_date DESC, created_at DESC`,
        [fromDate, toDate]
      ),
    ]);

    res.json({
      fromDate,
      toDate,
      memberPayments: mpRes.rows.map(mapMemberPaymentRow),
      walkIns: wiRes.rows.map(mapWalkInRow),
      beverageSales: bevRes.rows.map(mapBeverageRow),
      staffPayments: spRes.rows.map(mapStaffPaymentRow),
      expenses: expRes.rows.map(mapExpenseRow),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Month-wise Backup Export
app.get('/api/backup/export', async (req, res) => {
  const month = String(req.query.month || new Date().toISOString().slice(0, 7));
  try {
    const [
      membersRes,
      mpRes,
      wiRes,
      promoRes,
      bevRes,
      spRes,
      expRes,
      pendRes,
      stockRes,
      attRes,
    ] = await Promise.all([
      pool.query(
        `SELECT member_id, full_name, phone, address, monthly_fee, registration_fee, discount_percent,
                note, language, door_access, start_date, renewal_date, status, has_id_card, created_at
         FROM members
         ORDER BY member_id ASC`
      ),
      pool.query(
        `SELECT mp.id, mp.member_id, mp.amount, mp.payment_method, mp.payment_date, mp.note, mp.created_at
         FROM member_payments mp
         WHERE TO_CHAR(mp.payment_date, 'YYYY-MM') = $1
         ORDER BY mp.payment_date ASC, mp.id ASC`,
        [month]
      ),
      pool.query(
        `SELECT id, customer_name, phone, payment_method, amount, visit_date, created_at
         FROM walk_in_customers
         WHERE TO_CHAR(visit_date, 'YYYY-MM') = $1
         ORDER BY visit_date ASC, id ASC`,
        [month]
      ),
      pool.query(
        `SELECT id, customer_name, phone, promotion_type, visit_date, created_at
         FROM walk_in_promotions
         WHERE TO_CHAR(visit_date, 'YYYY-MM') = $1
         ORDER BY visit_date ASC, id ASC`,
        [month]
      ),
      pool.query(
        `SELECT id, category, item_name, quantity, amount, payment_method, note, sale_date, created_at
         FROM beverage_sales
         WHERE TO_CHAR(sale_date, 'YYYY-MM') = $1
         ORDER BY sale_date ASC, id ASC`,
        [month]
      ),
      pool.query(
        `SELECT id, staff_name, phone, amount, payment_date, created_at
         FROM staff_payments
         WHERE TO_CHAR(payment_date, 'YYYY-MM') = $1
         ORDER BY payment_date ASC, id ASC`,
        [month]
      ),
      pool.query(
        `SELECT id, description, amount, expense_date, created_at
         FROM expenses
         WHERE TO_CHAR(expense_date, 'YYYY-MM') = $1
         ORDER BY expense_date ASC, id ASC`,
        [month]
      ),
      pool.query(
        `SELECT id, member_id, pending_amount, note, payment_method, created_at
         FROM pending_payments
         ORDER BY id ASC`
      ),
      pool.query(
        `SELECT id, item_name, category, unit_price, current_stock, month_start_stock, month_key, is_custom
         FROM stock_items
         ORDER BY id ASC`
      ),
      pool.query(
        `SELECT id, member_id, date, month_key, member_month_key, status, note, marked_by
         FROM attendance
         WHERE month_key = $1
         ORDER BY date ASC`,
        [month]
      ),
    ]);

    res.json({
      month,
      exportedAt: new Date().toISOString(),
      Members: membersRes.rows,
      MemberPayments: mpRes.rows,
      WalkIns: wiRes.rows,
      WalkInPromotions: promoRes.rows,
      BeverageSales: bevRes.rows,
      StaffPayments: spRes.rows,
      Expenses: expRes.rows,
      PendingPayments: pendRes.rows,
      StockItems: stockRes.rows,
      Attendance: attRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Month-wise Backup Restore (Import from exported Excel sheets)
app.post('/api/backup/import', async (req, res) => {
  const {
    Members = [],
    MemberPayments = [],
    WalkIns = [],
    WalkInPromotions = [],
    BeverageSales = [],
    StaffPayments = [],
    Expenses = [],
    PendingPayments = [],
    StockItems = [],
    Attendance = [],
  } = req.body || {};

  const client = await pool.connect();
  const counts: Record<string, number> = {};
  try {
    await client.query('BEGIN');

    counts.Members = 0;
    for (const r of Members) {
      if (!r?.member_id) continue;
      await client.query(
        `INSERT INTO members (
          member_id, full_name, phone, address, monthly_fee, registration_fee, discount_percent,
          note, language, door_access, start_date, renewal_date, status, has_id_card
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        ON CONFLICT (member_id) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          phone = EXCLUDED.phone,
          address = EXCLUDED.address,
          monthly_fee = EXCLUDED.monthly_fee,
          registration_fee = EXCLUDED.registration_fee,
          discount_percent = EXCLUDED.discount_percent,
          note = EXCLUDED.note,
          language = EXCLUDED.language,
          door_access = EXCLUDED.door_access,
          start_date = EXCLUDED.start_date,
          renewal_date = EXCLUDED.renewal_date,
          status = EXCLUDED.status,
          updated_at = NOW()`,
        [
          String(r.member_id),
          String(r.full_name || ''),
          String(r.phone || ''),
          String(r.address || ''),
          Number(r.monthly_fee || 0),
          Number(r.registration_fee || 0),
          Number(r.discount_percent || 0),
          String(r.note || ''),
          String(r.language || 'English'),
          String(r.door_access || 'Face ID'),
          String(r.start_date).slice(0, 10),
          String(r.renewal_date).slice(0, 10),
          ['Active', 'Inactive', 'Expired'].includes(r.status) ? r.status : 'Active',
          Boolean(r.has_id_card),
        ]
      );
      counts.Members++;
    }

    counts.StockItems = 0;
    for (const r of StockItems) {
      if (!r?.item_name) continue;
      await client.query(
        `INSERT INTO stock_items (item_name, category, unit_price, current_stock, month_start_stock, month_key, is_custom)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (item_name) DO UPDATE SET
           category = EXCLUDED.category,
           unit_price = EXCLUDED.unit_price,
           current_stock = EXCLUDED.current_stock,
           month_start_stock = EXCLUDED.month_start_stock,
           month_key = EXCLUDED.month_key`,
        [
          String(r.item_name),
          String(r.category || 'Other'),
          Number(r.unit_price || 0),
          Number(r.current_stock || 0),
          Number(r.month_start_stock || 0),
          String(r.month_key || ''),
          Boolean(r.is_custom),
        ]
      );
      counts.StockItems++;
    }

    counts.MemberPayments = 0;
    for (const r of MemberPayments) {
      if (!r?.member_id || !r?.payment_date) continue;
      await client.query(
        `INSERT INTO member_payments (member_id, amount, payment_method, payment_date, note)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          String(r.member_id),
          Number(r.amount || 0),
          r.payment_method === 'Scan' ? 'Scan' : 'Cash',
          String(r.payment_date).slice(0, 10),
          String(r.note || ''),
        ]
      );
      counts.MemberPayments++;
    }

    counts.WalkIns = 0;
    for (const r of WalkIns) {
      if (!r?.customer_name || !r?.visit_date) continue;
      await client.query(
        `INSERT INTO walk_in_customers (customer_name, phone, payment_method, amount, visit_date)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          String(r.customer_name),
          String(r.phone || ''),
          r.payment_method === 'Scan' ? 'Scan' : 'Cash',
          Number(r.amount || 7),
          String(r.visit_date).slice(0, 10),
        ]
      );
      counts.WalkIns++;
    }

    counts.WalkInPromotions = 0;
    for (const r of WalkInPromotions) {
      if (!r?.customer_name || !r?.visit_date) continue;
      await client.query(
        `INSERT INTO walk_in_promotions (customer_name, phone, promotion_type, visit_date)
         VALUES ($1,$2,$3,$4)`,
        [
          String(r.customer_name),
          String(r.phone || ''),
          ['Review', 'TikTok', 'Instagram', 'Free'].includes(r.promotion_type) ? r.promotion_type : 'Review',
          String(r.visit_date).slice(0, 10),
        ]
      );
      counts.WalkInPromotions++;
    }

    counts.BeverageSales = 0;
    for (const r of BeverageSales) {
      if (!r?.item_name || !r?.sale_date) continue;
      await client.query(
        `INSERT INTO beverage_sales (category, item_name, quantity, amount, payment_method, note, sale_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          String(r.category || 'Water'),
          String(r.item_name),
          Number(r.quantity || 1),
          Number(r.amount || 0),
          r.payment_method === 'Scan' ? 'Scan' : 'Cash',
          String(r.note || ''),
          String(r.sale_date).slice(0, 10),
        ]
      );
      counts.BeverageSales++;
    }

    counts.StaffPayments = 0;
    for (const r of StaffPayments) {
      if (!r?.staff_name || !r?.payment_date) continue;
      await client.query(
        `INSERT INTO staff_payments (staff_name, phone, amount, payment_date)
         VALUES ($1,$2,$3,$4)`,
        [
          String(r.staff_name),
          String(r.phone || ''),
          Number(r.amount || 0),
          String(r.payment_date).slice(0, 10),
        ]
      );
      counts.StaffPayments++;
    }

    counts.Expenses = 0;
    for (const r of Expenses) {
      if (!r?.description || !r?.expense_date) continue;
      await client.query(
        `INSERT INTO expenses (description, amount, expense_date)
         VALUES ($1,$2,$3)`,
        [
          String(r.description),
          Number(r.amount || 0),
          String(r.expense_date).slice(0, 10),
        ]
      );
      counts.Expenses++;
    }

    counts.PendingPayments = 0;
    for (const r of PendingPayments) {
      if (!r?.member_id) continue;
      await client.query(
        `INSERT INTO pending_payments (member_id, pending_amount, note, payment_method)
         VALUES ($1,$2,$3,$4)`,
        [
          String(r.member_id),
          Number(r.pending_amount || 0),
          String(r.note || ''),
          r.payment_method === 'Scan' ? 'Scan' : 'Cash',
        ]
      );
      counts.PendingPayments++;
    }

    counts.Attendance = 0;
    for (const r of Attendance) {
      if (!r?.id || !r?.member_id || !r?.date) continue;
      await client.query(
        `INSERT INTO attendance (id, member_id, date, month_key, member_month_key, status, note, marked_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (member_id, date) DO UPDATE SET
           status = EXCLUDED.status,
           note = EXCLUDED.note,
           updated_at = NOW()`,
        [
          String(r.id),
          String(r.member_id),
          String(r.date).slice(0, 10),
          String(r.month_key || String(r.date).slice(0, 7)),
          String(r.member_month_key || `${r.member_id}__${String(r.date).slice(0, 7)}`),
          r.status === 'Absent' ? 'Absent' : 'Present',
          String(r.note || ''),
          String(r.marked_by || 'admin'),
        ]
      );
      counts.Attendance++;
    }

    await client.query('COMMIT');
    res.json({ ok: true, restored: counts });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

const STAFF_DAILY_EDIT_LIMIT = 5;

async function logAudit(params: {
  actorRole: 'staff' | 'sharwan';
  action: 'create' | 'update' | 'delete';
  entityType: string;
  entityId?: string | number;
  summary: string;
  previousData?: unknown;
  newData?: unknown;
}) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_role, action, entity_type, entity_id, summary, previous_data, new_data, log_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE)`,
      [
        params.actorRole,
        params.action,
        params.entityType,
        String(params.entityId ?? ''),
        params.summary.slice(0, 300),
        params.previousData ? JSON.stringify(params.previousData) : null,
        params.newData ? JSON.stringify(params.newData) : null,
      ]
    );
  } catch {
    // non-fatal audit logging
  }
}

async function expireOverdueCashRequests(todayStr: string) {
  // Any pending request from a previous day automatically expires at midnight
  // and its amount is added into that day's Amount with Staff.
  const expiredRes = await pool.query(
    `UPDATE cash_handover_requests
     SET status = 'expired', resolved_at = NOW()
     WHERE status = 'pending' AND request_date < $1
     RETURNING id, request_date, amount`,
    [todayStr]
  );
  for (const r of expiredRes.rows) {
    const rDate = r.request_date instanceof Date ? r.request_date.toISOString().slice(0, 10) : String(r.request_date).slice(0, 10);
    const amt = Number(r.amount || 0);
    await pool.query(
      `INSERT INTO sharwan_records (record_date, amount_with_staff, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (record_date) DO UPDATE SET
         amount_with_staff = sharwan_records.amount_with_staff + EXCLUDED.amount_with_staff,
         updated_at = NOW()`,
      [rDate, amt]
    );
  }
}

// Staff daily edit limit status
app.get('/api/staff/edit-limit', async (_req, res) => {
  try {
    const r = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM audit_logs
       WHERE actor_role = 'staff' AND log_date = CURRENT_DATE AND undone = FALSE`
    );
    const count = Number(r.rows[0]?.cnt ?? 0);
    res.json({
      count,
      limit: STAFF_DAILY_EDIT_LIMIT,
      remaining: Math.max(0, STAFF_DAILY_EDIT_LIMIT - count),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Audit logs for Admin ("Changes Made Today")
app.get('/api/audit-logs', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  const actor = String(req.query.actor || '');
  try {
    const result = actor === 'staff' || actor === 'sharwan'
      ? await pool.query(
          `SELECT * FROM audit_logs WHERE log_date = $1 AND actor_role = $2 ORDER BY created_at DESC`,
          [dateStr, actor]
        )
      : await pool.query(
          `SELECT * FROM audit_logs WHERE log_date = $1 ORDER BY created_at DESC`,
          [dateStr]
        );
    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        actorRole: r.actor_role as 'staff' | 'sharwan',
        action: r.action as 'create' | 'update' | 'delete',
        entityType: r.entity_type as string,
        entityId: (r.entity_id as string) || '',
        summary: r.summary as string,
        previousData: r.previous_data,
        newData: r.new_data,
        logDate: r.log_date instanceof Date ? r.log_date.toISOString().slice(0, 10) : String(r.log_date).slice(0, 10),
        undone: Boolean(r.undone),
        createdAt: new Date(r.created_at as string).toISOString(),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Admin Undo for any logged change by Staff or Sharwan
app.post('/api/audit-logs/:id/undo', async (req, res) => {
  const id = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const logRes = await client.query('SELECT * FROM audit_logs WHERE id = $1', [id]);
    if (!logRes.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Audit log not found.' });
      return;
    }
    const log = logRes.rows[0];
    if (log.undone) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'This change has already been undone.' });
      return;
    }

    const entity = String(log.entity_type || '');
    const prev = log.previous_data as Record<string, unknown> | null;
    const entityId = String(log.entity_id || '');

    if (entity === 'sharwan_record' && prev && entityId) {
      await client.query(
        `INSERT INTO sharwan_records (
          record_date, yesterday_amount, today_amount, amount_with_staff,
          sharwan_expense, expense_note, grand_total,
          received_today, received_yesterday, yesterday_amount_with_staff, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
        ON CONFLICT (record_date) DO UPDATE SET
          yesterday_amount = EXCLUDED.yesterday_amount,
          today_amount = EXCLUDED.today_amount,
          amount_with_staff = EXCLUDED.amount_with_staff,
          sharwan_expense = EXCLUDED.sharwan_expense,
          expense_note = EXCLUDED.expense_note,
          grand_total = EXCLUDED.grand_total,
          received_today = EXCLUDED.received_today,
          received_yesterday = EXCLUDED.received_yesterday,
          yesterday_amount_with_staff = EXCLUDED.yesterday_amount_with_staff,
          updated_at = NOW()`,
        [
          entityId,
          Number(prev.yesterday_amount || 0),
          Number(prev.today_amount || 0),
          Number(prev.amount_with_staff || 0),
          Number(prev.sharwan_expense || 0),
          String(prev.expense_note || ''),
          Number(prev.grand_total || 0),
          Number(prev.received_today || 0),
          Number(prev.received_yesterday || 0),
          Number(prev.yesterday_amount_with_staff || 0),
        ]
      );
    } else if (entity === 'cash_handover_request' && entityId) {
      await client.query(
        `UPDATE cash_handover_requests SET status = 'pending', resolved_at = NULL WHERE id = $1`,
        [Number(entityId)]
      );
      if (prev && prev.record_date) {
        await client.query(
          `UPDATE sharwan_records SET received_today = $2, updated_at = NOW() WHERE record_date = $1`,
          [String(prev.record_date), Number(prev.received_today || 0)]
        );
      }
    } else if (log.action === 'create' && entityId) {
      if (entity === 'member') await client.query('DELETE FROM members WHERE member_id = $1', [entityId]);
      else if (entity === 'expense') await client.query('DELETE FROM expenses WHERE id = $1', [Number(entityId)]);
      else if (entity === 'walk_in') await client.query('DELETE FROM walk_in_customers WHERE id = $1', [Number(entityId)]);
      else if (entity === 'beverage_sale') await client.query('DELETE FROM beverage_sales WHERE id = $1', [Number(entityId)]);
      else if (entity === 'member_payment') await client.query('DELETE FROM member_payments WHERE id = $1', [Number(entityId)]);
    } else if (log.action === 'update' && prev && entityId) {
      if (entity === 'expense') {
        await client.query(
          'UPDATE expenses SET description = $2, amount = $3 WHERE id = $1',
          [Number(entityId), String(prev.description || ''), Number(prev.amount || 0)]
        );
      } else if (entity === 'walk_in') {
        await client.query(
          'UPDATE walk_in_customers SET customer_name = $2, phone = $3, amount = $4 WHERE id = $1',
          [Number(entityId), String(prev.customer_name || ''), String(prev.phone || ''), Number(prev.amount || 0)]
        );
      }
    }

    await client.query('UPDATE audit_logs SET undone = TRUE WHERE id = $1', [id]);
    await client.query('COMMIT');
    res.json({ ok: true, undone: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

// Sharwan Portal endpoints
app.get('/api/sharwan', async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  const [y, m, d] = dateStr.split('-').map(Number);
  const prevDt = new Date(y, (m || 1) - 1, (d || 1) - 1);
  const yesterdayStr = `${prevDt.getFullYear()}-${String(prevDt.getMonth() + 1).padStart(2, '0')}-${String(prevDt.getDate()).padStart(2, '0')}`;

  try {
    await expireOverdueCashRequests(new Date().toISOString().slice(0, 10));

    const [curRes, prevRes, bevRes, reqRes, mpCashRes, wiCashRes, staffCashRes] = await Promise.all([
      pool.query('SELECT * FROM sharwan_records WHERE record_date = $1', [dateStr]),
      pool.query('SELECT * FROM sharwan_records WHERE record_date = $1', [yesterdayStr]),
      pool.query(
        `SELECT payment_method, COALESCE(SUM(amount), 0)::numeric AS total
         FROM beverage_sales
         WHERE sale_date = $1 AND category IN ('Water', 'Drinks')
         GROUP BY payment_method`,
        [dateStr]
      ),
      pool.query('SELECT * FROM cash_handover_requests WHERE request_date = $1', [dateStr]),
      pool.query(
        `SELECT COALESCE(SUM(amount), 0)::numeric AS total FROM member_payments WHERE payment_date = $1 AND payment_method = 'Cash'`,
        [dateStr]
      ),
      pool.query(
        `SELECT COALESCE(SUM(amount), 0)::numeric AS total FROM walk_in_customers WHERE visit_date = $1 AND payment_method = 'Cash'`,
        [dateStr]
      ),
      pool.query(
        `SELECT COALESCE(SUM(amount), 0)::numeric AS total FROM beverage_sales WHERE sale_date = $1 AND payment_method = 'Cash'`,
        [dateStr]
      ),
    ]);

    let drinksWaterCash = 0;
    let drinksWaterScan = 0;
    bevRes.rows.forEach((r) => {
      if (r.payment_method === 'Scan') drinksWaterScan = Number(r.total || 0);
      else drinksWaterCash = Number(r.total || 0);
    });

    const cashGrandTotal =
      Math.round(
        (Number(mpCashRes.rows[0]?.total || 0) +
          Number(wiCashRes.rows[0]?.total || 0) +
          Number(staffCashRes.rows[0]?.total || 0)) *
          100
      ) / 100;

    const prevRow = prevRes.rows[0];
    const autoYesterdayAmount = prevRow ? Number(prevRow.grand_total || 0) : 0;
    const autoYesterdayReceived = prevRow ? Number(prevRow.received_today || 0) : 0;
    const autoYesterdayStaff = prevRow ? Number(prevRow.amount_with_staff || 0) : 0;

    const row = curRes.rows[0];
    const yesterdayAmount = row ? Number(row.yesterday_amount ?? autoYesterdayAmount) : autoYesterdayAmount;
    const receivedYesterday = row ? Number(row.received_yesterday ?? autoYesterdayReceived) : autoYesterdayReceived;
    const receivedToday = row ? Number(row.received_today ?? 0) : 0;
    const yesterdayAmountWithStaff = row ? Number(row.yesterday_amount_with_staff ?? autoYesterdayStaff) : autoYesterdayStaff;
    const amountWithStaff = row ? Number(row.amount_with_staff ?? 0) : 0;
    const sharwanExpense = row ? Number(row.sharwan_expense ?? 0) : 0;
    const expenseNote = row ? String(row.expense_note || '') : '';

    // Calculations Formula (Important Note — no double counting):
    // Grand Total = Received by Sharwan Today + Yesterday Amount with Sharwan - Amount with Staff - Drinks & Water Sold Today by Cash - Sharwan Expense
    const grandTotal =
      Math.round(
        (receivedToday + yesterdayAmount - amountWithStaff - drinksWaterCash - sharwanExpense) * 100
      ) / 100;

    const reqRow = reqRes.rows[0] || null;
    const handoverRequest = reqRow
      ? {
          id: Number(reqRow.id),
          requestDate: reqRow.request_date instanceof Date ? reqRow.request_date.toISOString().slice(0, 10) : String(reqRow.request_date).slice(0, 10),
          amount: Number(reqRow.amount || 0),
          status: reqRow.status as 'pending' | 'approved' | 'expired',
          requestedBy: String(reqRow.requested_by || 'staff'),
          createdAt: new Date(reqRow.created_at as string).toISOString(),
        }
      : null;

    res.json({
      date: dateStr,
      yesterdayDate: yesterdayStr,
      autoYesterdayAmount,
      yesterdayAmount,
      receivedBySharwanYesterday: receivedYesterday,
      receivedBySharwanToday: receivedToday,
      yesterdayAmountWithStaff,
      amountWithStaff,
      todayAmount: receivedToday,
      drinksWaterCash,
      drinksWaterScan,
      sharwanExpense,
      expenseNote,
      grandTotal,
      amountWithSharwan: grandTotal,
      cashGrandTotal,
      handoverRequest,
      saved: Boolean(row),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Staff sends Cash Grand Total handover request to Sharwan
app.post('/api/sharwan/request', async (req, res) => {
  const { date, amount, requestedBy = 'staff' } = req.body || {};
  const dateStr = String(date || new Date().toISOString().slice(0, 10));
  const amt = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);

  try {
    const existing = await pool.query(
      'SELECT * FROM cash_handover_requests WHERE request_date = $1',
      [dateStr]
    );
    if (existing.rowCount && existing.rows[0].status === 'approved') {
      res.status(400).json({ error: 'Today’s request has already been approved by Sharwan.' });
      return;
    }

    const result = await pool.query(
      `INSERT INTO cash_handover_requests (request_date, amount, status, requested_by, created_at)
       VALUES ($1, $2, 'pending', $3, NOW())
       ON CONFLICT (request_date) DO UPDATE SET
         amount = EXCLUDED.amount,
         status = 'pending',
         requested_by = EXCLUDED.requested_by,
         created_at = NOW(),
         resolved_at = NULL
       RETURNING *`,
      [dateStr, amt, String(requestedBy)]
    );

    await logAudit({
      actorRole: 'staff',
      action: 'create',
      entityType: 'cash_handover_request',
      entityId: result.rows[0].id,
      summary: `Sent Cash Grand Total handover request (${amt.toFixed(2)} RM) to Sharwan for ${dateStr}`,
      newData: { amount: amt, requestDate: dateStr },
    });

    const r = result.rows[0];
    res.status(201).json({
      id: Number(r.id),
      requestDate: dateStr,
      amount: Number(r.amount),
      status: r.status,
      requestedBy: r.requested_by,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Sharwan approves Cash Grand Total request before midnight
app.post('/api/sharwan/request/:id/approve', async (req, res) => {
  const id = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reqRes = await client.query('SELECT * FROM cash_handover_requests WHERE id = $1', [id]);
    if (!reqRes.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const r = reqRes.rows[0];
    if (r.status !== 'pending') {
      await client.query('ROLLBACK');
      res.status(400).json({ error: `Request is already ${r.status}.` });
      return;
    }

    const rDate = r.request_date instanceof Date ? r.request_date.toISOString().slice(0, 10) : String(r.request_date).slice(0, 10);
    const amt = Number(r.amount || 0);

    const prevSharwan = await client.query('SELECT * FROM sharwan_records WHERE record_date = $1', [rDate]);
    const prevReceived = prevSharwan.rowCount ? Number(prevSharwan.rows[0].received_today || 0) : 0;

    await client.query(
      `UPDATE cash_handover_requests SET status = 'approved', resolved_at = NOW() WHERE id = $1`,
      [id]
    );

    const nextReceived = Math.round((prevReceived + amt) * 100) / 100;
    const prevYestAmt = prevSharwan.rowCount ? Number(prevSharwan.rows[0].yesterday_amount || 0) : 0;
    const prevStaffAmt = prevSharwan.rowCount ? Number(prevSharwan.rows[0].amount_with_staff || 0) : 0;
    const prevExpAmt = prevSharwan.rowCount ? Number(prevSharwan.rows[0].sharwan_expense || 0) : 0;
    const bevYestRes = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::numeric AS total FROM beverage_sales WHERE sale_date = $1 AND category IN ('Water', 'Drinks') AND payment_method = 'Cash'`,
      [rDate]
    );
    const drinksCash = Number(bevYestRes.rows[0]?.total || 0);
    const nextGrandTotal = Math.round((nextReceived + prevYestAmt - prevStaffAmt - drinksCash - prevExpAmt) * 100) / 100;

    await client.query(
      `INSERT INTO sharwan_records (record_date, received_today, grand_total, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (record_date) DO UPDATE SET
         received_today = $2,
         grand_total = $3,
         updated_at = NOW()`,
      [rDate, nextReceived, nextGrandTotal]
    );

    await logAudit({
      actorRole: 'sharwan',
      action: 'update',
      entityType: 'cash_handover_request',
      entityId: id,
      summary: `Approved Cash handover request (${amt.toFixed(2)} RM) for ${rDate}`,
      previousData: { record_date: rDate, received_today: prevReceived },
      newData: { received_today: nextReceived, approvedAmount: amt },
    });

    await client.query('COMMIT');
    res.json({ ok: true, approvedAmount: amt, receivedToday: nextReceived });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

app.put('/api/sharwan', async (req, res) => {
  const {
    date,
    yesterdayAmount,
    receivedBySharwanYesterday,
    receivedBySharwanToday,
    yesterdayAmountWithStaff,
    amountWithStaff = 0,
    sharwanExpense = 0,
    expenseNote = '',
    actorRole = 'sharwan',
  } = req.body || {};
  const dateStr = String(date || new Date().toISOString().slice(0, 10));

  try {
    const [prevRes, bevRes] = await Promise.all([
      pool.query('SELECT * FROM sharwan_records WHERE record_date = $1', [dateStr]),
      pool.query(
        `SELECT payment_method, COALESCE(SUM(amount), 0)::numeric AS total
         FROM beverage_sales
         WHERE sale_date = $1 AND category IN ('Water', 'Drinks')
         GROUP BY payment_method`,
        [dateStr]
      ),
    ]);
    const prevRow = prevRes.rows[0] || null;
    let drinksWaterCash = 0;
    let drinksWaterScan = 0;
    bevRes.rows.forEach((r) => {
      if (r.payment_method === 'Scan') drinksWaterScan = Number(r.total || 0);
      else drinksWaterCash = Number(r.total || 0);
    });

    const round2 = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;
    const yAmt = yesterdayAmount !== undefined ? round2(yesterdayAmount) : Number(prevRow?.yesterday_amount || 0);
    const recYest = receivedBySharwanYesterday !== undefined ? round2(receivedBySharwanYesterday) : Number(prevRow?.received_yesterday || 0);
    const recToday = receivedBySharwanToday !== undefined ? round2(receivedBySharwanToday) : Number(prevRow?.received_today || 0);
    const yStaff = yesterdayAmountWithStaff !== undefined ? round2(yesterdayAmountWithStaff) : Number(prevRow?.yesterday_amount_with_staff || 0);
    const sAmt = round2(amountWithStaff);
    const eAmt = Math.max(0, round2(sharwanExpense));
    const note = String(expenseNote || '').trim().slice(0, 200);

    const grandTotal = round2(recToday + yAmt - sAmt - drinksWaterCash - eAmt);

    await pool.query(
      `INSERT INTO sharwan_records (
        record_date, yesterday_amount, today_amount, amount_with_staff,
        sharwan_expense, expense_note, grand_total,
        received_today, received_yesterday, yesterday_amount_with_staff, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
      ON CONFLICT (record_date) DO UPDATE SET
        yesterday_amount = EXCLUDED.yesterday_amount,
        today_amount = EXCLUDED.today_amount,
        amount_with_staff = EXCLUDED.amount_with_staff,
        sharwan_expense = EXCLUDED.sharwan_expense,
        expense_note = EXCLUDED.expense_note,
        grand_total = EXCLUDED.grand_total,
        received_today = EXCLUDED.received_today,
        received_yesterday = EXCLUDED.received_yesterday,
        yesterday_amount_with_staff = EXCLUDED.yesterday_amount_with_staff,
        updated_at = NOW()`,
      [dateStr, yAmt, recToday, sAmt, eAmt, note, grandTotal, recToday, recYest, yStaff]
    );

    if (actorRole === 'sharwan') {
      await logAudit({
        actorRole: 'sharwan',
        action: prevRow ? 'update' : 'create',
        entityType: 'sharwan_record',
        entityId: dateStr,
        summary: `Updated Sharwan calculations for ${dateStr}: Staff=${sAmt.toFixed(2)} RM, Expense=${eAmt.toFixed(2)} RM, Grand Total=${grandTotal.toFixed(2)} RM`,
        previousData: prevRow,
        newData: {
          yesterday_amount: yAmt,
          amount_with_staff: sAmt,
          sharwan_expense: eAmt,
          grand_total: grandTotal,
        },
      });
    }

    res.json({
      date: dateStr,
      yesterdayAmount: yAmt,
      receivedBySharwanYesterday: recYest,
      receivedBySharwanToday: recToday,
      yesterdayAmountWithStaff: yStaff,
      amountWithStaff: sAmt,
      todayAmount: recToday,
      drinksWaterCash,
      drinksWaterScan,
      sharwanExpense: eAmt,
      expenseNote: note,
      grandTotal,
      amountWithSharwan: grandTotal,
      saved: true,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

ensureSchema()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Gym PostgreSQL API server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize PostgreSQL schema:', err);
    process.exit(1);
  });
