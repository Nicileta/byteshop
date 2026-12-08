const productsEndpoint = '/api/products';
const productGrid = document.querySelector('#product-grid');
const categoryFilters = document.querySelector('#category-filters');
const searchInput = document.querySelector('#search-input');
const sortSelect = document.querySelector('#sort-select');
const catalogCount = document.querySelector('#catalog-count');
const resultsLabel = document.querySelector('#results-label');
const emptyState = document.querySelector('#empty-state');
const emptyTitle = document.querySelector('#empty-title');
const emptyMessage = document.querySelector('#empty-message');
const loadError = document.querySelector('#load-error');
const loadErrorMessage = document.querySelector('#load-error-message');
const dialog = document.querySelector('#product-dialog');
const productForm = document.querySelector('#product-form');
const formError = document.querySelector('#form-error');
const submitButton = document.querySelector('#submit-product');
const toast = document.querySelector('#toast');
const authDialog = document.querySelector('#auth-dialog');
const loginForm = document.querySelector('#login-form');
const registerForm = document.querySelector('#register-form');
const openAuthDialogButton = document.querySelector('#open-auth-dialog');
const userControls = document.querySelector('#user-controls');
const userBadge = document.querySelector('#user-badge');
const openProductDialogButton = document.querySelector('#open-product-dialog');

let products = [];
let selectedCategory = 'Toate';
let toastTimeout;
let csrfToken = '';
let currentUser = null;

function getProductType(name) {
  const normalized = name.toLocaleLowerCase('ro');

  if (/(laptop|notebook|ideapad)/.test(normalized)) {
    return { label: 'Laptop', image: '/images/laptop.svg' };
  }
  if (/(mouse|maus|soarece)/.test(normalized)) {
    return { label: 'Mouse', image: '/images/mouse.svg' };
  }
  if (/(tastatur|keyboard)/.test(normalized)) {
    return { label: 'Tastatura', image: '/images/keyboard.svg' };
  }
  if (/(monitor|display|ecran)/.test(normalized)) {
    return { label: 'Monitor', image: '/images/monitor.svg' };
  }
  if (/(casti|headphone|earphone|audio)/.test(normalized)) {
    return { label: 'Audio', image: '/images/headphones.svg' };
  }

  return { label: 'Accesorii', image: '/images/product.svg' };
}

function formatPrice(price) {
  const value = Number(price);
  if (!Number.isFinite(value)) {
    return 'Pret indisponibil';
  }

  return `${new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value)} lei`;
}

function createProductCard(product) {
  const type = getProductType(String(product.name));
  const stock = Number(product.stock);
  const card = document.createElement('article');
  card.className = 'product-card';

  const imageWrap = document.createElement('div');
  imageWrap.className = 'product-image-wrap';

  const image = document.createElement('img');
  image.className = 'product-image';
  image.src = type.image;
  image.alt = `Imagine ilustrativa: ${product.name}`;
  image.loading = 'lazy';
  image.onerror = () => {
    image.onerror = null;
    image.src = '/images/product.svg';
  };

  const category = document.createElement('span');
  category.className = 'category-tag';
  category.textContent = type.label;
  imageWrap.append(image, category);

  const info = document.createElement('div');
  info.className = 'product-info';

  const meta = document.createElement('div');
  meta.className = 'product-meta';

  const id = document.createElement('span');
  id.className = 'product-id';
  id.textContent = `ID produs #${product.id}`;

  const stockStatus = document.createElement('span');
  stockStatus.className = 'stock-status';
  if (stock <= 0) {
    stockStatus.classList.add('out');
    stockStatus.textContent = 'Stoc epuizat';
  } else if (stock <= 5) {
    stockStatus.classList.add('low');
    stockStatus.textContent = 'Stoc redus';
  } else {
    stockStatus.textContent = 'In stoc';
  }
  meta.append(id, stockStatus);

  const title = document.createElement('h3');
  title.title = String(product.name);
  title.textContent = String(product.name);

  const bottom = document.createElement('div');
  bottom.className = 'product-bottom';

  const priceWrap = document.createElement('div');
  const priceLabel = document.createElement('span');
  priceLabel.className = 'price-label';
  priceLabel.textContent = 'Pret';
  const price = document.createElement('strong');
  price.className = 'product-price';
  price.textContent = formatPrice(product.price);
  priceWrap.append(priceLabel, price);

  const stockCount = document.createElement('span');
  stockCount.className = 'stock-count';
  stockCount.textContent = `${Number.isFinite(stock) ? stock : 0} buc.`;
  bottom.append(priceWrap, stockCount);

  info.append(meta, title, bottom);
  card.append(imageWrap, info);
  return card;
}

