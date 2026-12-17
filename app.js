// Configuration and Keys
const appId = '5f559e4e-a33c-4f2e-9180-21b935687975';
const accessKey = 'V2-TTAaj-UPBlO-ccGTR-j5YTz-xopwO-0NLXj-SCe9c-aTTxF';
const baseUrl = `https://www.appsheet.com/api/v2/apps/${appId}/tables`;

// App State
let state = {
  clients: [],
  products: [],
  selectedClient: null,
  cart: [],
  productSearch: '',
  categoryFilter: '',
  clientSearch: ''
};

// UI Elements
const syncBtn = document.getElementById('btn-sync');
const syncIcon = document.getElementById('sync-icon');
const toastContainer = document.getElementById('toast-container');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingTitle = document.getElementById('loading-title');
const loadingSubtitle = document.getElementById('loading-subtitle');

const searchClientInput = document.getElementById('search-client');
const btnClearClient = document.getElementById('btn-clear-client');
const clientsDropdown = document.getElementById('clients-dropdown');
const clientBadge = document.getElementById('client-badge');
const selectedClientCard = document.getElementById('selected-client-card');

const scNombre = document.getElementById('sc-nombre');
const scNit = document.getElementById('sc-nit');
const scDireccion = document.getElementById('sc-direccion');
const scContacto = document.getElementById('sc-contacto');

const selectCategory = document.getElementById('select-category');
const searchProductInput = document.getElementById('search-product');
const catalogList = document.getElementById('catalog-list');
const catalogEmpty = document.getElementById('catalog-empty');

const cartItemsContainer = document.getElementById('cart-items-container');
const cartEmptyState = document.getElementById('cart-empty-state');
const cartCountBadge = document.getElementById('cart-count-badge');
const preventaNotas = document.getElementById('preventa-notas');

const totalSubtotal = document.getElementById('total-subtotal');
const totalIva = document.getElementById('total-iva');
const totalGeneral = document.getElementById('total-general');
const btnSubmitPreventa = document.getElementById('btn-submit-preventa');

// Load ticket config from server and save to localStorage
async function loadTicketConfig() {
  try {
    const response = await fetch('/api/ticket-config');
    if (response.ok) {
      const data = await response.json();
      if (data) {
        localStorage.setItem('ticket_config', JSON.stringify(data));
      }
    }
  } catch (err) {
    console.warn("Could not load ticket config from server:", err.message);
  }
}

// Initialization
document.addEventListener('DOMContentLoaded', async () => {
  // Replace Lucide placeholders with SVG icons
  if (window.lucide) {
    lucide.createIcons();
  }

  // Set up event listeners
  setupEventListeners();

  // Load Ticket Config from server
  await loadTicketConfig();

  // Load Initial Data
  fetchInitialData();
});

// Event Listeners Configuration
function setupEventListeners() {
  syncBtn.addEventListener('click', () => {
    showToast('Iniciando sincronización...', 'info');
    fetchInitialData();
  });

  // Client Search & Dropdown Events
  searchClientInput.addEventListener('input', (e) => {
    state.clientSearch = e.target.value.trim().toLowerCase();
    renderClientsDropdown();
  });

  searchClientInput.addEventListener('focus', () => {
    renderClientsDropdown();
  });

  // Click outside dropdown to close
  document.addEventListener('click', (e) => {
    if (!searchClientInput.contains(e.target) && !clientsDropdown.contains(e.target)) {
      clientsDropdown.classList.add('hidden');
    }
  });

  btnClearClient.addEventListener('click', () => {
    clearSelectedClient();
  });

  // Product Filter & Search Events
  selectCategory.addEventListener('change', (e) => {
    state.categoryFilter = e.target.value;
    renderCatalog();
  });

  searchProductInput.addEventListener('input', (e) => {
    state.productSearch = e.target.value.trim().toLowerCase();
    renderCatalog();
  });

  // Submit Preventa Button
  btnSubmitPreventa.addEventListener('click', () => {
    submitPreventa();
  });
}

// Show overlay spinner
function showLoading(title, subtitle) {
  loadingTitle.textContent = title || 'Cargando datos...';
  loadingSubtitle.textContent = subtitle || 'Por favor, espera un momento.';
  loadingOverlay.classList.remove('hidden');
}

// Hide overlay spinner
function hideLoading() {
  loadingOverlay.classList.add('hidden');
}

// Show Toast Alert Notification
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `p-4 rounded-xl shadow-lg border text-sm font-medium flex items-center space-x-3 transform translate-y-2 opacity-0 transition duration-300 ease-out`;

  let iconName = 'check-circle';
  let bgClass = 'bg-green-50 border-green-200 text-green-800';

  if (type === 'error') {
    iconName = 'alert-triangle';
    bgClass = 'bg-red-50 border-red-200 text-red-800';
  } else if (type === 'info') {
    iconName = 'info';
    bgClass = 'bg-blue-50 border-blue-200 text-blue-800';
  } else if (type === 'warning') {
    iconName = 'alert-circle';
    bgClass = 'bg-yellow-50 border-yellow-200 text-yellow-800';
  }

  toast.className += ` ${bgClass}`;
  toast.innerHTML = `
    <i data-lucide="${iconName}" class="h-5 w-5 flex-shrink-0"></i>
    <span class="flex-1">${message}</span>
    <button onclick="this.parentElement.remove()" class="text-slate-400 hover:text-slate-600 transition">
      <i data-lucide="x" class="h-4 w-4"></i>
    </button>
  `;

  toastContainer.appendChild(toast);

  if (window.lucide) {
    lucide.createIcons({ attrs: { class: 'h-4 w-4' } });
  }

  // Animation Trigger
  setTimeout(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  }, 10);

  // Auto Dismiss after 4s
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 4000);
}

// Fetch Initial Data from AppSheet API
async function fetchInitialData() {
  showLoading('Conectando a AppSheet', 'Obteniendo Catálogo y Clientes...');
  syncIcon.classList.add('animate-spin');
  syncBtn.disabled = true;

  try {
    // 1. Fetch CLIENTES
    const clientsPromise = fetchTableData('CLIENTES');
    // 2. Fetch stock
    const productsPromise = fetchTableData('stock');
    // 3. Fetch DATOS EMPRESA
    const companyPromise = fetchTableData('DATOS EMPRESA');

    const [clientsRes, productsRes, companyRes] = await Promise.all([clientsPromise, productsPromise, companyPromise]);

    state.clients = clientsRes || [];

    // Deduplicate products by Material
    const uniqueProducts = [];
    const seenMaterials = new Set();
    if (Array.isArray(productsRes)) {
      productsRes.forEach(p => {
        if (p.Material && !seenMaterials.has(p.Material)) {
          seenMaterials.add(p.Material);
          uniqueProducts.push(p);
        }
      });
    }
    state.products = uniqueProducts;

    if (Array.isArray(companyRes) && companyRes.length > 0) {
      const row = companyRes[0];
      const config = {
        slogan: row["SLOGAN"] || '',
        company: row["NOMBRES  DE EMPRESA"] || row["NOMBRES DE EMPRESA"]
