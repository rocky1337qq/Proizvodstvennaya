const router = require('express').Router();
const { adminRequired, asyncHandler } = require('../middleware/auth');

router.use(adminRequired);

// ---------- Admin: products CRUD ----------
router.get('/products', asyncHandler(async (req, res) => {
  const [rows] = await req.app.locals.db.query(
    `SELECT p.id, p.category_id, c.name AS category_name, p.name, p.description, p.price, p.image, p.stock, p.is_active, p.created_at
     FROM products p JOIN categories c ON c.id = p.category_id ORDER BY p.id DESC`
  );
  res.json(rows);
}));

router.post('/products', asyncHandler(async (req, res) => {
  const { category_id, name, description, price, image, stock, is_active } = req.body || {};
  if (!category_id || !name || price === undefined || !image) return res.status(400).json({ error: 'Заполните категорию, название, цену и изображение' });
  const [r] = await req.app.locals.db.query(
    `INSERT INTO products (category_id, name, description, price, image, stock, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [Number(category_id), String(name).trim(), (description || '').trim(), Math.max(0, Number(price) || 0), String(image).trim(), Math.max(0, Number(stock) || 0), is_active ? 1 : 0]
  );
  res.json({ ok: true, id: r.insertId });
}));

router.put('/products/:id', asyncHandler(async (req, res) => {
  const { category_id, name, description, price, image, stock, is_active } = req.body || {};
  const [r] = await req.app.locals.db.query(
    `UPDATE products SET category_id=?, name=?, description=?, price=?, image=?, stock=?, is_active=? WHERE id=?`,
    [Number(category_id), String(name).trim(), (description || '').trim(), Math.max(0, Number(price) || 0), String(image).trim(), Math.max(0, Number(stock) || 0), is_active ? 1 : 0, Number(req.params.id)]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'Товар не найден' });
  res.json({ ok: true });
}));

router.delete('/products/:id', asyncHandler(async (req, res) => {
  const db = req.app.locals.db;
  // hard delete is okay if no order_items; otherwise soft delete
  const [refs] = await db.query('SELECT COUNT(*) AS cnt FROM order_items WHERE product_id = ?', [req.params.id]);
  if (refs[0].cnt > 0) {
    await db.query('UPDATE products SET is_active = 0 WHERE id = ?', [req.params.id]);
    return res.json({ ok: true, soft: true });
  }
  const [r] = await db.query('DELETE FROM products WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Товар не найден' });
  res.json({ ok: true });
}));

// ---------- Admin: categories (for select) ----------
router.post('/categories', asyncHandler(async (req, res) => {
  const { name, slug, description } = req.body || {};
  if (!name || !slug) return res.status(400).json({ error: 'Название и slug обязательны' });
  const [r] = await req.app.locals.db.query('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)', [name.trim(), slug.trim(), (description || '').trim()]);
  res.json({ ok: true, id: r.insertId });
}));

// ---------- Admin: orders & users ----------
router.get('/orders', asyncHandler(async (req, res) => {
  const db = req.app.locals.db;
  const [orders] = await db.query(
    `SELECT o.id, o.user_id, u.name AS user_name, u.email AS user_email, o.status, o.total, o.customer_name, o.customer_phone, o.customer_address, o.comment, o.created_at
     FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC`
  );
  if (!orders.length) return res.json([]);
  const ids = orders.map(o => o.id);
  const ph = ids.map(() => '?').join(',');
  const [items] = await db.query(
    `SELECT oi.order_id, oi.product_id, oi.quantity, oi.price, p.name
     FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id IN (${ph}) ORDER BY oi.id`, ids
  );
  const byOrder = new Map();
  for (const it of items) {
    if (!byOrder.has(it.order_id)) byOrder.set(it.order_id, []);
    byOrder.get(it.order_id).push(it);
  }
  res.json(orders.map(o => ({ ...o, items: byOrder.get(o.id) || [] })));
}));

router.put('/orders/:id/status', asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  const allowed = ['Новый', 'В обработке', 'Отправлен', 'Выполнен', 'Отменён'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Некорректный статус' });
  const [r] = await req.app.locals.db.query('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Заказ не найден' });
  res.json({ ok: true });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const [rows] = await req.app.locals.db.query('SELECT id, name, email, phone, role, created_at FROM users ORDER BY id DESC');
  res.json(rows);
}));

router.put('/users/:id/role', asyncHandler(async (req, res) => {
  const { role } = req.body || {};
  if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Некорректная роль' });
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'Нельзя менять свою роль' });
  await req.app.locals.db.query('UPDATE users SET role = ? WHERE id = ?', [role, req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