function renderFilters() {
  const types = [...new Set(products.map((product) => getProductType(String(product.name)).label))];
  if (selectedCategory !== 'Toate' && !types.includes(selectedCategory)) {
    selectedCategory = 'Toate';
  }

  categoryFilters.replaceChildren();
  ['Toate', ...types].forEach((category) => {
    const button = document.createElement('button');
    button.className = 'category-button';
    button.type = 'button';
    button.textContent = category === 'Toate' ? 'Toate produsele' : category;
    button.setAttribute('aria-pressed', String(category === selectedCategory));
    if (category === selectedCategory) {
      button.classList.add('active');
    }
    button.addEventListener('click', () => {
      selectedCategory = category;
      renderFilters();
      renderProducts();
    });
    categoryFilters.append(button);
  });
}

function getVisibleProducts() {
  const query = searchInput.value.trim().toLocaleLowerCase('ro');
  const visible = products.filter((product) => {
    const matchesCategory = selectedCategory === 'Toate'
      || getProductType(String(product.name)).label === selectedCategory;
    const searchable = `${product.name} ${product.id}`.toLocaleLowerCase('ro');
    return matchesCategory && searchable.includes(query);
  });

  switch (sortSelect.value) {
    case 'price-low':
      visible.sort((a, b) => Number(a.price) - Number(b.price));
      break;
    case 'price-high':
      visible.sort((a, b) => Number(b.price) - Number(a.price));
      break;
    case 'stock':
      visible.sort((a, b) => Number(b.stock) - Number(a.stock));
      break;
    default:
      visible.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ro'));
  }

  return visible;
}

function renderProducts() {
  const visible = getVisibleProducts();
  productGrid.replaceChildren(...visible.map(createProductCard));
  productGrid.setAttribute('aria-busy', 'false');
  resultsLabel.textContent = `Se afiseaza ${visible.length} din ${products.length} produse`;
  catalogCount.textContent = `${products.length} ${products.length === 1 ? 'produs disponibil' : 'produse disponibile'}`;
  emptyState.hidden = visible.length > 0;

  if (products.length === 0) {
    emptyTitle.textContent = 'Catalogul este gol';
    emptyMessage.textContent = 'Adauga primul produs folosind butonul din partea de sus.';
  } else {
    emptyTitle.textContent = 'Nu am gasit produse';
    emptyMessage.textContent = 'Incearca alt termen de cautare sau selecteaza alta categorie.';
  }
}

async function loadProducts() {
  loadError.hidden = true;
  emptyState.hidden = true;
  productGrid.setAttribute('aria-busy', 'true');
  catalogCount.textContent = 'Se incarca produsele...';

  try {
    const response = await fetch(productsEndpoint, {
      headers: { Accept: 'application/json' }
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `Eroare HTTP ${response.status}`);
    }
    if (!result || !Array.isArray(result.data)) {
      throw new Error('Raspunsul API nu contine o lista de produse.');
    }

    products = result.data;
    renderFilters();
    renderProducts();
  } catch (error) {
    productGrid.replaceChildren();
    productGrid.setAttribute('aria-busy', 'false');
    catalogCount.textContent = 'Conexiune indisponibila';
    loadErrorMessage.textContent = error instanceof Error ? error.message : 'Eroare necunoscuta.';
    loadError.hidden = false;
  }
}

function showToast(message) {
  window.clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.classList.add('visible');
  toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 3500);
}

function updateAccountUI() {
  const isLoggedIn = currentUser !== null;
  openAuthDialogButton.hidden = isLoggedIn;
  userControls.hidden = !isLoggedIn;
  openProductDialogButton.hidden = currentUser?.role !== 'admin';

  if (currentUser) {
    const roleLabel = currentUser.role === 'admin' ? 'Administrator' : 'Utilizator';
    userBadge.textContent = `${currentUser.name} · ${roleLabel}`;
  }
}

async function loadAuthSession() {
  const response = await fetch('/api/auth/session', {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin'
  });
  const result = await response.json();
  if (!response.ok || !result.data || typeof result.data.csrfToken !== 'string') {
    throw new Error(result.error || 'Nu s-a putut verifica sesiunea.');
  }

  csrfToken = result.data.csrfToken;
  currentUser = result.data.user;
  updateAccountUI();
}

async function postAuthRequest(path, payload) {
  if (!csrfToken) {
    throw new Error('Sesiunea nu este pregatita. Reincarcati pagina si incercati din nou.');
  }

  const response = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-Token': csrfToken
    },
    credentials: 'same-origin',
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || `Eroare HTTP ${response.status}`);
  }

  return result.data;
}

