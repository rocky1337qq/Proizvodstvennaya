document.addEventListener('DOMContentLoaded', () => {

  const $ = s => document.querySelector(s);

  const getUser = () => localStorage.getItem('user');
  const setUser = name => localStorage.setItem('user', name);
  const logoutUser = () => localStorage.removeItem('user');

  const cartKey = () => getUser() ? `cart_${getUser()}` : null;
  const getCart = () => JSON.parse(localStorage.getItem(cartKey())) || [];
  const saveCart = cart => localStorage.setItem(cartKey(), JSON.stringify(cart));

  const btn = $('.shapka_btn');
  const modal = $('#authModal');
  const modalBox = modal?.querySelector('.modal-box');

 function updateHeaderButton() {
  if (!btn) return;

  const isLK = location.pathname.endsWith('/lk.html') || location.pathname.endsWith('\\lk.html');

  if (getUser() && isLK) {
    btn.textContent = 'Выйти';
    btn.onclick = () => {
      logoutUser();
      window.location.href = (location.pathname.includes('/pages/') || location.pathname.includes('\\pages\\')) ? '../index.html' : 'index.html';
    };
  } else {
    btn.textContent = 'Личный кабинет';
    btn.onclick = () => {
      if (getUser()) {
        window.location.href = (location.pathname.includes('/pages/') || location.pathname.includes('\\pages\\')) ? 'lk.html' : 'pages/lk.html';
      } else {
        modal.style.display = 'flex';
      }
    };
  }
}


  updateHeaderButton();

  modal?.addEventListener('click', e => {
    if (e.target === modal) modal.style.display = 'none';
  });

  modalBox?.addEventListener('click', e => e.stopPropagation());

  window.login = () => {
    const input = $('#loginInput');
    if (!input || !input.value.trim()) return;

    setUser(input.value.trim());
    modal.style.display = 'none';
    updateHeaderButton();
    window.location.href = (location.pathname.includes('/pages/') || location.pathname.includes('\\pages\\')) ? 'lk.html' : 'pages/lk.html';
  };

  window.addToCart = item => {
    if (!getUser()) {
      modal.style.display = 'flex';
      return;
    }

    const cart = getCart();
    const found = cart.find(p => p.id === item.id);

    found ? found.qty++ : cart.push({ ...item, qty: 1 });
    saveCart(cart);
  };

  window.changeQty = (id, delta) => {
    let cart = getCart();
    const item = cart.find(p => p.id === id);
    if (!item) return;

    item.qty += delta;
    if (item.qty <= 0) {
      cart = cart.filter(p => p.id !== id);
    }

    saveCart(cart);
    renderCart();
  };

  window.removeItem = id => {
    saveCart(getCart().filter(p => p.id !== id));
    renderCart();
  };

  function renderCart() {
    const box = $('#cartBox');
    const totalBox = $('#cartTotal');
    if (!box || !totalBox) return;

    const cart = getCart();
    let total = 0;
    box.innerHTML = '';

    cart.forEach(item => {
      total += item.price * item.qty;

      box.insertAdjacentHTML('beforeend', `
        <div class="cart-item">
          <img src="${item.img}">
          <div class="cart-info">
            <p>${item.name}</p>
            <div class="cart-controls">
              <button onclick="changeQty('${item.id}', -1)">−</button>
              <span>${item.qty}</span>
              <button onclick="changeQty('${item.id}', 1)">+</button>
              <button class="remove" onclick="removeItem('${item.id}')">✕</button>
            </div>
            <small>${item.price.toLocaleString()} ₽</small>
          </div>
        </div>
      `);
    });

    totalBox.textContent = total.toLocaleString() + ' ₽';
  }

  const usernameBox = $('#username');

  if (usernameBox) {
    if (!getUser()) {
      window.location.href = (location.pathname.includes('/pages/') || location.pathname.includes('\\pages\\')) ? '../index.html' : 'index.html';
      return;
    }

    usernameBox.textContent = getUser();
    renderCart();
  }

});
