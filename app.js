/**
 * Controle de Gastos do Casamento (versÃ£o com banco de dados - Supabase)
 * Dados compartilhados entre dispositivos/usuÃ¡rios que usam a mesma configuraÃ§Ã£o.
 */
(() => {
  'use strict';

  // -----------------------------
  // Config / Supabase
  // -----------------------------
  const config = window.APP_CONFIG || {};
  const SUPABASE_URL = String(config.SUPABASE_URL || '').trim();
  const SUPABASE_ANON_KEY = String(config.SUPABASE_ANON_KEY || '').trim();
  const STORAGE_BUCKET = String(config.STORAGE_BUCKET || 'receipts').trim();

  const isConfigured = Boolean(
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('COLE_AQUI') &&
    !SUPABASE_ANON_KEY.includes('COLE_AQUI')
  );

  let db = null;
  if (isConfigured && window.supabase && typeof window.supabase.createClient === 'function') {
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  // -----------------------------
  // Estado
  // -----------------------------
  let suppliers = []; // {id, name, category, total, notes, payments: [], dueDates: []}
  let pendingConfirmAction = null;
  let currentReceiptObjectUrl = null;
  let chartGeneral = null;
  let chartCategory = null;
  let chartSupplier = null;

  const DISMISSED_SUGGESTIONS_KEY = 'wedding_budget_dismissed_suggestions_v1';

  // -----------------------------
  // Elementos
  // -----------------------------
  const $ = (id) => document.getElementById(id);
  let currentUser = null;
  let authMode = 'login'; // 'login' | 'signup'

  const els = {
    // status/config
    syncStatus: $('syncStatus'),
    syncDot: $('syncDot'),
    syncText: $('syncText'),
    configWarning: $('configWarning'),
    btnRefresh: $('btnRefresh'),
    loadingState: $('loadingState'),

    // Auth
    authSection: $('authSection'),
    appContent: $('appContent'),
    authForm: $('authForm'),
    authEmail: $('authEmail'),
    authPassword: $('authPassword'),
    authError: $('authError'),
    authSubmitBtn: $('authSubmitBtn'),
    authTabLogin: $('authTabLogin'),
    authTabSignup: $('authTabSignup'),
    authHint: $('authHint'),
    userMenu: $('userMenu'),
    userEmail: $('userEmail'),
    btnLogout: $('btnLogout'),

    // Resumo
    totalCasamento: $('totalCasamento'),
    totalPago: $('totalPago'),
    totalRestante: $('totalRestante'),
    totalFornecedoresMeta: $('totalFornecedoresMeta'),
    percentPagoMeta: $('percentPagoMeta'),
    restanteMeta: $('restanteMeta'),
    progressBar: $('progressBar'),
    progressPercentLabel: $('progressPercentLabel'),
    legendPago: $('legendPago'),
    legendRestante: $('legendRestante'),

    // Lista
    suppliersTbody: $('suppliersTbody'),
    emptyState: $('emptyState'),
    noResultsState: $('noResultsState'),
    searchInput: $('searchInput'),
    filterStatus: $('filterStatus'),

    // BotÃµes
    btnAddSupplier: $('btnAddSupplier'),
    btnAddSupplierEmpty: $('btnAddSupplierEmpty'),

    // Modal fornecedor
    supplierModal: $('supplierModal'),
    supplierModalTitle: $('supplierModalTitle'),
    supplierForm: $('supplierForm'),
    supplierId: $('supplierId'),
    supplierName: $('supplierName'),
    supplierCategory: $('supplierCategory'),
    supplierTotal: $('supplierTotal'),
    supplierNotes: $('supplierNotes'),
    supplierFormError: $('supplierFormError'),
    supplierSaveBtn: $('supplierSaveBtn'),

    // Modal pagamentos
    paymentsModal: $('paymentsModal'),
    paymentsModalTitle: $('paymentsModalTitle'),
    paymentsModalSubtitle: $('paymentsModalSubtitle'),
    pmTotal: $('pmTotal'),
    pmPaid: $('pmPaid'),
    pmRemaining: $('pmRemaining'),
    pmNotesWrap: $('pmNotesWrap'),
    pmNotes: $('pmNotes'),
    paymentsList: $('paymentsList'),
    paymentsEmpty: $('paymentsEmpty'),
    paymentsCount: $('paymentsCount'),
    paymentForm: $('paymentForm'),
    paymentSupplierId: $('paymentSupplierId'),
    paymentDate: $('paymentDate'),
    paymentAmount: $('paymentAmount'),
    paymentNote: $('paymentNote'),
    paymentReceipt: $('paymentReceipt'),
    receiptPreview: $('receiptPreview'),
    paymentFormError: $('paymentFormError'),
    paymentSubmitBtn: $('paymentSubmitBtn'),

    // Modal comprovante
    receiptModal: $('receiptModal'),
    receiptModalTitle: $('receiptModalTitle'),
    receiptModalSubtitle: $('receiptModalSubtitle'),
    receiptDownloadBtn: $('receiptDownloadBtn'),
    receiptViewer: $('receiptViewer'),

    // Confirm
    confirmModal: $('confirmModal'),
    confirmModalTitle: $('confirmModalTitle'),
    confirmModalMessage: $('confirmModalMessage'),
    confirmModalOk: $('confirmModalOk'),

    // Toast
    toastContainer: $('toastContainer'),

    // Alertas / sugestÃµes / grÃ¡ficos
    alertsSection: $('alertsSection'),
    alertsList: $('alertsList'),
    alertsCount: $('alertsCount'),
    suggestionsSection: $('suggestionsSection'),
    suggestionsList: $('suggestionsList'),
    chartGeneral: $('chartGeneral'),
    chartCategory: $('chartCategory'),
    chartSupplier: $('chartSupplier'),
    chartGeneralEmpty: $('chartGeneralEmpty'),
    chartCategoryEmpty: $('chartCategoryEmpty'),
    chartSupplierEmpty: $('chartSupplierEmpty'),

    // Datas de pagamento
    dueDatesList: $('dueDatesList'),
    dueDatesEmpty: $('dueDatesEmpty'),
    dueDatesCount: $('dueDatesCount'),
    dueDateForm: $('dueDateForm'),
    dueDateDate: $('dueDateDate'),
    dueDateLabel: $('dueDateLabel'),
    dueDateAmount: $('dueDateAmount'),
    dueDateFormError: $('dueDateFormError'),
    dueDateSubmitBtn: $('dueDateSubmitBtn'),
  };

  // -----------------------------
  // UtilitÃ¡rios
  // -----------------------------
  function uid() {
    return (crypto && crypto.randomUUID) ? crypto.randomUUID() : (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function formatBRL(value) {
    const n = Number.isFinite(Number(value)) ? Number(value) : 0;
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function parseMoneyInput(raw) {
    if (raw === null || raw === undefined) return NaN;
    let s = String(raw).trim();
    if (!s) return NaN;
    s = s.replace(/R\$\s?/gi, '').replace(/\s/g, '');
    if (s.indexOf(',') > -1) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      const dotCount = (s.match(/\./g) || []).length;
      if (dotCount > 1) {
        s = s.replace(/\./g, '');
      } else if (dotCount === 1) {
        const parts = s.split('.');
        const decimals = parts[1] || '';
        if (decimals.length === 3) s = s.replace(/\./g, '');
      }
    }
    const n = Number(s);
    return Number.isFinite(n) ? roundMoney(n) : NaN;
  }

  function formatDateBR(isoDate) {
    if (!isoDate) return '-';
    const s = String(isoDate).slice(0, 10);
    const parts = s.split('-');
    if (parts.length !== 3) return s;
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  }

  function todayISO() {
    const d = new Date();
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - offset * 60000);
    return local.toISOString().slice(0, 10);
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function getSupplierPaid(supplier) {
    return roundMoney((supplier.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
  }

  function getSupplierRemaining(supplier) {
    return roundMoney(Math.max(0, (Number(supplier.total) || 0) - getSupplierPaid(supplier)));
  }

  function getSupplierStatus(supplier) {
    const total = Number(supplier.total) || 0;
    const paid = getSupplierPaid(supplier);
    if (paid <= 0) return 'pendente';
    if (paid + 0.001 >= total && total > 0) return 'pago';
    return 'parcial';
  }

  function statusLabel(status) {
    return ({ pago: 'Pago', parcial: 'Parcialmente pago', pendente: 'Pendente' })[status] || status;
  }
  function statusBadgeClass(status) {
    return ({ pago: 'badge-pago', parcial: 'badge-parcial', pendente: 'badge-pendente' })[status] || 'badge-pendente';
  }

  function setSyncStatus(state, text) {
    els.syncDot.className = 'sync-dot ' + (state || '');
    els.syncText.textContent = text;
  }

  function showToast(message, type = 'success', duration = 3200) {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = message;
    els.toastContainer.appendChild(t);
    setTimeout(() => { t.remove(); }, duration);
  }

  function truncate(str, max) {
    const s = String(str || '');
    return s.length > max ? s.slice(0, max - 1) + 'â€¦' : s;
  }

  function formatNumberForInput(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function ensureConfigured() {
    if (!isConfigured || !db) {
      els.configWarning.classList.remove('hidden');
      setSyncStatus('error', 'NÃ£o configurado');
      return false;
    }
    els.configWarning.classList.add('hidden');
    return true;
  }

  // -----------------------------
  // Auth
  // -----------------------------
  function setAuthMode(mode) {
    authMode = mode;
    const isLogin = mode === 'login';
    els.authTabLogin.classList.toggle('active', isLogin);
    els.authTabSignup.classList.toggle('active', !isLogin);
    els.authSubmitBtn.textContent = isLogin ? 'Entrar' : 'Criar conta';
    els.authHint.textContent = isLogin
      ? 'Use o e-mail e senha que vocÃª cadastrou.'
      : 'Crie sua conta com e-mail e senha (mÃ­nimo 6 caracteres).';
    els.authPassword.autocomplete = isLogin ? 'current-password' : 'new-password';
    els.authError.textContent = '';
  }

  function showAppForUser(user) {
    currentUser = user;
    if (user) {
      els.authSection.classList.add('hidden');
      els.appContent.classList.remove('hidden');
      els.userMenu.classList.remove('hidden');
      els.userEmail.textContent = user.email || 'Conta';
      els.btnRefresh.disabled = false;
    } else {
      els.authSection.classList.remove('hidden');
      els.appContent.classList.add('hidden');
      els.userMenu.classList.add('hidden');
      els.userEmail.textContent = '';
      els.btnRefresh.disabled = true;
      suppliers = [];
      render();
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    if (!ensureConfigured()) return;
    els.authError.textContent = '';

    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;
    if (!email || !password) {
      els.authError.textContent = 'Preencha e-mail e senha.';
      return;
    }

    els.authSubmitBtn.disabled = true;
    els.authSubmitBtn.textContent = authMode === 'login' ? 'Entrando...' : 'Criando conta...';

    try {
      if (authMode === 'login') {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        els.authForm.reset();
        showToast('Login realizado com sucesso.', 'success');
      } else {
        const { data, error } = await db.auth.signUp({ email, password });
        if (error) throw error;
        // Se confirmaÃ§Ã£o de e-mail estiver ligada, pode nÃ£o vir sessÃ£o
        if (data.session) {
          els.authForm.reset();
          showToast('Conta criada com sucesso!', 'success');
        } else {
          showToast('Conta criada. Verifique seu e-mail para confirmar o cadastro.', 'success', 6000);
          els.authError.textContent = 'Conta criada. Confirme seu e-mail (se necessÃ¡rio) e depois faÃ§a login.';
          setAuthMode('login');
        }
      }
    } catch (err) {
      console.error(err);
      const msg = String((err && (err.message || err.error_description)) || 'Erro de autenticaÃ§Ã£o');
      els.authError.textContent = translateAuthError(msg);
    } finally {
      els.authSubmitBtn.disabled = false;
      els.authSubmitBtn.textContent = authMode === 'login' ? 'Entrar' : 'Criar conta';
    }
  }

  function translateAuthError(msg) {
    const m = msg.toLowerCase();
    if (m.includes('invalid login credentials')) return 'E-mail ou senha invÃ¡lidos.';
    if (m.includes('email not confirmed')) return 'E-mail ainda nÃ£o confirmado. Verifique sua caixa de entrada.';
    if (m.includes('user already registered')) return 'Este e-mail jÃ¡ estÃ¡ cadastrado. Tente entrar.';
    if (m.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
    if (m.includes('unable to validate email')) return 'E-mail invÃ¡lido.';
    return msg;
  }

  async function logout() {
    try {
      await db.auth.signOut();
    } catch (err) {
      console.error(err);
    }
    showAppForUser(null);
    showToast('VocÃª saiu da conta.', 'success');
  }

  async function initAuth() {
    if (!ensureConfigured()) {
      showAppForUser(null);
      return;
    }

    const { data, error } = await db.auth.getSession();
    if (error) console.warn('Erro ao obter sessÃ£o:', error);
    const session = data ? data.session : null;
    showAppForUser(session ? session.user : null);

    db.auth.onAuthStateChange((event, newSession) => {
      const user = newSession ? newSession.user : null;
      const wasLoggedOut = !currentUser;
      showAppForUser(user);
      if (user && (event === 'SIGNED_IN' || (event === 'INITIAL_SESSION' && wasLoggedOut))) {
        // initial load is handled below when session exists
      }
      if (event === 'SIGNED_IN') {
        loadAll();
      }
      if (event === 'SIGNED_OUT') {
        suppliers = [];
        render();
        setSyncStatus('', 'FaÃ§a login');
      }
    });

    if (session && session.user) {
      await loadAll();
    }
  }

  // -----------------------------
  // Banco de dados
  // -----------------------------
  async function loadAll() {
    if (!ensureConfigured()) {
      suppliers = [];
      render();
      return;
    }
    if (!currentUser) {
      suppliers = [];
      setSyncStatus('', 'FaÃ§a login');
      render();
      return;
    }

    setSyncStatus('loading', 'Carregando...');
    els.loadingState.classList.remove('hidden');
    els.emptyState.classList.add('hidden');
    els.noResultsState.classList.add('hidden');
    els.suppliersTbody.innerHTML = '';

    try {
      const { data: suppliersData, error: suppliersError } = await db
        .from('suppliers')
        .select('*')
        .order('created_at', { ascending: true });
      if (suppliersError) throw suppliersError;

      const { data: paymentsData, error: paymentsError } = await db
        .from('payments')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });
      if (paymentsError) throw paymentsError;

      // Due dates (migraÃ§Ã£o v2) - tolera ausÃªncia da tabela
      let dueDatesData = [];
      try {
        const { data, error } = await db
          .from('supplier_due_dates')
          .select('*')
          .order('due_date', { ascending: true })
          .order('created_at', { ascending: true });
        if (error) throw error;
        dueDatesData = data || [];
      } catch (dueErr) {
        console.warn('Tabela supplier_due_dates nÃ£o disponÃ­vel (rode a migraÃ§Ã£o v2).', dueErr);
        dueDatesData = [];
      }

      const paymentsBySupplier = new Map();
      (paymentsData || []).forEach((p) => {
        const sid = p.supplier_id;
        if (!paymentsBySupplier.has(sid)) paymentsBySupplier.set(sid, []);
        paymentsBySupplier.get(sid).push({
          id: p.id,
          supplier_id: p.supplier_id,
          date: p.date,
          amount: Number(p.amount) || 0,
          note: p.note || '',
          receipt_path: p.receipt_path || '',
          receipt_name: p.receipt_name || '',
          receipt_type: p.receipt_type || '',
          created_at: p.created_at,
        });
      });

      const dueDatesBySupplier = new Map();
      (dueDatesData || []).forEach((d) => {
        const sid = d.supplier_id;
        if (!dueDatesBySupplier.has(sid)) dueDatesBySupplier.set(sid, []);
        dueDatesBySupplier.get(sid).push({
          id: d.id,
          supplier_id: d.supplier_id,
          due_date: d.due_date,
          label: d.label || '',
          amount: d.amount === null || d.amount === undefined ? null : Number(d.amount),
          created_at: d.created_at,
        });
      });

      suppliers = (suppliersData || []).map((s) => ({
        id: s.id,
        name: s.name || '',
        category: s.category || '',
        total: Number(s.total) || 0,
        notes: s.notes || '',
        created_at: s.created_at,
        payments: paymentsBySupplier.get(s.id) || [],
        dueDates: dueDatesBySupplier.get(s.id) || [],
      }));

      setSyncStatus('ok', 'Conectado');
    } catch (err) {
      console.error(err);
      setSyncStatus('error', 'Erro de conexÃ£o');
      const detail = (err && (err.message || err.error_description || err.details)) ? String(err.message || err.error_description || err.details) : 'erro desconhecido';
      showToast('Erro ao conectar: ' + detail, 'error', 7000);
    } finally {
      els.loadingState.classList.add('hidden');
      render();
    }
  }

  async function createSupplier(payload) {
    const { data, error } = await db
      .from('suppliers')
      .insert([payload])
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  async function updateSupplier(id, payload) {
    const { data, error } = await db
      .from('suppliers')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  async function deleteSupplierRow(id) {
    const { error } = await db
      .from('suppliers')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  async function createPayment(payload) {
    const { data, error } = await db
      .from('payments')
      .insert([payload])
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  async function deletePaymentRow(id) {
    const { error } = await db
      .from('payments')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  async function createDueDate(payload) {
    const { data, error } = await db
      .from('supplier_due_dates')
      .insert([payload])
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  async function deleteDueDateRow(id) {
    const { error } = await db
      .from('supplier_due_dates')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  async function uploadReceipt(file, supplierId) {
    const ext = getFileExtension(file.name);
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext ? '.' + ext : ''}`;
    const userPrefix = (currentUser && currentUser.id) ? currentUser.id : 'anon';
    const path = `${userPrefix}/${supplierId}/${safeName}`;

    const { error } = await db.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined,
      });

    if (error) throw error;
    return path;
  }

  async function removeReceipt(path) {
    if (!path) return;
    const { error } = await db.storage.from(STORAGE_BUCKET).remove([path]);
    if (error) {
      // NÃ£o bloqueia a operaÃ§Ã£o principal; apenas loga.
      console.warn('Falha ao remover comprovante do storage:', error);
    }
  }

  async function getReceiptUrl(path) {
    // Bucket privado: cria signed URL
    const { data, error } = await db.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(path, 60 * 60); // 1 hora
    if (error) throw error;
    return data.signedUrl;
  }

  function getFileExtension(name) {
    const n = String(name || '');
    const idx = n.lastIndexOf('.');
    if (idx < 0) return '';
    return n.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
  }

  // -----------------------------
  // RenderizaÃ§Ã£o
  // -----------------------------
  function render() {
    renderSummary();
    renderSuppliers();
    renderAlerts();
    renderSuggestions();
    renderCharts();
  }

  function renderSummary() {
    const total = roundMoney(suppliers.reduce((sum, s) => sum + (Number(s.total) || 0), 0));
    const paid = roundMoney(suppliers.reduce((sum, s) => sum + getSupplierPaid(s), 0));
    const remaining = roundMoney(Math.max(0, total - paid));
    const percent = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
    const percentLabel = total > 0 ? Math.round(percent) : 0;

    els.totalCasamento.textContent = formatBRL(total);
    els.totalPago.textContent = formatBRL(paid);
    els.totalRestante.textContent = formatBRL(remaining);

    const count = suppliers.length;
    els.totalFornecedoresMeta.textContent = count === 1 ? '1 fornecedor cadastrado' : `${count} fornecedores cadastrados`;
    els.percentPagoMeta.textContent = total > 0 ? `${percentLabel}% do total` : 'Nenhum valor lanÃ§ado';
    if (total <= 0) {
      els.restanteMeta.textContent = 'Cadastre fornecedores para comeÃ§ar';
    } else if (remaining <= 0.001) {
      els.restanteMeta.textContent = 'Tudo pago. ParabÃ©ns!';
    } else {
      els.restanteMeta.textContent = `${formatBRL(remaining)} em aberto`;
    }

    els.progressBar.style.width = percent + '%';
    els.progressPercentLabel.textContent = percentLabel + '%';
    els.legendPago.textContent = formatBRL(paid);
    els.legendRestante.textContent = formatBRL(remaining);
    els.progressBar.parentElement.setAttribute('aria-valuenow', String(percentLabel));
  }

  function renderSuppliers() {
    const query = normalizeText(els.searchInput.value);
    const statusFilter = els.filterStatus.value;

    const filtered = suppliers.filter((s) => {
      const matchesQuery = !query
        || normalizeText(s.name).includes(query)
        || normalizeText(s.category).includes(query)
        || normalizeText(s.notes).includes(query);
      const status = getSupplierStatus(s);
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      return matchesQuery && matchesStatus;
    });

    filtered.sort((a, b) => {
      const order = { pendente: 0, parcial: 1, pago: 2 };
      const sa = order[getSupplierStatus(a)] ?? 9;
      const sb = order[getSupplierStatus(b)] ?? 9;
      if (sa !== sb) return sa - sb;
      return (a.name || '').localeCompare((b.name || ''), 'pt-BR');
    });

    els.suppliersTbody.innerHTML = '';

    if (suppliers.length === 0) {
      els.emptyState.classList.remove('hidden');
      els.noResultsState.classList.add('hidden');
      return;
    }

    els.emptyState.classList.add('hidden');

    if (filtered.length === 0) {
      els.noResultsState.classList.remove('hidden');
      return;
    }

    els.noResultsState.classList.add('hidden');

    els.suppliersTbody.innerHTML = filtered.map((s) => {
      const paid = getSupplierPaid(s);
      const remaining = getSupplierRemaining(s);
      const status = getSupplierStatus(s);
      const notesHint = s.notes ? `<span class="supplier-notes-hint" title="${escapeHTML(s.notes)}">${escapeHTML(s.notes)}</span>` : '';
      const paymentsCount = (s.payments || []).length;
      const paymentsLabel = paymentsCount === 1 ? '1 pagamento' : `${paymentsCount} pagamentos`;

      return `
        <tr data-id="${escapeHTML(s.id)}">
          <td>
            <span class="supplier-name">${escapeHTML(s.name)}</span>
            ${notesHint}
          </td>
          <td><span class="category-pill">${escapeHTML(s.category || 'Sem categoria')}</span></td>
          <td class="align-right money">${formatBRL(Number(s.total) || 0)}</td>
          <td class="align-right money paid-text">${formatBRL(paid)}</td>
          <td class="align-right money ${remaining > 0 ? 'remaining-text' : 'money-muted'}">${formatBRL(remaining)}</td>
          <td><span class="badge ${statusBadgeClass(status)}">${statusLabel(status)}</span></td>
          <td class="align-right">
            <div class="actions">
              <button class="icon-btn" data-action="payments" data-id="${escapeHTML(s.id)}" title="Ver pagamentos e comprovantes (${paymentsLabel})" aria-label="Ver pagamentos de ${escapeHTML(s.name)}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2" stroke-linecap="round"/><path d="m9 14 2 2 4-5" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 12v-5a2 2 0 0 0-2-2h-1" stroke-linecap="round"/></svg>
              </button>
              <button class="icon-btn" data-action="edit" data-id="${escapeHTML(s.id)}" title="Editar fornecedor" aria-label="Editar ${escapeHTML(s.name)}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20h4l10.2-10.2a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L4 16v4Z" stroke-linejoin="round"/><path d="m12.5 6.5 3 3" stroke-linecap="round"/></svg>
              </button>
              <button class="icon-btn danger" data-action="delete" data-id="${escapeHTML(s.id)}" title="Excluir fornecedor" aria-label="Excluir ${escapeHTML(s.name)}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 7h14" stroke-linecap="round"/><path d="M9 7V5h6v2M8 7l1 12h6l1-12" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // -----------------------------
  // Alertas / SugestÃµes / GrÃ¡ficos
  // -----------------------------
  function daysUntil(isoDate) {
    const today = new Date(todayISO() + 'T00:00:00');
    const d = new Date(String(isoDate).slice(0, 10) + 'T00:00:00');
    return Math.round((d - today) / 86400000);
  }

  function dueDateStatus(dueDate) {
    const diff = daysUntil(dueDate);
    if (diff < 0) return { key: 'overdue', label: 'Atrasado', diff };
    if (diff === 0) return { key: 'today', label: 'Vence hoje', diff };
    if (diff <= 7) return { key: 'soon', label: `Em ${diff} dia${diff === 1 ? '' : 's'}`, diff };
    return { key: 'ok', label: `Em ${diff} dias`, diff };
  }

  function getAllDueDateAlerts() {
    const items = [];
    suppliers.forEach((s) => {
      (s.dueDates || []).forEach((d) => {
        if (!d.due_date) return;
        const st = dueDateStatus(d.due_date);
        // Mostra atrasados e prÃ³ximos 14 dias
        if (st.diff <= 14) {
          items.push({
            supplierId: s.id,
            supplierName: s.name,
            supplierCategory: s.category,
            dueDateId: d.id,
            dueDate: d.due_date,
            label: d.label || 'Pagamento',
            amount: d.amount,
            status: st,
          });
        }
      });
    });
    items.sort((a, b) => a.status.diff - b.status.diff || (a.supplierName || '').localeCompare(b.supplierName || '', 'pt-BR'));
    return items;
  }

  function renderAlerts() {
    const alerts = getAllDueDateAlerts();
    els.alertsCount.textContent = String(alerts.length);
    if (alerts.length === 0) {
      els.alertsSection.classList.add('hidden');
      els.alertsList.innerHTML = '';
      return;
    }

    els.alertsSection.classList.remove('hidden');
    els.alertsList.innerHTML = alerts.map((a) => {
      const badgeClass = a.status.key === 'overdue' ? 'overdue' : (a.status.key === 'today' ? 'today' : 'soon');
      const itemClass = a.status.key === 'overdue' ? 'overdue' : (a.status.key === 'soon' || a.status.key === 'today' ? 'soon' : '');
      const amountText = (a.amount !== null && a.amount !== undefined && !Number.isNaN(Number(a.amount))) ? ` â€¢ ${formatBRL(Number(a.amount))}` : '';
      const whenText = a.status.key === 'overdue'
        ? `Venceu em ${formatDateBR(a.dueDate)} (${Math.abs(a.status.diff)} dia${Math.abs(a.status.diff) === 1 ? '' : 's'} de atraso)`
        : (a.status.key === 'today' ? `Vence hoje (${formatDateBR(a.dueDate)})` : `Vence em ${formatDateBR(a.dueDate)}`);
      return `
        <div class="alert-item ${itemClass}">
          <div class="alert-main">
            <span class="alert-title">${escapeHTML(a.supplierName)} â€” ${escapeHTML(a.label)}</span>
            <div class="alert-meta">${escapeHTML(whenText)}${escapeHTML(amountText)}${a.supplierCategory ? ` â€¢ ${escapeHTML(a.supplierCategory)}` : ''}</div>
          </div>
          <div class="alert-actions">
            <span class="alert-badge ${badgeClass}">${escapeHTML(a.status.label)}</span>
            <button class="btn btn-secondary btn-sm" data-action="open-supplier-payments" data-id="${escapeHTML(a.supplierId)}">Ver fornecedor</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function getDismissedSuggestions() {
    try {
      const raw = localStorage.getItem(DISMISSED_SUGGESTIONS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function dismissSuggestion(key) {
    const set = getDismissedSuggestions();
    set.add(key);
    localStorage.setItem(DISMISSED_SUGGESTIONS_KEY, JSON.stringify(Array.from(set)));
    renderSuggestions();
  }

  function dismissSuggestionSilent(key) {
    const set = getDismissedSuggestions();
    set.add(key);
    localStorage.setItem(DISMISSED_SUGGESTIONS_KEY, JSON.stringify(Array.from(set)));
  }

  function getSuggestions() {
    const dismissed = getDismissedSuggestions();
    const existing = suppliers.map(s => normalizeText(`${s.category} ${s.name}`)).join(' | ');
    const hasCategory = (keywords) => keywords.some(k => existing.includes(normalizeText(k)));

    const catalog = [
      { key: 'local', category: 'Local', keywords: ['local', 'salÃ£o', 'salao', 'espaco', 'espaÃ§o', 'sitio', 'sÃ­tio', 'chacara', 'chÃ¡cara'], text: 'Que tal cadastrar o local da cerimÃ´nia/recepÃ§Ã£o? Ele costuma ser um dos maiores custos do casamento.' },
      { key: 'buffet', category: 'Buffet', keywords: ['buffet', 'comida', 'jantar', 'almoÃ§o', 'almoco', 'cardapio', 'cardÃ¡pio'], text: 'Notei que nÃ£o hÃ¡ buffet cadastrado. Vale incluir para controlar esse custo.' },
      { key: 'foto', category: 'FotÃ³grafo', keywords: ['foto', 'fotografo', 'fotÃ³grafo', 'fotografia'], text: 'Que tal contratar um fotÃ³grafo? NÃ£o encontrei esse fornecedor na sua lista.' },
      { key: 'video', category: 'Filmagem', keywords: ['film', 'video', 'vÃ­deo', 'videomaker'], text: 'Considere incluir filmagem/vÃ­deo para registrar o casamento.' },
      { key: 'cerimonial', category: 'Cerimonialista', keywords: ['cerimonial', 'assessoria'], text: 'Um cerimonialista/assessor pode ajudar muito no dia. Quer adicionar?' },
      { key: 'musica', category: 'MÃºsica / DJ', keywords: ['musica', 'mÃºsica', 'dj', 'banda', 'som'], text: 'NÃ£o encontrei mÃºsica/DJ na lista. Que tal incluir esse item?' },
      { key: 'decoracao', category: 'DecoraÃ§Ã£o', keywords: ['decor', 'decoraÃ§Ã£o', 'decoracao', 'arranjo'], text: 'A decoraÃ§Ã£o faz diferenÃ§a no orÃ§amento. Considere cadastrar um fornecedor.' },
      { key: 'bolo', category: 'Bolo e doces', keywords: ['bolo', 'doce', 'doces', 'confeitaria'], text: 'Bolo e doces ainda nÃ£o aparecem na lista. Deseja adicionar?' },
      { key: 'convites', category: 'Convites', keywords: ['convite', 'papelaria'], text: 'Convites/papelaria podem entrar no planejamento. Quer cadastrar?' },
      { key: 'traje', category: 'Vestido / Traje', keywords: ['vestido', 'traje', 'terno', 'noiva', 'noivo', 'roupa'], text: 'NÃ£o vi vestido/traje na lista. Ã‰ um item importante para o orÃ§amento.' },
      { key: 'beleza', category: 'Maquiagem e cabelo', keywords: ['maquiagem', 'cabelo', 'make', 'beleza', 'penteado'], text: 'Que tal incluir maquiagem e cabelo no planejamento?' },
      { key: 'mobilia', category: 'MobÃ­lia', keywords: ['mobilia', 'mobÃ­lia', 'mesa', 'cadeira', 'locacao', 'locaÃ§Ã£o de mÃ³veis', 'moveis'], text: 'Que tal contratar uma mobÃ­lia? Identifiquei que nÃ£o tem na sua lista de fornecedores.' },
      { key: 'lembranca', category: 'Lembrancinhas', keywords: ['lembranc', 'lembranÃ§a'], text: 'Lembrancinhas tambÃ©m podem entrar no controle de gastos. Deseja incluir?' },
    ];

    return catalog
      .filter(item => !dismissed.has(item.key) && !hasCategory(item.keywords))
      .slice(0, 4);
  }

  function renderSuggestions() {
    const suggestions = getSuggestions();
    if (suggestions.length === 0) {
      els.suggestionsSection.classList.add('hidden');
      els.suggestionsList.innerHTML = '';
      return;
    }
    els.suggestionsSection.classList.remove('hidden');
    els.suggestionsList.innerHTML = suggestions.map((s) => `
      <div class="suggestion-item">
        <div class="suggestion-main">
          <span class="suggestion-title">${escapeHTML(s.category)}</span>
          <p class="suggestion-text">${escapeHTML(s.text)}</p>
        </div>
        <div class="suggestion-actions">
          <button class="btn btn-primary btn-sm" data-action="accept-suggestion" data-category="${escapeHTML(s.category)}" data-key="${escapeHTML(s.key)}">Adicionar</button>
          <button class="btn btn-secondary btn-sm" data-action="dismiss-suggestion" data-key="${escapeHTML(s.key)}">Ignorar</button>
        </div>
      </div>
    `).join('');
  }

  function destroyChart(chart) {
    if (chart && typeof chart.destroy === 'function') chart.destroy();
    return null;
  }

  function renderCharts() {
    if (typeof Chart === 'undefined') return;

    // Tema escuro para grÃ¡ficos
    Chart.defaults.color = '#D5DCE5';
    Chart.defaults.borderColor = '#364152';
    Chart.defaults.scale.grid = Chart.defaults.scale.grid || {};
    Chart.defaults.scale.grid.color = '#313B48';

    const total = roundMoney(suppliers.reduce((sum, s) => sum + (Number(s.total) || 0), 0));
    const paid = roundMoney(suppliers.reduce((sum, s) => sum + getSupplierPaid(s), 0));
    const remaining = roundMoney(Math.max(0, total - paid));

    // Geral (donut)
    chartGeneral = destroyChart(chartGeneral);
    if (suppliers.length === 0 || total <= 0) {
      els.chartGeneral.style.display = 'none';
      els.chartGeneralEmpty.classList.remove('hidden');
    } else {
      els.chartGeneral.style.display = '';
      els.chartGeneralEmpty.classList.add('hidden');
      chartGeneral = new Chart(els.chartGeneral, {
        type: 'doughnut',
        data: {
          labels: ['Pago', 'Pendente'],
          datasets: [{
            data: [paid, remaining],
            backgroundColor: ['#6EA8FF', '#4A5563'],
            borderColor: ['#5C95EA', '#5B6675'],
            borderWidth: 1,
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom' },
            tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatBRL(ctx.parsed)}` } }
          }
        }
      });
    }

    // Por categoria
    const byCategory = new Map();
    suppliers.forEach((s) => {
      const cat = (s.category || 'Sem categoria').trim();
      const current = byCategory.get(cat) || { category: cat, paid: 0, remaining: 0 };
      current.paid = roundMoney(current.paid + getSupplierPaid(s));
      current.remaining = roundMoney(current.remaining + getSupplierRemaining(s));
      byCategory.set(cat, current);
    });
    const catRows = Array.from(byCategory.values()).sort((a, b) => (b.paid + b.remaining) - (a.paid + a.remaining));

    chartCategory = destroyChart(chartCategory);
    if (catRows.length === 0) {
      els.chartCategory.style.display = 'none';
      els.chartCategoryEmpty.classList.remove('hidden');
    } else {
      els.chartCategory.style.display = '';
      els.chartCategoryEmpty.classList.add('hidden');
      chartCategory = new Chart(els.chartCategory, {
        type: 'bar',
        data: {
          labels: catRows.map(r => r.category),
          datasets: [
            { label: 'Pago', data: catRows.map(r => r.paid), backgroundColor: '#6EA8FF', borderRadius: 6 },
            { label: 'Pendente', data: catRows.map(r => r.remaining), backgroundColor: '#4A5563', borderRadius: 6 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked: true, ticks: { maxRotation: 45, minRotation: 0 } },
            y: { stacked: true, ticks: { callback: (v) => 'R$ ' + Number(v).toLocaleString('pt-BR') } }
          },
          plugins: {
            tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatBRL(ctx.parsed.y)}` } }
          }
        }
      });
    }

    // Por fornecedor
    const supplierRows = suppliers.map(s => ({
      name: s.name || 'Sem nome',
      paid: getSupplierPaid(s),
      remaining: getSupplierRemaining(s)
    })).sort((a, b) => (b.paid + b.remaining) - (a.paid + a.remaining));

    chartSupplier = destroyChart(chartSupplier);
    if (supplierRows.length === 0) {
      els.chartSupplier.style.display = 'none';
      els.chartSupplierEmpty.classList.remove('hidden');
    } else {
      els.chartSupplier.style.display = '';
      els.chartSupplierEmpty.classList.add('hidden');
      // Ajusta altura para muitos fornecedores
      const minHeight = Math.max(320, supplierRows.length * 42);
      els.chartSupplier.parentElement.style.minHeight = minHeight + 'px';
      chartSupplier = new Chart(els.chartSupplier, {
        type: 'bar',
        data: {
          labels: supplierRows.map(r => r.name),
          datasets: [
            { label: 'Pago', data: supplierRows.map(r => r.paid), backgroundColor: '#6EA8FF', borderRadius: 6 },
            { label: 'Pendente', data: supplierRows.map(r => r.remaining), backgroundColor: '#E6DDD3', borderRadius: 6 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked: true, ticks: { callback: (v) => 'R$ ' + Number(v).toLocaleString('pt-BR') } },
            y: { stacked: true }
          },
          plugins: {
            tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatBRL(ctx.parsed.x)}` } }
          }
        }
      });
    }
  }

  // -----------------------------
  // Modais
  // -----------------------------
  function openModal(modalEl) {
    modalEl.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(modalEl) {
    modalEl.classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) {
      document.body.style.overflow = '';
    }
  }
  function closeModalById(id) {
    const modal = $(id);
    if (modal) closeModal(modal);
  }
  function setupModalClosers() {
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModalById(btn.getAttribute('data-close')));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = Array.from(document.querySelectorAll('.modal-overlay.open'));
      const last = open[open.length - 1];
      if (last) closeModal(last);
    });
  }

  // -----------------------------
  // Fornecedor
  // -----------------------------
  function openSupplierModal(supplierId) {
    els.supplierFormError.textContent = '';
    const supplier = supplierId ? suppliers.find((s) => s.id === supplierId) : null;

    if (supplier) {
      els.supplierModalTitle.textContent = 'Editar fornecedor';
      els.supplierSaveBtn.textContent = 'Salvar alteraÃ§Ãµes';
      els.supplierId.value = supplier.id;
      els.supplierName.value = supplier.name;
      els.supplierCategory.value = supplier.category;
      els.supplierTotal.value = formatNumberForInput(supplier.total);
      els.supplierNotes.value = supplier.notes || '';
    } else {
      els.supplierModalTitle.textContent = 'Adicionar fornecedor';
      els.supplierSaveBtn.textContent = 'Salvar fornecedor';
      els.supplierId.value = '';
      els.supplierName.value = '';
      els.supplierCategory.value = '';
      els.supplierTotal.value = '';
      els.supplierNotes.value = '';
    }

    openModal(els.supplierModal);
    setTimeout(() => els.supplierName.focus(), 50);
  }

  async function handleSupplierSubmit(e) {
    e.preventDefault();
    if (!ensureConfigured()) return;
    els.supplierFormError.textContent = '';

    const id = els.supplierId.value.trim();
    const name = els.supplierName.value.trim();
    const category = els.supplierCategory.value.trim();
    const total = parseMoneyInput(els.supplierTotal.value);
    const notes = els.supplierNotes.value.trim();

    if (!name) { els.supplierFormError.textContent = 'Informe o nome do fornecedor.'; els.supplierName.focus(); return; }
    if (!category) { els.supplierFormError.textContent = 'Informe a categoria do fornecedor.'; els.supplierCategory.focus(); return; }
    if (!Number.isFinite(total) || total < 0) { els.supplierFormError.textContent = 'Informe um valor total vÃ¡lido.'; els.supplierTotal.focus(); return; }

    const payload = { name, category, total: roundMoney(total), notes };

    els.supplierSaveBtn.disabled = true;
    els.supplierSaveBtn.textContent = 'Salvando...';
    try {
      if (id) {
        await updateSupplier(id, payload);
        showToast('Fornecedor atualizado com sucesso.', 'success');
      } else {
        await createSupplier(payload);
        showToast('Fornecedor adicionado com sucesso.', 'success');
      }
      closeModal(els.supplierModal);
      await loadAll();
      // Se o modal de pagamentos estava aberto para o mesmo fornecedor, reabre atualizado
      if (id && els.paymentsModal.classList.contains('open') && els.paymentSupplierId.value === id) {
        openPaymentsModal(id);
      }
    } catch (err) {
      console.error(err);
      els.supplierFormError.textContent = 'Erro ao salvar fornecedor. Verifique a conexÃ£o/configuraÃ§Ã£o.';
      showToast('Erro ao salvar fornecedor.', 'error');
    } finally {
      els.supplierSaveBtn.disabled = false;
      els.supplierSaveBtn.textContent = id ? 'Salvar alteraÃ§Ãµes' : 'Salvar fornecedor';
    }
  }

  function deleteSupplier(supplierId) {
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;

    openConfirm({
      title: 'Excluir fornecedor',
      message: `Tem certeza que deseja excluir <strong>${escapeHTML(supplier.name)}</strong>? Todos os pagamentos e comprovantes deste fornecedor tambÃ©m serÃ£o removidos.`,
      confirmLabel: 'Excluir fornecedor',
      onConfirm: async () => {
        els.confirmModalOk.disabled = true;
        els.confirmModalOk.textContent = 'Excluindo...';
        try {
          // Remove comprovantes do storage antes (cascade no banco remove payments)
          const paths = (supplier.payments || []).map(p => p.receipt_path).filter(Boolean);
          for (const path of paths) {
            await removeReceipt(path);
          }
          await deleteSupplierRow(supplierId);
          closeModal(els.confirmModal);
          if (els.paymentSupplierId.value === supplierId) closeModal(els.paymentsModal);
          showToast('Fornecedor excluÃ­do.', 'success');
          await loadAll();
        } catch (err) {
          console.error(err);
          showToast('Erro ao excluir fornecedor.', 'error');
        } finally {
          els.confirmModalOk.disabled = false;
          els.confirmModalOk.textContent = 'Excluir fornecedor';
        }
      },
    });
  }

  // -----------------------------
  // Pagamentos
  // -----------------------------
  function openPaymentsModal(supplierId) {
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;

    els.paymentsModalTitle.textContent = supplier.name;
    els.paymentsModalSubtitle.textContent = supplier.category || 'Fornecedor';

    const paid = getSupplierPaid(supplier);
    const remaining = getSupplierRemaining(supplier);
    els.pmTotal.textContent = formatBRL(supplier.total);
    els.pmPaid.textContent = formatBRL(paid);
    els.pmRemaining.textContent = formatBRL(remaining);

    if (supplier.notes && supplier.notes.trim()) {
      els.pmNotesWrap.classList.remove('hidden');
      els.pmNotes.textContent = supplier.notes;
    } else {
      els.pmNotesWrap.classList.add('hidden');
      els.pmNotes.textContent = '';
    }

    renderPaymentsList(supplier);
    renderDueDatesList(supplier);
    resetPaymentForm();
    resetDueDateForm();
    els.paymentSupplierId.value = supplier.id;

    if (!els.paymentsModal.classList.contains('open')) {
      openModal(els.paymentsModal);
    }
  }

  function renderPaymentsList(supplier) {
    const payments = [...(supplier.payments || [])].sort((a, b) => {
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (da === db) return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      if (!da) return 1;
      if (!db) return -1;
      return db.localeCompare(da);
    });

    els.paymentsCount.textContent = String(payments.length);

    if (payments.length === 0) {
      els.paymentsList.innerHTML = '';
      els.paymentsEmpty.classList.remove('hidden');
      return;
    }

    els.paymentsEmpty.classList.add('hidden');
    els.paymentsList.innerHTML = payments.map((p) => {
      const hasReceipt = !!p.receipt_path;
      const note = p.note ? `<span class="payment-note">${escapeHTML(p.note)}</span>` : '';
      const receiptBtn = hasReceipt
        ? `<button type="button" class="payment-receipt-link" data-action="view-receipt" data-supplier-id="${escapeHTML(supplier.id)}" data-payment-id="${escapeHTML(p.id)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 13h6M9 17h6" stroke-linecap="round"/></svg>
            Ver comprovante${p.receipt_name ? ` (${escapeHTML(truncate(p.receipt_name, 28))})` : ''}
          </button>`
        : '';

      return `
        <div class="payment-item">
          <div class="payment-item-main">
            <div class="payment-date">${escapeHTML(formatDateBR(p.date))}</div>
            <div class="payment-info">
              <span class="payment-amount">${formatBRL(Number(p.amount) || 0)}</span>
              ${note}
              ${receiptBtn}
            </div>
          </div>
          <div class="payment-item-actions">
            <button class="icon-btn danger" data-action="delete-payment" data-supplier-id="${escapeHTML(supplier.id)}" data-payment-id="${escapeHTML(p.id)}" title="Excluir pagamento" aria-label="Excluir pagamento">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 7h14" stroke-linecap="round"/><path d="M9 7V5h6v2M8 7l1 12h6l1-12" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  function resetPaymentForm() {
    els.paymentForm.reset();
    els.paymentDate.value = todayISO();
    els.paymentFormError.textContent = '';
    els.receiptPreview.classList.add('hidden');
    els.receiptPreview.textContent = '';
  }

  function renderDueDatesList(supplier) {
    const list = [...(supplier.dueDates || [])].sort((a, b) => String(a.due_date || '').localeCompare(String(b.due_date || '')));
    els.dueDatesCount.textContent = String(list.length);

    if (list.length === 0) {
      els.dueDatesList.innerHTML = '';
      els.dueDatesEmpty.classList.remove('hidden');
      return;
    }

    els.dueDatesEmpty.classList.add('hidden');
    els.dueDatesList.innerHTML = list.map((d) => {
      const st = dueDateStatus(d.due_date);
      const amount = (d.amount !== null && d.amount !== undefined && !Number.isNaN(Number(d.amount)))
        ? `<span class="due-date-amount">${formatBRL(Number(d.amount))}</span>` : '';
      return `
        <div class="due-date-item">
          <div class="due-date-main">
            <div class="due-date-date">${escapeHTML(formatDateBR(d.due_date))}</div>
            <div class="due-date-info">
              <span class="due-date-label">${escapeHTML(d.label || 'Pagamento')}</span>
              ${amount}
              <span class="due-date-status ${st.key}">${escapeHTML(st.label)}</span>
            </div>
          </div>
          <div class="payment-item-actions">
            <button class="icon-btn danger" data-action="delete-due-date" data-supplier-id="${escapeHTML(supplier.id)}" data-due-date-id="${escapeHTML(d.id)}" title="Excluir data" aria-label="Excluir data">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 7h14" stroke-linecap="round"/><path d="M9 7V5h6v2M8 7l1 12h6l1-12" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  function resetDueDateForm() {
    if (els.dueDateForm) els.dueDateForm.reset();
    if (els.dueDateFormError) els.dueDateFormError.textContent = '';
  }

  async function handleDueDateSubmit(e) {
    e.preventDefault();
    if (!ensureConfigured()) return;
    els.dueDateFormError.textContent = '';

    const supplierId = els.paymentSupplierId.value;
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) { els.dueDateFormError.textContent = 'Fornecedor nÃ£o encontrado.'; return; }

    const dueDate = els.dueDateDate.value;
    const label = els.dueDateLabel.value.trim();
    const amountRaw = els.dueDateAmount.value.trim();
    const amount = amountRaw ? parseMoneyInput(amountRaw) : null;

    if (!dueDate) { els.dueDateFormError.textContent = 'Informe a data do vencimento.'; return; }
    if (amountRaw && (!Number.isFinite(amount) || amount < 0)) {
      els.dueDateFormError.textContent = 'Valor invÃ¡lido.';
      return;
    }

    els.dueDateSubmitBtn.disabled = true;
    els.dueDateSubmitBtn.textContent = 'Salvando...';
    try {
      await createDueDate({
        supplier_id: supplierId,
        due_date: dueDate,
        label: label || 'Pagamento',
        amount: (amountRaw && Number.isFinite(amount)) ? roundMoney(amount) : null,
      });
      showToast('Data de pagamento cadastrada.', 'success');
      await loadAll();
      openPaymentsModal(supplierId);
    } catch (err) {
      console.error(err);
      const msg = (err && err.message) ? err.message : 'Erro ao salvar data.';
      els.dueDateFormError.textContent = 'Erro ao salvar. ' + (msg.includes('supplier_due_dates') ? 'Execute a migraÃ§Ã£o v2 no Supabase (arquivo supabase-migration-v2.sql).' : '');
      showToast('Erro ao salvar data de pagamento.', 'error');
    } finally {
      els.dueDateSubmitBtn.disabled = false;
      els.dueDateSubmitBtn.textContent = 'Adicionar data';
    }
  }

  function deleteDueDate(supplierId, dueDateId) {
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;
    const dd = (supplier.dueDates || []).find((d) => d.id === dueDateId);
    if (!dd) return;

    openConfirm({
      title: 'Excluir data de pagamento',
      message: `Excluir a data <strong>${formatDateBR(dd.due_date)}</strong>${dd.label ? ` (${escapeHTML(dd.label)})` : ''}?`,
      confirmLabel: 'Excluir data',
      onConfirm: async () => {
        els.confirmModalOk.disabled = true;
        els.confirmModalOk.textContent = 'Excluindo...';
        try {
          await deleteDueDateRow(dueDateId);
          closeModal(els.confirmModal);
          showToast('Data removida.', 'success');
          await loadAll();
          openPaymentsModal(supplierId);
        } catch (err) {
          console.error(err);
          showToast('Erro ao excluir data.', 'error');
        } finally {
          els.confirmModalOk.disabled = false;
          els.confirmModalOk.textContent = 'Excluir data';
        }
      }
    });
  }

  async function handlePaymentSubmit(e) {
    e.preventDefault();
    if (!ensureConfigured()) return;
    els.paymentFormError.textContent = '';

    const supplierId = els.paymentSupplierId.value;
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) {
      els.paymentFormError.textContent = 'Fornecedor nÃ£o encontrado.';
      return;
    }

    const date = els.paymentDate.value;
    const amount = parseMoneyInput(els.paymentAmount.value);
    const note = els.paymentNote.value.trim();
    const file = els.paymentReceipt.files && els.paymentReceipt.files[0];

    if (!date) { els.paymentFormError.textContent = 'Informe a data do pagamento.'; return; }
    if (!Number.isFinite(amount) || amount <= 0) {
      els.paymentFormError.textContent = 'Informe um valor de pagamento vÃ¡lido (maior que zero).';
      els.paymentAmount.focus();
      return;
    }

    const maxBytes = 8 * 1024 * 1024; // 8MB
    if (file && file.size > maxBytes) {
      els.paymentFormError.textContent = 'O comprovante Ã© muito grande (mÃ¡ximo 8 MB).';
      return;
    }

    els.paymentSubmitBtn.disabled = true;
    els.paymentSubmitBtn.textContent = 'Salvando...';

    let uploadedPath = '';
    try {
      let receipt_path = null;
      let receipt_name = null;
      let receipt_type = null;

      if (file) {
        uploadedPath = await uploadReceipt(file, supplierId);
        receipt_path = uploadedPath;
        receipt_name = file.name || 'comprovante';
        receipt_type = file.type || '';
      }

      await createPayment({
        supplier_id: supplierId,
        date,
        amount: roundMoney(amount),
        note,
        receipt_path,
        receipt_name,
        receipt_type,
      });

      showToast('Pagamento registrado.', 'success');
      await loadAll();
      openPaymentsModal(supplierId);
    } catch (err) {
      console.error(err);
      // Se o upload foi feito mas o insert falhou, tenta limpar o arquivo Ã³rfÃ£o
      if (uploadedPath) {
        try { await removeReceipt(uploadedPath); } catch (_) {}
      }
      els.paymentFormError.textContent = 'Erro ao salvar pagamento. Verifique a conexÃ£o/configuraÃ§Ã£o.';
      showToast('Erro ao salvar pagamento.', 'error');
    } finally {
      els.paymentSubmitBtn.disabled = false;
      els.paymentSubmitBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg> Adicionar pagamento';
    }
  }

  function deletePayment(supplierId, paymentId) {
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;
    const payment = (supplier.payments || []).find((p) => p.id === paymentId);
    if (!payment) return;

    openConfirm({
      title: 'Excluir pagamento',
      message: `Excluir o pagamento de <strong>${formatBRL(payment.amount)}</strong>${payment.date ? ` (${formatDateBR(payment.date)})` : ''}? Esta aÃ§Ã£o nÃ£o pode ser desfeita.`,
      confirmLabel: 'Excluir pagamento',
      onConfirm: async () => {
        els.confirmModalOk.disabled = true;
        els.confirmModalOk.textContent = 'Excluindo...';
        try {
          await deletePaymentRow(paymentId);
          if (payment.receipt_path) {
            await removeReceipt(payment.receipt_path);
          }
          closeModal(els.confirmModal);
          showToast('Pagamento excluÃ­do.', 'success');
          await loadAll();
          openPaymentsModal(supplierId);
        } catch (err) {
          console.error(err);
          showToast('Erro ao excluir pagamento.', 'error');
        } finally {
          els.confirmModalOk.disabled = false;
          els.confirmModalOk.textContent = 'Excluir pagamento';
        }
      },
    });
  }

  // -----------------------------
  // Comprovante
  // -----------------------------
  async function openReceipt(supplierId, paymentId) {
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;
    const payment = (supplier.payments || []).find((p) => p.id === paymentId);
    if (!payment || !payment.receipt_path) return;

    cleanupReceiptObjectUrl();
    els.receiptModalTitle.textContent = 'Comprovante de pagamento';
    const parts = [supplier.name, formatBRL(payment.amount)];
    if (payment.date) parts.push(formatDateBR(payment.date));
    els.receiptModalSubtitle.textContent = parts.join(' â€¢ ');
    els.receiptViewer.innerHTML = '<div class="receipt-fallback"><div class="spinner"></div><p style="margin-top:12px;">Carregando comprovante...</p></div>';
    els.receiptDownloadBtn.href = '#';
    openModal(els.receiptModal);

    try {
      const url = await getReceiptUrl(payment.receipt_path);
      els.receiptDownloadBtn.href = url;

      const type = (payment.receipt_type || '').toLowerCase();
      const name = (payment.receipt_name || '').toLowerCase();
      const isPdf = type === 'application/pdf' || name.endsWith('.pdf');
      const isImage = type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);

      els.receiptViewer.innerHTML = '';
      if (isImage) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = 'Comprovante de pagamento';
        els.receiptViewer.appendChild(img);
      } else if (isPdf) {
        const iframe = document.createElement('iframe');
        iframe.src = url;
        iframe.title = 'Comprovante em PDF';
        els.receiptViewer.appendChild(iframe);
      } else {
        // Tenta como imagem por padrÃ£o; se nÃ£o, mostra link
        const img = document.createElement('img');
        img.src = url;
        img.alt = 'Comprovante';
        img.onerror = () => {
          els.receiptViewer.innerHTML = `
            <div class="receipt-fallback">
              <p>NÃ£o foi possÃ­vel exibir este arquivo aqui.</p>
              <a class="btn btn-primary" href="${escapeHTML(url)}" target="_blank" rel="noopener">Abrir comprovante</a>
            </div>
          `;
        };
        els.receiptViewer.appendChild(img);
      }
    } catch (err) {
      console.error(err);
      els.receiptViewer.innerHTML = `
        <div class="receipt-fallback">
          <p>NÃ£o foi possÃ­vel carregar o comprovante. Verifique as permissÃµes do Storage/bucket.</p>
        </div>
      `;
      showToast('Erro ao carregar comprovante.', 'error');
    }
  }

  function cleanupReceiptObjectUrl() {
    if (currentReceiptObjectUrl) {
      try { URL.revokeObjectURL(currentReceiptObjectUrl); } catch (_) {}
      currentReceiptObjectUrl = null;
    }
  }

  // -----------------------------
  // ConfirmaÃ§Ã£o
  // -----------------------------
  function openConfirm({ title, message, confirmLabel, onConfirm }) {
    els.confirmModalTitle.textContent = title;
    els.confirmModalMessage.innerHTML = message;
    els.confirmModalOk.textContent = confirmLabel || 'Excluir';
    els.confirmModalOk.disabled = false;
    pendingConfirmAction = onConfirm;
    openModal(els.confirmModal);
  }

  // -----------------------------
  // Eventos
  // -----------------------------
  function bindEvents() {
    // Auth
    els.authTabLogin.addEventListener('click', () => setAuthMode('login'));
    els.authTabSignup.addEventListener('click', () => setAuthMode('signup'));
    els.authForm.addEventListener('submit', handleAuthSubmit);
    els.btnLogout.addEventListener('click', logout);

    els.btnAddSupplier.addEventListener('click', () => openSupplierModal(null));
    els.btnAddSupplierEmpty.addEventListener('click', () => openSupplierModal(null));
    els.supplierForm.addEventListener('submit', handleSupplierSubmit);

    els.suppliersTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      if (action === 'edit') openSupplierModal(id);
      if (action === 'delete') deleteSupplier(id);
      if (action === 'payments') openPaymentsModal(id);
    });

    els.searchInput.addEventListener('input', renderSuppliers);
    els.filterStatus.addEventListener('change', renderSuppliers);

    // Alertas / sugestÃµes
    els.alertsList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="open-supplier-payments"]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      if (id) openPaymentsModal(id);
    });

    els.suggestionsList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const key = btn.getAttribute('data-key');
      const category = btn.getAttribute('data-category');
      if (action === 'dismiss-suggestion' && key) {
        dismissSuggestion(key);
      }
      if (action === 'accept-suggestion') {
        if (key) dismissSuggestionSilent(key);
        renderSuggestions();
        openSupplierModal(null);
        els.supplierCategory.value = category || '';
        setTimeout(() => els.supplierName.focus(), 60);
      }
    });

    els.paymentForm.addEventListener('submit', handlePaymentSubmit);
    els.paymentsList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const supplierId = btn.getAttribute('data-supplier-id');
      const paymentId = btn.getAttribute('data-payment-id');
      if (action === 'delete-payment') deletePayment(supplierId, paymentId);
      if (action === 'view-receipt') openReceipt(supplierId, paymentId);
    });

    // Datas de pagamento (vencimentos)
    els.dueDateForm.addEventListener('submit', handleDueDateSubmit);
    els.dueDatesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="delete-due-date"]');
      if (!btn) return;
      deleteDueDate(btn.getAttribute('data-supplier-id'), btn.getAttribute('data-due-date-id'));
    });
    els.dueDateAmount.addEventListener('blur', () => {
      const n = parseMoneyInput(els.dueDateAmount.value);
      if (Number.isFinite(n) && n >= 0 && els.dueDateAmount.value.trim() !== '') {
        els.dueDateAmount.value = formatNumberForInput(n);
      }
    });

    els.paymentReceipt.addEventListener('change', () => {
      const file = els.paymentReceipt.files && els.paymentReceipt.files[0];
      if (file) {
        const sizeKB = file.size / 1024;
        const sizeLabel = sizeKB >= 1024 ? (sizeKB / 1024).toFixed(2) + ' MB' : Math.round(sizeKB) + ' KB';
        els.receiptPreview.textContent = `Arquivo selecionado: ${file.name} (${sizeLabel})`;
        els.receiptPreview.classList.remove('hidden');
      } else {
        els.receiptPreview.classList.add('hidden');
        els.receiptPreview.textContent = '';
      }
    });

    els.confirmModalOk.addEventListener('click', async () => {
      if (typeof pendingConfirmAction === 'function') {
        const action = pendingConfirmAction;
        // NÃ£o limpa antes para evitar duplo clique; o handler controla.
        await action();
      }
    });

    const confirmObserver = new MutationObserver(() => {
      if (!els.confirmModal.classList.contains('open')) {
        pendingConfirmAction = null;
        els.confirmModalOk.disabled = false;
      }
    });
    confirmObserver.observe(els.confirmModal, { attributes: true, attributeFilter: ['class'] });

    const receiptObserver = new MutationObserver(() => {
      if (!els.receiptModal.classList.contains('open')) {
        cleanupReceiptObjectUrl();
        els.receiptViewer.innerHTML = '';
      }
    });
    receiptObserver.observe(els.receiptModal, { attributes: true, attributeFilter: ['class'] });

    els.supplierTotal.addEventListener('blur', () => {
      const n = parseMoneyInput(els.supplierTotal.value);
      if (Number.isFinite(n) && n >= 0) els.supplierTotal.value = formatNumberForInput(n);
    });
    els.paymentAmount.addEventListener('blur', () => {
      const n = parseMoneyInput(els.paymentAmount.value);
      if (Number.isFinite(n) && n >= 0) els.paymentAmount.value = formatNumberForInput(n);
    });

    els.btnRefresh.addEventListener('click', () => loadAll());

    setupModalClosers();
  }

  // -----------------------------
  // Init
  // -----------------------------
  async function init() {
    bindEvents();
    setAuthMode('login');
    render();

    if (!ensureConfigured()) {
      showAppForUser(null);
      showToast('Configure o Supabase no arquivo config.js para comeÃ§ar.', 'error', 4500);
      return;
    }

    await initAuth();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();


