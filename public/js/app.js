(() => {
  const A = window.A = {};
  A.$ = (s, r=document) => r.querySelector(s);
  A.$$ = (s, r=document) => [...r.querySelectorAll(s)];
  A.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  A.money = n => Number(n).toLocaleString('ru-RU') + ' ₽';

  const DB_KEY = 'aitochka_db';
  const SESSION_KEY = 'aitochka_session';

  const seed = () => ({
    users: [
      { id: 1, name: 'Иван', phone: '+7 900 111-22-33', email: 'ivan@mail.ru', role: 'user', created_at: '2026-12-01T10:00:00.000Z' },
      { id: 2, name: 'Админ', phone: '+7 900 000-00-01', email: 'admin@aitochka.ru', role: 'admin', created_at: '2026-12-01T10:00:00.000Z' }
    ],
    products: [
      { id: 'iphone17promax-deepblue', name: 'iPhone 17 Pro Max 2Tb Deep Blue (Тёмно-синий) Sim', price: 208990, img: '/images/17promaxDEEP.jpg', category: 'iphone17' },
      { id: 'iphone17promax-orange', name: 'iPhone 17 Pro Max 2Tb Cosmic Orange (Космический оранжевый) Sim', price: 208990, img: '/images/17promaxORANGE.jpg', category: 'iphone17' },
      { id: 'iphone17promax-silver', name: 'iPhone 17 Pro Max 2Tb Silver (Серебристый) Sim', price: 208990, img: '/images/17promaxSILVER.jpg', category: 'iphone17' },
      { id: 'iphone17-sage', name: 'iPhone 17 512gb Sage (Зелёный) Sim', price: 113990, img: '/images/17SAGE.jpg', category: 'iphone17' },
      { id: 'iphone17-black', name: 'iPhone 17 512gb Classic Black (Чёрный) Sim', price: 113990, img: '/images/17BLACK.jpg', category: 'iphone17' },
      { id: 'iphone17-white', name: 'iPhone 17 512gb White (Белый) Sim', price: 113990, img: '/images/17WHITE.jpg', category: 'iphone17' }
    ],
    orders: []
  });

  const loadDB = () => {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) throw new Error('empty');
      const d = JSON.parse(raw);
      if (!d.users || !d.products || !d.orders) throw new Error('bad');
      return d;
    } catch {
      const d = seed();
      localStorage.setItem(DB_KEY, JSON.stringify(d));
      return d;
    }
  };
  const saveDB = d => localStorage.setItem(DB_KEY, JSON.stringify(d));
  const db = () => loadDB();
  const nextId = list => list.reduce((m,x)=>Math.max(m, Number(x.id)||0),0)+1;

  const getSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
  const setSession = u => localStorage.setItem(SESSION_KEY, JSON.stringify(u));
  const clearSession = () => localStorage.removeItem(SESSION_KEY);

  // --- cart (per user) ---
  const cartKey = () => { const u=getSession(); return u ? ('aitochka_cart_' + u.id) : null; };
  const getCart = () => { const k=cartKey(); if(!k) return []; try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const saveCart = cart => { const k=cartKey(); if(k) localStorage.setItem(k, JSON.stringify(cart)); };

  // --- auth/modal ---
  const modal = () => A.$('#authModal');
  const openModal = () => { const m=modal(); if(m) m.style.display='flex'; };
  const closeModal = () => { const m=modal(); if(m) m.style.display='none'; };

  function updateHeaderButton(){
    const btn = A.$('#accountBtn') || A.$('.shapka_btn');
    if(!btn) return;
    const user = getSession();
    const onCabinet = document.body.dataset.page === 'cabinet';
    if(user && onCabinet){
      btn.textContent = 'Выйти';
      btn.onclick = () => { clearSession(); window.location.href = '/index.html'; };
    } else {
      btn.textContent = 'Личный кабинет';
      btn.onclick = () => { if(getSession()) window.location.href = '/cabinet.html'; else openModal(); };
    }
  }

  window.login = () => {
    const input = A.$('#loginInput');
    if(!input || !input.value.trim()) return;
    const name = input.value.trim();
    const state = db();
    let user = state.users.find(u => u.name.toLowerCase() === name.toLowerCase());
    if(!user){
      user = { id: nextId(state.users), name, phone:'', email:'', role:'user', created_at: new Date().toISOString() };
      state.users.push(user); saveDB(state);
    }
    setSession({ id:user.id, name:user.name, phone:user.phone, email:user.email, role:user.role });
    closeModal();
    updateHeaderButton();
    window.location.href = '/cabinet.html';
  };

  // --- cart actions ---
  window.addToCart = (item) => {
    if(!getSession()){ openModal(); return; }
    const cart = getCart();
    const found = cart.find(p => p.id === item.id);
    if(found) found.qty += 1; else cart.push({ ...item, qty: 1 });
    saveCart(cart);
    renderCart();
    // small feedback on button if possible
    const btn = event && event.target && event.target.closest ? event.target.closest('button') : null;
    if(btn && btn.classList.contains('add-to-cart')){ const old = btn.textContent; btn.textContent = 'Добавлено'; setTimeout(()=>btn.textContent=old, 900); }
  };

  window.changeQty = (id, delta) => {
    let cart = getCart();
    const item = cart.find(p => p.id === id);
    if(!item) return;
    item.qty += delta;
    if(item.qty <= 0) cart = cart.filter(p => p.id !== id);
    saveCart(cart);
    renderCart();
  };

  window.removeItem = (id) => {
    saveCart(getCart().filter(p => p.id !== id));
    renderCart();
  };

  function renderCart(){
    const box = A.$('#cartBox');
    const totalBox = A.$('#cartTotal');
    if(!box || !totalBox) return;
    const cart = getCart();
    let total = 0;
    box.innerHTML = '';
    if(!cart.length){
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
              <button type="button" onclick="changeQty('${A.esc(item.id)}', -1)">−</button>
              <span>${item.qty}</span>
              <button type="button" onclick="changeQty('${A.esc(item.id)}', 1)">+</button>
              <button type="button" class="remove" onclick="removeItem('${A.esc(item.id)}')">✕</button>
            </div>
            <small>${A.money(item.price)}</small>
          </div>
        </div>`);
    });
    totalBox.textContent = A.money(total);
  }

  function placeOrder(){
    const user = getSession();
    if(!user){ openModal(); return; }
    const cart = getCart();
    if(!cart.length){ alert('Корзина пуста'); return; }
    const state = db();
    const total = cart.reduce((s,i)=>s + Number(i.price)*Number(i.qty), 0);
    const order = {
      id: nextId(state.orders),
      user_id: user.id,
      user_name: user.name,
      items: cart.map(i => ({id:i.id, name:i.name, price:i.price, qty:i.qty, img:i.img})),
      total,
      status: 'Новый',
      created_at: new Date().toISOString()
    };
    state.orders.push(order);
    saveDB(state);
    saveCart([]);
    renderCart();
    renderOrders();
    alert('Заказ №' + order.id + ' оформлен. Сумма: ' + A.money(total));
  }

  function renderOrders(){
    const box = A.$('#ordersBox');
    if(!box) return;
    const user = getSession();
    if(!user){ box.innerHTML=''; return; }
    const state = db();
    const orders = state.orders.filter(o => Number(o.user_id) === Number(user.id)).sort((a,b)=>b.id-a.id);
    if(!orders.length){ box.innerHTML = '<p style="opacity:.7">Заказов пока нет</p>'; return; }
    box.innerHTML = orders.map(o => {
      const date = (o.created_at||'').slice(0,10);
      const items = (o.items||[]).map(i => `${A.esc(i.name)} × ${i.qty}`).join('<br>');
      return `<div class="cart-item" style="align-items:flex-start;">
        <div class="cart-info">
          <p><strong>Заказ №${o.id}</strong> от ${A.esc(date)}</p>
          <p style="font-size:14px;opacity:.85">${items}</p>
          <p style="margin-top:8px;"><span class="badge-status">${A.esc(o.status)}</span> &nbsp; <strong>${A.money(o.total)}</strong></p>
        </div>
      </div>`;
    }).join('');
  }

  // --- page inits ---
  function initCommon(){
    // burger
    const burger = A.$('.burger');
    const shapka = A.$('.shapka');
    if(burger && shapka){
      burger.addEventListener('click', function(){ this.classList.toggle('active'); shapka.classList.toggle('active'); });
      A.$$('.shapkalist').forEach(link => link.addEventListener('click', () => { burger.classList.remove('active'); shapka.classList.remove('active'); }));
    }
    // modal
    const m = modal();
    if(m){
      m.addEventListener('click', e => { if(e.target === m) closeModal(); });
      const box = m.querySelector('.modal-box');
      if(box) box.addEventListener('click', e => e.stopPropagation());
    }
    // go-top
    const goTopBtn = A.$('.go-top');
    if(goTopBtn){
      const track = () => { const offset = window.pageYOffset; const coords = document.documentElement.clientHeight; goTopBtn.classList.toggle('go-top--show', offset > coords); };
      const goTop = () => { if(window.pageYOffset > 0){ window.scrollBy(0,-75); setTimeout(goTop,0); } };
      goTopBtn.addEventListener('click', goTop);
      window.addEventListener('scroll', track);
    }
    updateHeaderButton();
  }

  function initCabinet(){
    const user = getSession();
    const usernameBox = A.$('#username');
    if(!user){
      window.location.href = '/index.html';
      return;
    }
    if(usernameBox) usernameBox.textContent = user.name;
    renderCart();
    renderOrders();
    const orderBtn = A.$('#placeOrderBtn');
    if(orderBtn) orderBtn.addEventListener('click', placeOrder);
  }

  // expose for inline handlers compatibility
  A.openModal = openModal;
  A.closeModal = closeModal;

  document.addEventListener('DOMContentLoaded', () => {
    initCommon();
    const page = document.body.dataset.page;
    if(page === 'cabinet') initCabinet();
  });
})();