function setAuthMode(mode) {
  const isLogin = mode === 'login';
  loginForm.hidden = !isLogin;
  registerForm.hidden = isLogin;
  document.querySelector('#login-error').hidden = true;
  document.querySelector('#register-error').hidden = true;

  const loginTab = document.querySelector('#show-login');
  const registerTab = document.querySelector('#show-register');
  loginTab.classList.toggle('active', isLogin);
  loginTab.setAttribute('aria-selected', String(isLogin));
  registerTab.classList.toggle('active', !isLogin);
  registerTab.setAttribute('aria-selected', String(!isLogin));
}

async function submitAuthForm(form, path, mode) {
  const errorElement = document.querySelector(mode === 'login' ? '#login-error' : '#register-error');
  const submit = form.querySelector('button[type="submit"]');
  const originalContent = submit.innerHTML;
  errorElement.hidden = true;
  submit.disabled = true;
  submit.textContent = mode === 'login' ? 'Se conecteaza...' : 'Se creeaza contul...';

  const formData = new FormData(form);
  const payload = {
    email: String(formData.get('email')).trim(),
    password: String(formData.get('password'))
  };
  if (mode === 'register') {
    payload.name = String(formData.get('name')).trim();
  }

  try {
    const data = await postAuthRequest(path, payload);
    currentUser = data.user;
    csrfToken = data.csrfToken;
    updateAccountUI();
    authDialog.close();
    form.reset();
    await loadProducts();
    showToast(mode === 'login' ? 'Te-ai conectat cu succes.' : 'Contul a fost creat. Esti conectat ca utilizator.');
  } catch (error) {
    errorElement.textContent = error instanceof Error ? error.message : 'Autentificarea nu a reusit.';
    errorElement.hidden = false;
  } finally {
    submit.disabled = false;
    submit.innerHTML = originalContent;
  }
}

openAuthDialogButton.addEventListener('click', () => {
  setAuthMode('login');
  authDialog.showModal();
});

document.querySelector('#close-auth-dialog').addEventListener('click', () => {
  authDialog.close();
});

authDialog.addEventListener('click', (event) => {
  if (event.target === authDialog) {
    authDialog.close();
  }
});

document.querySelector('#show-login').addEventListener('click', () => setAuthMode('login'));
document.querySelector('#show-register').addEventListener('click', () => setAuthMode('register'));
loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitAuthForm(loginForm, '/api/auth/login', 'login');
});
registerForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitAuthForm(registerForm, '/api/auth/register', 'register');
});

document.querySelector('#logout-button').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const data = await postAuthRequest('/api/auth/logout', {});
    currentUser = null;
    csrfToken = data.csrfToken;
    updateAccountUI();
    showToast('Te-ai deconectat.');
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Deconectarea nu a reusit.');
  } finally {
    button.disabled = false;
  }
});

openProductDialogButton.addEventListener('click', () => {
  formError.hidden = true;
  dialog.showModal();
});

document.querySelector('#close-product-dialog').addEventListener('click', () => {
  dialog.close();
});

dialog.addEventListener('click', (event) => {
  if (event.target === dialog) {
    dialog.close();
  }
});

document.querySelector('#retry-load').addEventListener('click', loadProducts);
document.querySelector('#reset-filters').addEventListener('click', () => {
  selectedCategory = 'Toate';
  searchInput.value = '';
  renderFilters();
  renderProducts();
});

searchInput.addEventListener('input', renderProducts);
sortSelect.addEventListener('change', renderProducts);

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.hidden = true;
  submitButton.disabled = true;
  submitButton.textContent = 'Se salveaza...';

  const formData = new FormData(productForm);
  const payload = {
    name: String(formData.get('name')).trim(),
    price: Number(formData.get('price')),
    stock: Number(formData.get('stock'))
  };

  try {
    const response = await fetch(productsEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-Token': csrfToken
      },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `Eroare HTTP ${response.status}`);
    }

    productForm.reset();
    dialog.close();
    await loadProducts();
    showToast(`„${result.data.name}” a fost adaugat in catalog.`);
  } catch (error) {
    formError.textContent = error instanceof Error ? error.message : 'Produsul nu a putut fi salvat.';
    formError.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = 'Salveaza produsul <span aria-hidden="true">→</span>';
  }
});

async function initializeApp() {
  try {
    await loadAuthSession();
  } catch (error) {
    updateAccountUI();
    showToast(error instanceof Error ? error.message : 'Sesiunea nu a putut fi verificata.');
  }
  await loadProducts();
}

initializeApp();
