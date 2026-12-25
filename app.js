const $ = id => document.getElementById(id);

// Данные лежат в localStorage этого браузера
const PRODUCTS = {'Смеситель для кухни': 4900, 'Раковина на пьедестале': 6200, 'Унитаз-компакт': 9800,
  'Ванна акриловая': 17500, 'Душевая стойка': 7400, 'Смеситель для раковины': 3600, 'Нужен подбор': 0};
const load = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const fail = text => { throw new Error(text); };

function normPhone(value) {
  let d = String(value).replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  else if (d.length === 10) d = '7' + d;
  return d.length >= 11 && d.length <= 15 ? '+' + d : null;
}

async function hash(password, salt) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + password));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

async function api(url, body) {
  const users = load('users', {}), orders = load('orders', []);
  const phone = load('session', null);
  const user = users[phone];
  if (url === '/api/me')
    return {user: user && {name: user.name, phone}, products: PRODUCTS,
            orders: orders.filter(o => o.phone === phone).reverse()};
  if (url === '/api/logout') return save('session', null);
  if (url === '/api/orders') {
    if (!user) fail('Войдите в аккаунт');
    const qty = Number(body.qty);
    if (!(body.item in PRODUCTS) || !Number.isInteger(qty) || qty < 1 || qty > 99) fail('Проверьте товар и количество');
    const order = {id: orders.length + 1, phone, item: body.item, qty, price: PRODUCTS[body.item],
                   comment: body.comment.trim(), created: new Date().toLocaleDateString('ru')};
    save('orders', [...orders, order]);
    return order;
  }
  const entered = normPhone(body.phone);
  const found = users[entered];
  if (url === '/api/register') {
    if (!body.name.trim() || !entered || body.password.length < 8) fail('Укажите имя, телефон и пароль не короче 8 символов');
    if (found) fail('Этот телефон уже зарегистрирован');
    const salt = String(crypto.getRandomValues(new Uint32Array(2)));
    users[entered] = {name: body.name.trim(), salt, hash: await hash(body.password, salt)};
    save('users', users);
  } else if (!found || found.hash !== await hash(body.password, found.salt)) {
    fail('Неверный телефон или пароль');
  }
  save('session', entered);
}

function onSubmit(form, url, done) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    $('msg').textContent = '';
    try { done(await api(url, Object.fromEntries(new FormData(form)))); }
    catch (err) { $('msg').textContent = err.message; }
    button.disabled = false;
  });
}

async function start() {
  const {user, orders, products} = await api('/api/me');
  const form = $('order');
  if (form) {
    // страница заказа
    if (!user) {
      const item = new URLSearchParams(location.search).get('item');
      $('guest').hidden = false;
      $('guest').querySelector('a').href = 'account.html' + (item ? '?item=' + encodeURIComponent(item) : '');
      return;
    }
    form.hidden = false;
    for (const [name, price] of Object.entries(products))
      form.item.add(new Option(price ? `${name} — ${price.toLocaleString('ru')} ₽` : name, name));
    const wanted = new URLSearchParams(location.search).get('item');
    if (wanted in products) form.item.value = wanted;
    onSubmit(form, '/api/orders', r => {
      form.reset();
      $('msg').textContent = `Заказ №${r.id} оформлен. Он появился в личном кабинете.`;
    });
    return;
  }
  // личный кабинет
  if (!user) {
    $('auth').hidden = false;
    const item = new URLSearchParams(location.search).get('item');
    const next = () => item ? location.href = 'contacts.html?item=' + encodeURIComponent(item) : location.reload();
    onSubmit($('login'), '/api/login', next);
    onSubmit($('register'), '/api/register', next);
    return;
  }
  $('cabinet').hidden = false;
  $('who').textContent = `${user.name}, ${user.phone}`;
  $('logout').onclick = async () => { await api('/api/logout', {}); location.reload(); };
  for (const o of orders) {
    const li = document.createElement('li');
    const sum = o.price ? ` — ${(o.price * o.qty).toLocaleString('ru')} ₽` : '';
    li.textContent = `№${o.id} от ${o.created}: ${o.item} × ${o.qty}${sum}` + (o.comment ? ` (${o.comment})` : '');
    $('orders').append(li);
  }
  $('empty').hidden = orders.length > 0;
}

start().catch(() => $('msg').textContent = 'Не удалось открыть данные. Разрешите браузеру хранить данные сайта.');
