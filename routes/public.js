const router = require('express').Router();
const { authRequired, asyncHandler } = require('../middleware/auth');

// ---------- Public catalog ----------
router.get('/categories', asyncHandler(async (req, res) => {
  const [rows] = await req.app.locals.db.query('SELECT id, name, slug, description FROM categories ORDER BY id');
  res.json(rows);
}));

router.get('/products', asyncHandler(async (req, res) => {
  const { category, q } = req.query;
  let sql = `SELECT p.id, p.name, p.description, p.price, p.image, p.stock, p.category_id, c.name AS category_name, c.slug AS category_slug
             FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_active = 1`;
  const params = [];
  if (category) { sql += ' AND c.slug = ?'; params.push(category); }
  if (q) { sql += ' AND (p.name LIKE ? OR p.description LIKE ?)'; params.push('%' + q + '%', '%' + q + '%'); }
  sql += ' ORDER BY p.id DESC';
  const [rows] = await req.app.locals.db.query(sql, params);
  res.json(rows);
}));

router.get('/products/:id', asyncHandler(async (req, res) => {
  const [rows] = await req.app.locals.db.query(
    `SELECT p.id, p.name, p.description, p.price, p.image, p.stock, p.category_id, c.name AS category_name, c.slug AS category_slug
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.id = ? AND p.is_active = 1 LIMIT 1`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Товар не найден' });
  res.json(rows[0]);
}));

// ---------- Orders (user) ----------
router.post('/orders', authRequired, asyncHandler(async (req, res) => {
  const db = req.app.locals.db;
  const { items, customer_name, customer_phone, customer_address, comment } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Корзина пуста' });
  // Одинаковые товары объединяем, чтобы суммарное количество проверялось против остатка.
  const wanted = new Map();
  for (const it of items) {
    const id = Number(it.product_id);
    if (!id) continue;
    const qty = Math.max(1, Number(it.quantity) || 1);
    wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  if (!wanted.size) return res.status(400).json({ error: 'Некорректные товары' });
  const ids = [...wanted.keys()];
  const placeholders = ids.map(() => '?').join(',');
  const [products] = await db.query(`SELECT id, price, name, stock FROM products WHERE id IN (${placeholders}) AND is_active = 1`, ids);
  const byId = new Map(products.map(p => [Number(p.id), p]));
  let total = 0;
  const norm = [];
  for (const [id, qty] of wanted) {
    const p = byId.get(id);
    if (!p) return res.status(400).json({ error: 'Товар не найден (id ' + id + ')' });
    if (qty > Number(p.stock)) {
      return res.status(400).json({ error: 'Недостаточно товара «' + p.name + '»: доступно ' + p.stock + ', запрошено ' + qty });
    }
    total += Number(p.price) * qty;
    norm.push({ product_id: id, quantity: qty, price: p.price });
  }
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query(
      `INSERT INTO orders (user_id, status, total, customer_name, customer_phone, customer_address, comment)
       VALUES (?, 'Новый', ?, ?, ?, ?, ?)`,
      [req.user.id, total.toFixed(2), (customer_name || req.user.name || '').trim(), (customer_phone || req.user.phone || '').trim(), (customer_address || '').trim(), (comment || '').trim()]
    );
    for (const it of norm) {
      // Условное обновление защищает от превышения остатка при параллельных заказах.
      const [upd] = await conn.query(
        'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
        [it.quantity, it.product_id, it.quantity]
      );
      if (!upd.affectedRows) throw new Error('Недостаточно товара (id ' + it.product_id + ')');
      await conn.query('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)', [r.insertId, it.product_id, it.quantity, it.price]);
    }
    await conn.commit();
    res.json({ ok: true, order_id: r.insertId, total: total.toFixed(2) });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}));

router.get('/orders/my', authRequired, asyncHandler(async (req, res) => {
  const db = req.app.locals.db;
  const [orders] = await db.query(
    `SELECT id, status, total, customer_name, customer_phone, customer_address, comment, created_at
     FROM orders WHERE user_id = ? ORDER BY id DESC`,
    [req.user.id]
  );
  if (!orders.length) return res.json([]);
  const ids = orders.map(o => o.id);
  const ph = ids.map(() => '?').join(',');
  const [items] = await db.query(
    `SELECT oi.order_id, oi.product_id, oi.quantity, oi.price, p.name, p.image
     FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id IN (${ph}) ORDER BY oi.id`,
    ids
  );
  const byOrder = new Map();
  for (const it of items) {
    if (!byOrder.has(it.order_id)) byOrder.set(it.order_id, []);
    byOrder.get(it.order_id).push(it);
  }
  res.json(orders.map(o => ({ ...o, items: byOrder.get(o.id) || [] })));
}));

module.exports = router;
