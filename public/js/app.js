(() => {
  const A = window.A = {};
  A.$ = (s, r = document) => r.querySelector(s);
  A.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  A.esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  A.money = (n) => Number(n).toLocaleString('ru-RU') + ' ₽';
  A.qs = (k) => new URLSearchParams(location.search).get(k);

  const API = {
    async request(url, options = {}) {
      const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        credentials: 'same-origin',
        ...options
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || 'Ошибка запроса');
        err.status = res.status;
        throw err;
      }
      return data;
    },
    get(url) { return this.request(url); },
    post(url, body) { return this.request(url, { method: 'POST', body: JSON.stringify(body || {}) }); },
    put(url, body) { return this.request(url, { method: 'PUT', body: JSON.stringify(body || {}) }); },
    del(url) { return this.request(url, { method: 'DELETE' }); }
  };
  A.API = API;

  // ---------- Product cache (for old inline addToCart handlers) ----------
  let productsCache = [];

  async function loadProducts() {
    try {
      productsCache = await API.get('/api/products');
    } catch {
      productsCache = [];
    }
    return productsCache;
  }

  function normName(s) {
    return String(s || '').toLowerCase()
      .replace(/pro\s*max/gi, 'promax')
      .replace(/2tb/g, '2gb')
      .replace(/[^\wа-яё]/gi, '');
  }

  // Генератор карточки айфона "как в верстке": тот же HTML и тот же inline addToCart({...}).
  // Можно вызывать напрямую: window.iphoneCard(product) или window.generateIphoneCards('#grid', products).
  function iphoneCard(p) {
    const slug = encodeURIComponent(p.category_slug || 'iphone-17');
    const url = '/product.html?id=' + Number(p.id);
    const name = String(p.name || '');
    const image = String(p.image || p.img || '');
    const price = Number(p.price || 0);
    return `
      <a href="${url}" class="cart">
        <div class="iphone-cont1">
          <img src="${A.esc(image)}" alt="${A.esc(name)}">
          <h1>${A.esc(name)}</h1>
          <h2>${price.toLocaleString('ru-RU')} р.</h2>
          <div class="knopki">
            <div class="korz-btn">
              <button onclick="event.preventDefault(); addToCart({id: ${Number(p.id)}, name: &quot;${A.esc(name)}&quot;, price: ${price}, img: '${A.esc(image)}'})">В корзину</button>
            </div>
            <div class="check-btn">
              <button onclick="window.location.href='${url}'">
                <img src="/images/Search.svg" alt="Поиск">
              </button>
            </div>
          </div>
        </div>
      </a>`;
  }

  function generateIphoneCards(root, products) {
    const target = typeof root === 'string' ? A.$(root) : root;
    if (!target) return '';
    const html = (products || []).map(iphoneCard).join('');
    target.innerHTML = html;
    return html;
  }

  A.iphoneCard = iphoneCard;
  A.generateIphoneCards = generateIphoneCards;
  window.iphoneCard = iphoneCard;
  window.generateIphoneCards = generateIphoneCards;

  async function initProductGrids() {
    const grids = A.$$('.grid.iphone-grid').filter(g => g.id !== 'categoryProducts' && g.id !== 'similarProducts');
    if (!grids.length) return;
    if (!productsCache.length) await loadProducts();
    const all = productsCache;
    const iphone17 = all.filter(p => p.category_slug === 'iphone-17');
    const page = document.body.dataset.page;

    grids.forEach(grid => {
      let list = iphone17;
      if (page === 'product') list = iphone17.filter(p => Number(p.id) !== 2);
      if (!list.length) return;
      generateIphoneCards(grid, list);
    });
  }

  function resolveProduct(item) {
    if (!item) return null;
    if (item.img) {
      const byImg = productsCache.find(p => p.image === item.img);
      if (byImg) return byImg;
    }
    const n = normName(item.name);
    if (n) {
      const byName = productsCache.find(p => normName(p.name) === n);
      if (byName) return byName;
      const byPart = productsCache.find(p => n.includes(normName(p.name)) || normName(p.name).includes(n));
      if (byPart) return byPart;
    }
    if (item.id && /^\d+$/.test(String(item.id))) {
      return productsCache.find(p => Number(p.id) === Number(item.id)) || null;
    }
    return null;
  }

  // ---------- Category page ----------
  async function initCategory() {
    const box = A.$('#categoryProducts');
    if (!box) return;
    const slug = A.qs('slug') || '';
    box.innerHTML = '<p style="opacity:.7">Загрузка товаров...</p>';

    try {
      let categories = [];
      try { categories = await API.get('/api/categories'); } catch {}
      const category = categories.find(c => c.slug === slug);
      const title = category ? category.name : 'Каталог';
      const titleBox = A.$('#categoryTitle');
      if (titleBox) titleBox.textContent = title;
      document.title = title + ' — АйТочка';

      const url = '/api/products' + (slug ? ('?category=' + encodeURIComponent(slug)) : '');
      const products = await API.get(url);
      if (!products.length) {
        box.innerHTML = '<p style="opacity:.7">В этой категории товаров пока нет</p>';
        return;
      }

      generateIphoneCards(box, products);
    } catch (e) {
      box.innerHTML = '<p style="opacity:.7">Не удалось загрузить товары: ' + A.esc(e.message) + '</p>';
    }
  }

  // ---------- Product detail page (та же верстка, что была на black17promax.html) ----------
  function parseOptions(name) {
    const colorEn = name.match(/\d+\s*(?:GB|TB)\s+(.+?)\s*\(/i);
    const colorRu = name.match(/\(([^)]+)\)/);
    const storage = name.match(/\d+\s*(?:GB|TB)/i);
    return {
      color: colorEn ? colorEn[1].trim() : (colorRu ? colorRu[1].trim() : '—'),
      storage: storage ? storage[0].toUpperCase().replace(/\s+/g, ' ') : '—',
      sim: /SIM/i.test(name) ? 'Sim' : '—'
    };
  }

  async function initProduct() {
    const titleBox = A.$('#productTitle');
    if (!titleBox) return;

    const id = Number(A.qs('id'));
    if (!id) { window.location.href = '/catalog.html'; return; }

    try {
      const p = await API.get('/api/products/' + id);
      if (!productsCache.length) await loadProducts();

      document.title = p.name + ' — АйТочка';
      titleBox.textContent = p.name;

      const desc = A.$('#productDescription');
      if (desc) desc.textContent = p.description || '';
      const img = A.$('#mainImage');
      if (img) { img.src = p.image; img.alt = p.name; }
      const price = A.$('#productPrice');
      if (price) price.textContent = A.money(p.price);

      const opts = parseOptions(p.name);
      if (A.$('#optColor')) A.$('#optColor').textContent = opts.color;
      if (A.$('#optStorage')) A.$('#optStorage').textContent = opts.storage;
      if (A.$('#optSim')) A.$('#optSim').textContent = opts.sim;

      const crumb = A.$('#crumbCategory');
      if (crumb) {
        crumb.textContent = p.category_name || 'Каталог';
        crumb.href = '/category.html?slug=' + encodeURIComponent(p.category_slug || '');
      }

      const btn = A.$('#productAddBtn');
      if (btn) btn.setAttribute('onclick',
        'addToCart({id: ' + Number(p.id) + ', name: ' + JSON.stringify(p.name) +
        ', price: ' + Number(p.price) + ', img: ' + JSON.stringify(p.image) + '})');

      const related = productsCache.filter(x =>
        Number(x.id) !== Number(p.id) && x.category_id === p.category_id);
      const similar = A.$('#similarProducts');
      if (similar) {
        if (related.length) generateIphoneCards(similar, related);
        else similar.innerHTML = '<p style="opacity:.7">Похожих товаров пока нет</p>';
      }

      // Слайдер из slider.js использует этот список вместо захардкоженных картинок
      window.productImages = [p.image].concat(related.map(x => x.image))
        .filter((v, i, a) => a.indexOf(v) === i);
    } catch (e) {
      titleBox.textContent = 'Товар не найден';
      const similar = A.$('#similarProducts');
      if (similar) similar.innerHTML = '';
    }
  }

  // ---------- Auth ----------
  A.currentUser = null;

  async function refreshUser() {
    try {
      const data = await API.get('/api/auth/me');
      A.currentUser = data.user;
    } catch {
      A.currentUser = null;
    }
    migrateGuestCart();
    renderHeaderAuth();
    return A.currentUser;
  }

  async function requireAuth() {
    const user = await refreshUser();
    if (!user) {
      openModal();
      return null;
    }
    return user;
  }

  async function requireAdmin() {
    const user = await refreshUser();
    if (!user || user.role !== 'admin') {
      window.location.href = '/index.html';
      return null;
    }
    return user;
  }

  function applyUser(user) {
    A.currentUser = user;
    migrateGuestCart();
    renderHeaderAuth();
  }

  function migrateGuestCart() {
    if (!A.currentUser) return;
    const guestKey = 'aitochka_cart_guest';
    const userKey = cartKeyFor(A.currentUser.id);
    let guest;
    try { guest = JSON.parse(localStorage.getItem(guestKey)) || []; } catch { guest = []; }
    if (!guest.length) return;
    let userCart;
    try { userCart = JSON.parse(localStorage.getItem(userKey)) || []; } catch { userCart = []; }
    for (const g of guest) {
      const found = userCart.find(x => Number(x.product_id) === Number(g.product_id));
      if (found) found.qty += Number(g.qty || 1);
      else userCart.push(g);
    }
    localStorage.setItem(userKey, JSON.stringify(userCart));
    localStorage.removeItem(guestKey);
  }

  function showAuthMessage(text, ok) {
    const box = A.$('#authMsg');
    if (!box) { if (text) alert(text); return; }
    box.textContent = text;
    box.style.color = ok ? '#2e7d32' : '#c62828';
  }

  async function doLogin() {
    const email = (A.$('#loginInput')?.value || '').trim();
    const password = A.$('#passwordInput')?.value || '';
    if (!email || !password) { showAuthMessage('Введите email и пароль', false); return; }
    try {
      const data = await API.post('/api/auth/login', { email, password });
      applyUser(data.user);
      showAuthMessage('Вход выполнен', true);
      closeModal();
      if (document.body.dataset.page === 'cabinet') {
        renderCart();
        renderOrders();
      } else if (data.user.role === 'admin' && document.body.dataset.page === 'admin') {
        initAdmin();
      }
    } catch (e) {
      showAuthMessage(e.message, false);
    }
  }

  async function doRegister() {
    const email = (A.$('#loginInput')?.value || '').trim();
    const password = A.$('#passwordInput')?.value || '';
    if (!email || !password) { showAuthMessage('Введите email и пароль', false); return; }
    if (password.length < 6) { showAuthMessage('Пароль должен быть не короче 6 символов', false); return; }
    try {
      const name = email.split('@')[0];
      const data = await API.post('/api/auth/register', { name, email, password, phone: '' });
      applyUser(data.user);
      showAuthMessage('Регистрация выполнена', true);
      closeModal();
      window.location.href = '/cabinet.html';
    } catch (e) {
      showAuthMessage(e.message, false);
    }
  }

  window.login = doLogin;
  window.register = doRegister;

  function renderHeaderAuth() {
    const btn = A.$('#accountBtn') || A.$('.shapka_btn');
    const user = A.currentUser;
    const onCabinet = document.body.dataset.page === 'cabinet';

    if (btn) {
      if (user && onCabinet) {
        btn.textContent = 'Выйти';
        btn.onclick = async () => {
          try { await API.post('/api/auth/logout'); } catch {}
          A.currentUser = null;
          localStorage.removeItem('aitochka_cart_user_' + user.id);
          window.location.href = '/index.html';
        };
      } else if (user) {
        btn.textContent = user.name.split(' ')[0];
        btn.onclick = () => { window.location.href = '/cabinet.html'; };
      } else {
        btn.textContent = 'Войти в личный кабинет';
        btn.onclick = openModal;
      }
    }

    let adminLink = A.$('#adminNavLink');
    if (user && user.role === 'admin') {
      if (!adminLink && btn) {
        adminLink = document.createElement('a');
        adminLink.id = 'adminNavLink';
        adminLink.className = 'shapkalist';
        adminLink.href = '/admin.html';
        adminLink.textContent = 'Админка';
        btn.parentNode.insertBefore(adminLink, btn);
      }
      if (adminLink) adminLink.style.display = '';
    } else if (adminLink) {
      adminLink.style.display = 'none';
    }
  }

  // ---------- Modal ----------
  function openModal() {
    const m = A.$('#authModal');
    if (m) m.style.display = 'flex';
  }
  function closeModal() {
    const m = A.$('#authModal');
    if (m) m.style.display = 'none';
  }

  function enhanceModal() {
    const box = A.$('#authModal .modal-box');
    if (!box || A.$('#passwordInput')) return;
    const loginInput = A.$('#loginInput');
    if (loginInput) loginInput.placeholder = 'Email';

    const pwd = document.createElement('input');
    pwd.id = 'passwordInput';
    pwd.type = 'password';
    pwd.placeholder = 'Пароль';
    loginInput.parentNode.insertBefore(pwd, loginInput.nextSibling);

    const msg = document.createElement('div');
    msg.id = 'authMsg';
    msg.style.minHeight = '1em';
    msg.style.fontSize = '13px';
    box.appendChild(msg);

    const regBtn = document.createElement('button');
    regBtn.type = 'button';
    regBtn.textContent = 'Регистрация';
    regBtn.style.marginTop = '10px';
    regBtn.onclick = doRegister;
    box.appendChild(regBtn);
  }

  // ---------- Cart ----------
  function cartKeyFor(userId) {
    return userId ? 'aitochka_cart_user_' + userId : 'aitochka_cart_guest';
  }
  function cartKey() {
    return cartKeyFor(A.currentUser ? A.currentUser.id : null);
  }
  function getCart() {
    try { return JSON.parse(localStorage.getItem(cartKey())) || []; } catch { return []; }
  }
  function saveCart(cart) {
    localStorage.setItem(cartKey(), JSON.stringify(cart));
  }

  window.addToCart = async (item) => {
    if (!A.currentUser) { openModal(); return; }
    if (!productsCache.length) await loadProducts();
    const product = resolveProduct(item);
    if (!product) { alert('Товар не найден в базе данных'); return; }
    const cart = getCart();
    const found = cart.find(p => Number(p.product_id) === Number(product.id));
    if (found) found.qty += 1;
    else cart.push({ product_id: Number(product.id), name: product.name, price: Number(product.price), img: product.image, qty: 1 });
    saveCart(cart);
    renderCart();
    const btn = window.event && window.event.target && window.event.target.closest ? window.event.target.closest('button') : null;
    if (btn) {
      const old = btn.textContent;
      btn.textContent = 'Добавлено';
      setTimeout(() => { btn.textContent = old; }, 900);
    }
  };

  window.changeQty = (id, delta) => {
    let cart = getCart();
    const item = cart.find(p => Number(p.product_id) === Number(id));
    if (!item) return;
    item.qty = Number(item.qty || 1) + Number(delta);
    if (item.qty <= 0) cart = cart.filter(p => Number(p.product_id) !== Number(id));
    saveCart(cart);
    renderCart();
  };

  window.removeItem = (id) => {
    saveCart(getCart().filter(p => Number(p.product_id) !== Number(id)));
    renderCart();
  };

  function renderCart() {
    const box = A.$('#cartBox');
    const totalBox = A.$('#cartTotal');
    if (!box || !totalBox) return;
    const cart = getCart();
    let total = 0;
    box.innerHTML = '';
    if (!cart.length) {
      box.innerHTML = '<p style="opacity:.7">Корзина пуста</p>';
      totalBox.textContent = '0 ₽';
      return;
    }
    cart.forEach(item => {
      total += Number(item.price) * Number(item.qty);
      box.insertAdjacentHTML('beforeend', `
        <div class="cart-item">
          <img src="${A.esc(item.img)}" alt="${A.esc(item.name)}">
          <div class="cart-info">
            <p>${A.esc(item.name)}</p>
            <div class="cart-controls">
              <button type="button" onclick="changeQty('${item.product_id}', -1)">−</button>
              <span>${item.qty}</span>
              <button type="button" onclick="changeQty('${item.product_id}', 1)">+</button>
              <button type="button" class="remove" onclick="removeItem('${item.product_id}')">×</button>
            </div>
            <small>${A.money(item.price)} за шт.</small>
          </div>
        </div>`);
    });
    totalBox.textContent = A.money(total);
  }

  async function placeOrder() {
    const user = A.currentUser;
    if (!user) { openModal(); return; }
    const cart = getCart();
    if (!cart.length) { alert('Корзина пуста'); return; }
    const items = cart.map(i => ({ product_id: i.product_id, quantity: i.qty }));
    try {
      const data = await API.post('/api/orders', {
        items,
        customer_name: user.name,
        customer_phone: user.phone || '',
        customer_address: '',
        comment: ''
      });
      saveCart([]);
      renderCart();
      renderOrders();
      alert('Заказ №' + data.order_id + ' оформлен. Сумма: ' + A.money(data.total));
    } catch (e) {
      alert(e.message);
    }
  }

  async function renderOrders() {
    const box = A.$('#ordersBox');
    if (!box || !A.currentUser) return;
    try {
      const orders = await API.get('/api/orders/my');
      if (!orders.length) {
        box.innerHTML = '<p style="opacity:.7">У вас пока нет заказов</p>';
        return;
      }
      box.innerHTML = orders.map(o => {
        const date = new Date(o.created_at).toLocaleDateString('ru-RU');
        const items = (o.items || []).map(i => A.esc(i.name) + ' × ' + i.qty).join('<br>');
        return `<div class="cart-item" style="align-items:flex-start;">
          <div class="cart-info">
            <p><strong>Заказ №${o.id}</strong> от ${A.esc(date)}</p>
            <p style="font-size:14px;opacity:.85">${items}</p>
            <p style="margin-top:8px;"><span class="badge-status">${A.esc(o.status)}</span> &nbsp; <strong>${A.money(o.total)}</strong></p>
          </div>
        </div>`;
      }).join('');
    } catch (e) {
      box.innerHTML = '<p style="opacity:.7">Не удалось загрузить заказы: ' + A.esc(e.message) + '</p>';
    }
  }

  // ---------- Cabinet page ----------
  async function initCabinet() {
    const user = await requireAuth();
    if (!user) { window.location.href = '/index.html'; return; }
    const usernameBox = A.$('#username');
    if (usernameBox) usernameBox.textContent = user.name;
    const hello = A.$('#hello');
    if (hello) hello.textContent = 'Здравствуйте, ' + user.name;
    renderCart();
    renderOrders();
    const orderBtn = A.$('#placeOrderBtn');
    if (orderBtn) orderBtn.onclick = placeOrder;
  }

  // ---------- Admin page ----------
  let adminCategories = [];

  async function initAdmin() {
    const user = await requireAdmin();
    if (!user) return;
    const who = A.$('#adminWho');
    if (who) who.textContent = user.name + ' (' + user.email + ')';

    try { adminCategories = await API.get('/api/categories'); } catch { adminCategories = []; }
    const sel = A.$('#pCategory');
    if (sel) sel.innerHTML = adminCategories.map(c => `<option value="${c.id}">${A.esc(c.name)}</option>`).join('');

    await Promise.all([loadAdminProducts(), loadAdminOrders(), loadAdminUsers()]);

    const form = A.$('#productForm');
    if (form) form.addEventListener('submit', onAdminProductSubmit);
    const reset = A.$('#productFormReset');
    if (reset) reset.onclick = resetProductForm;
  }

  async function loadAdminProducts() {
    const box = A.$('#adminProductsBox');
    if (!box) return;
    box.innerHTML = '<p style="opacity:.7">Загрузка...</p>';
    try {
      const items = await API.get('/api/admin/products');
      if (!items.length) { box.innerHTML = '<p style="opacity:.7">Товаров нет</p>'; return; }
      box.innerHTML = items.map(p => `
        <div class="cart-item">
          <img src="${A.esc(p.image)}" alt="">
          <div class="cart-info" style="flex:1;">
            <p><strong>#${p.id} ${A.esc(p.name)}</strong></p>
            <small>${A.esc(p.category_name)} · ${A.money(p.price)} · остаток: ${p.stock} · ${p.is_active ? 'активен' : 'скрыт'}</small>
            <div class="cart-controls" style="margin-top:8px;">
              <button type="button" data-edit="${p.id}" style="width:auto;padding:6px 12px;font-size:13px;">Изменить</button>
              <button type="button" class="remove" data-del="${p.id}" style="width:auto;padding:6px 12px;font-size:13px;">Удалить</button>
            </div>
          </div>
        </div>`).join('');
      A.$$('[data-edit]', box).forEach(btn => btn.onclick = () => {
        const p = items.find(x => Number(x.id) === Number(btn.dataset.edit));
        if (!p) return;
        A.$('#pId').value = p.id;
        A.$('#pCategory').value = p.category_id;
        A.$('#pName').value = p.name;
        A.$('#pDesc').value = p.description || '';
        A.$('#pPrice').value = p.price;
        A.$('#pImage').value = p.image;
        A.$('#pStock').value = p.stock;
        A.$('#pActive').checked = !!p.is_active;
        A.$('#productFormSubmit').textContent = 'Сохранить';
        A.$('#productForm').scrollIntoView({ behavior: 'smooth' });
      });
      A.$$('[data-del]', box).forEach(btn => btn.onclick = async () => {
        if (!confirm('Удалить товар #' + btn.dataset.del + '?')) return;
        try {
          await API.del('/api/admin/products/' + btn.dataset.del);
          loadAdminProducts();
        } catch (e) { alert(e.message); }
      });
    } catch (e) {
      box.innerHTML = '<p style="opacity:.7">Ошибка: ' + A.esc(e.message) + '</p>';
    }
  }

  function resetProductForm() {
    A.$('#productForm').reset();
    A.$('#pId').value = '';
    A.$('#pActive').checked = true;
    A.$('#productFormSubmit').textContent = 'Добавить товар';
    const msg = A.$('#productFormMsg');
    if (msg) { msg.textContent = ''; msg.style.color = ''; }
  }

  async function onAdminProductSubmit(e) {
    e.preventDefault();
    const msg = A.$('#productFormMsg');
    const payload = {
      category_id: Number(A.$('#pCategory').value),
      name: A.$('#pName').value.trim(),
      description: A.$('#pDesc').value.trim(),
      price: Number(A.$('#pPrice').value),
      image: A.$('#pImage').value.trim(),
      stock: Number(A.$('#pStock').value || 0),
      is_active: A.$('#pActive').checked ? 1 : 0
    };
    const id = A.$('#pId').value;
    try {
      if (id) await API.put('/api/admin/products/' + id, payload);
      else await API.post('/api/admin/products', payload);
      msg.textContent = id ? 'Товар обновлён' : 'Товар добавлен';
      msg.style.color = '#2e7d32';
      resetProductForm();
      loadAdminProducts();
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = '#c62828';
    }
  }

  async function loadAdminOrders() {
    const box = A.$('#adminOrdersBox');
    if (!box) return;
    box.innerHTML = '<p style="opacity:.7">Загрузка...</p>';
    try {
      const orders = await API.get('/api/admin/orders');
      if (!orders.length) { box.innerHTML = '<p style="opacity:.7">Заказов нет</p>'; return; }
      const statuses = ['Новый', 'В обработке', 'Отправлен', 'Выполнен', 'Отменён'];
      box.innerHTML = orders.map(o => `
        <div class="user-info" style="margin-bottom:15px;">
          <p><strong>Заказ #${o.id}</strong> · ${A.esc(o.customer_name)} · ${A.money(o.total)} · ${new Date(o.created_at).toLocaleString('ru-RU')}</p>
          <p style="font-size:14px;opacity:.85;">${(o.items || []).map(i => A.esc(i.name) + ' × ' + i.quantity).join('<br>') || '—'}</p>
          <p>
            <select data-order-status="${o.id}" style="padding:6px;">
              ${statuses.map(s => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </p>
        </div>`).join('');
      A.$$('[data-order-status]', box).forEach(sel => sel.onchange = async () => {
        try {
          await API.put('/api/admin/orders/' + sel.dataset.orderStatus + '/status', { status: sel.value });
        } catch (e) { alert(e.message); }
      });
    } catch (e) {
      box.innerHTML = '<p style="opacity:.7">Ошибка: ' + A.esc(e.message) + '</p>';
    }
  }

  async function loadAdminUsers() {
    const box = A.$('#adminUsersBox');
    if (!box) return;
    box.innerHTML = '<p style="opacity:.7">Загрузка...</p>';
    try {
      const users = await API.get('/api/admin/users');
      box.innerHTML = users.map(u => `
        <div class="cart-item">
          <div class="cart-info" style="flex:1;">
            <p><strong>#${u.id} ${A.esc(u.name)}</strong> <span class="badge-status">${A.esc(u.role)}</span></p>
            <small>${A.esc(u.email)} · ${A.esc(u.phone || '—')} · ${new Date(u.created_at).toLocaleDateString('ru-RU')}</small>
          </div>
        </div>`).join('');
    } catch (e) {
      box.innerHTML = '<p style="opacity:.7">Ошибка: ' + A.esc(e.message) + '</p>';
    }
  }

  // ---------- Common init ----------
  function initCommon() {
    const burger = A.$('.burger');
    const shapka = A.$('.shapka');
    if (burger && shapka) {
      burger.addEventListener('click', function () {
        this.classList.toggle('active');
        shapka.classList.toggle('active');
      });
      A.$$('.shapkalist').forEach(link => link.addEventListener('click', () => {
        burger.classList.remove('active');
        shapka.classList.remove('active');
      }));
    }

    const m = A.$('#authModal');
    if (m) {
      enhanceModal();
      m.addEventListener('click', e => { if (e.target === m) closeModal(); });
      const box = m.querySelector('.modal-box');
      if (box) box.addEventListener('click', e => e.stopPropagation());
    }

    const goTopBtn = A.$('.go-top');
    if (goTopBtn) {
      const track = () => {
        goTopBtn.classList.toggle('go-top--show', window.pageYOffset > document.documentElement.clientHeight);
      };
      const goTop = () => {
        if (window.pageYOffset > 0) { window.scrollBy(0, -75); setTimeout(goTop, 0); }
      };
      goTopBtn.addEventListener('click', goTop);
      window.addEventListener('scroll', track);
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initCommon();
    await Promise.all([refreshUser(), loadProducts()]);
    await initProductGrids();
    const page = document.body.dataset.page;
    try {
      if (page === 'cabinet') await initCabinet();
      if (page === 'admin') await initAdmin();
      if (page === 'category') await initCategory();
      if (page === 'product') await initProduct();
    } catch (e) {
      console.error('Init error:', e);
    }
  });
})();
