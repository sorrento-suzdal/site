(function () {
  'use strict';

  const REPO_OWNER = 'sorrento-suzdal';
  const REPO_NAME = 'site';
  const BRANCH = 'main';
  const CONTENT_PATH = 'content.json';
  const STORAGE_KEY = 'sorrento_admin_pat';
  const API_BASE = 'https://api.github.com';

  const DEFAULT_THEME = {
    '--color-bg': '#efece6',
    '--color-bg-alt': '#e4dfd6',
    '--color-text': '#171416',
    '--color-heading': '#855f3a',
    '--color-accent': '#a07f63',
    '--color-accent-soft': '#ac9f8f',
    '--color-muted': '#b5b1ab',
    '--color-card': '#f8f4ee'
  };

  const THEME_LABELS = [
    { key: '--color-bg', label: 'Основной фон' },
    { key: '--color-bg-alt', label: 'Альтернативный фон секций' },
    { key: '--color-card', label: 'Фон карточек' },
    { key: '--color-heading', label: 'Заголовки и основные кнопки' },
    { key: '--color-text', label: 'Основной текст' },
    { key: '--color-accent', label: 'Акцентный цвет' },
    { key: '--color-accent-soft', label: 'Мягкий акцент' },
    { key: '--color-muted', label: 'Приглушённый текст' }
  ];

  const state = {
    token: null,
    content: null,
    originalJson: '',
    activeSection: 'index',
    dirty: false,
    saving: false,
    // Map<path, { base64: string, previewUrl: string, name: string }>
    pendingUploads: new Map(),
    // Set<path>
    pendingDeletes: new Set()
  };

  // DOM refs
  const els = {
    loginGate: document.getElementById('login-gate'),
    loginForm: document.getElementById('login-form'),
    patInput: document.getElementById('pat-input'),
    loginError: document.getElementById('login-error'),
    loginSubmit: document.getElementById('login-submit'),
    adminApp: document.getElementById('admin-app'),
    statusPill: document.getElementById('connection-status'),
    saveBtn: document.getElementById('save-btn'),
    dirtyBadge: document.getElementById('dirty-badge'),
    pendingSummary: document.getElementById('pending-summary'),
    workspace: document.getElementById('workspace-inner'),
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebar-backdrop'),
    menuToggle: document.getElementById('menu-toggle'),
    sidebarClose: document.getElementById('sidebar-close'),
    tokenBtn: document.getElementById('token-btn'),
    tokenModal: document.getElementById('token-modal'),
    tokenModalInput: document.getElementById('token-modal-input'),
    tokenSaveBtn: document.getElementById('token-save-btn'),
    tokenLogoutBtn: document.getElementById('token-logout-btn'),
    toastContainer: document.getElementById('toast-container')
  };

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    bindGlobalEvents();
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      showApp();
      setStatus('warning', 'Проверка…');
      const ok = await verifyToken(saved);
      if (ok) {
        state.token = saved;
        setStatus('connected', 'GitHub подключён');
        await loadContent();
      } else {
        state.token = null;
        setStatus('error', 'Ошибка токена');
        showLogin('Сохранённый токен не прошёл проверку. Введите действующий токен.');
      }
    } else {
      showLogin();
    }
  }

  function bindGlobalEvents() {
    els.loginForm.addEventListener('submit', handleLoginSubmit);

    els.saveBtn.addEventListener('click', handleSave);

    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const section = btn.getAttribute('data-section');
        if (!section) return;
        state.activeSection = section;
        document.querySelectorAll('.nav-item').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        closeSidebar();
        renderActiveSection();
      });
    });

    // Mobile drawer
    els.menuToggle.addEventListener('click', openSidebar);
    els.sidebarClose.addEventListener('click', closeSidebar);
    els.sidebarBackdrop.addEventListener('click', closeSidebar);

    // Token modal
    els.tokenBtn.addEventListener('click', () => {
      els.tokenModalInput.value = '';
      els.tokenModal.hidden = false;
      setTimeout(() => els.tokenModalInput.focus(), 50);
    });

    els.tokenModal.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        els.tokenModal.hidden = true;
      });
    });

    els.tokenSaveBtn.addEventListener('click', async () => {
      const next = els.tokenModalInput.value.trim();
      if (!next) {
        showToast('Введите токен GitHub', 'warning');
        return;
      }
      els.tokenSaveBtn.disabled = true;
      const ok = await verifyToken(next);
      els.tokenSaveBtn.disabled = false;
      if (ok) {
        localStorage.setItem(STORAGE_KEY, next);
        state.token = next;
        setStatus('connected', 'GitHub подключён');
        els.tokenModal.hidden = true;
        showToast('Токен обновлён', 'success');
      } else {
        showToast('Не удалось проверить токен (нет доступа к репозиторию)', 'error');
      }
    });

    els.tokenLogoutBtn.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      state.token = null;
      els.tokenModal.hidden = true;
      showLogin();
      showToast('Вы вышли из редактора', 'success');
    });

    // Warn on unload if unsaved
    window.addEventListener('beforeunload', (e) => {
      if (state.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  function openSidebar() {
    els.sidebar.classList.add('is-open');
    els.sidebarBackdrop.hidden = false;
    els.menuToggle.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    els.sidebar.classList.remove('is-open');
    els.sidebarBackdrop.hidden = true;
    els.menuToggle.setAttribute('aria-expanded', 'false');
  }

  function showLogin(errorMsg) {
    els.adminApp.hidden = true;
    els.loginGate.hidden = false;
    if (errorMsg) {
      els.loginError.textContent = errorMsg;
      els.loginError.hidden = false;
    } else {
      els.loginError.hidden = true;
    }
  }

  function showApp() {
    els.loginGate.hidden = true;
    els.adminApp.hidden = false;
  }

  function setStatus(kind, text) {
    els.statusPill.className = 'status-pill is-' + kind;
    const label = els.statusPill.querySelector('.status-label');
    if (label) label.textContent = text;
    els.statusPill.title = text;
  }

  function showToast(message, kind) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' toast--' + kind : '');
    el.textContent = message;
    els.toastContainer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 4500);
  }

  function markDirty() {
    state.dirty = true;
    updateDirtyUI();
  }

  function updateDirtyUI() {
    const hasPending =
      state.dirty || state.pendingUploads.size > 0 || state.pendingDeletes.size > 0;
    els.saveBtn.disabled = !hasPending || state.saving;
    els.dirtyBadge.hidden = !hasPending;

    const parts = [];
    if (state.pendingUploads.size > 0) {
      parts.push('Новых/заменённых фото: ' + state.pendingUploads.size);
    }
    if (state.pendingDeletes.size > 0) {
      parts.push('К удалению: ' + state.pendingDeletes.size);
    }
    if (parts.length) {
      els.pendingSummary.textContent = parts.join(' • ');
      els.pendingSummary.hidden = false;
    } else {
      els.pendingSummary.hidden = true;
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const token = els.patInput.value.trim();
    if (!token) {
      els.loginError.textContent = 'Введите Fine-grained Personal Access Token.';
      els.loginError.hidden = false;
      return;
    }
    els.loginError.hidden = true;
    els.loginSubmit.disabled = true;
    els.loginSubmit.textContent = 'Проверка…';

    const ok = await verifyToken(token);
    els.loginSubmit.disabled = false;
    els.loginSubmit.textContent = 'Войти';

    if (!ok) {
      els.loginError.textContent =
        'Не удалось подключиться к репозиторию sorrento-suzdal/site. Проверьте токен и его права.';
      els.loginError.hidden = false;
      return;
    }

    localStorage.setItem(STORAGE_KEY, token);
    state.token = token;
    els.patInput.value = '';
    showApp();
    setStatus('connected', 'GitHub подключён');
    await loadContent();
    showToast('Подключение к GitHub установлено', 'success');
  }

  async function ghRequest(path, options) {
    const headers = Object.assign(
      {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      (options && options.headers) || {}
    );
    if (state.token) {
      headers.Authorization = 'Bearer ' + state.token;
    }
    if (options && options.overrideToken) {
      headers.Authorization = 'Bearer ' + options.overrideToken;
    }
    const fetchOpts = {
      method: (options && options.method) || 'GET',
      headers
    };
    if (options && options.body !== undefined) {
      fetchOpts.body = JSON.stringify(options.body);
      headers['Content-Type'] = 'application/json';
    }
    return fetch(API_BASE + path, fetchOpts);
  }

  async function verifyToken(token) {
    try {
      const res = await ghRequest('/repos/' + REPO_OWNER + '/' + REPO_NAME, {
        overrideToken: token
      });
      return res.ok;
    } catch (err) {
      return false;
    }
  }

  function decodeBase64Utf8(b64) {
    const clean = b64.replace(/\s/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function encodeUtf8Base64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  async function loadContent() {
    els.workspace.innerHTML = '<div class="loading-state">Загрузка content.json…</div>';
    try {
      // Load from GitHub Contents API first so we always edit latest remote state
      const res = await ghRequest(
        '/repos/' + REPO_OWNER + '/' + REPO_NAME + '/contents/' + CONTENT_PATH + '?ref=' + BRANCH
      );
      if (res.ok) {
        const meta = await res.json();
        const text = decodeBase64Utf8(meta.content);
        state.content = JSON.parse(text);
        state.originalJson = JSON.stringify(state.content, null, 2);
      } else {
        // Fallback to local content.json (useful before first push)
        const localRes = await fetch('content.json', { cache: 'no-store' });
        if (!localRes.ok) throw new Error('HTTP ' + localRes.status);
        state.content = await localRes.json();
        state.originalJson = JSON.stringify(state.content, null, 2);
        showToast('Загружена локальная копия content.json', 'warning');
      }
    } catch (err) {
      els.workspace.innerHTML =
        '<div class="loading-state">Не удалось загрузить content.json: ' + escapeHtml(err.message) + '</div>';
      showToast('Ошибка загрузки content.json', 'error');
      return;
    }

    state.dirty = false;
    state.pendingUploads.clear();
    state.pendingDeletes.clear();
    updateDirtyUI();
    renderActiveSection();
  }

  /**
   * Atomic multi-file commit via GitHub Git Data API.
   * Commits content.json plus all queued image uploads and deletions in one commit on `main`.
   */
  async function handleSave() {
    if (!state.token) {
      showToast('Нет токена GitHub', 'error');
      return;
    }
    state.saving = true;
    updateDirtyUI();
    const originalBtnText = els.saveBtn.querySelector('span').textContent;
    els.saveBtn.querySelector('span').textContent = 'Сохранение…';

    try {
      const repoPath = '/repos/' + REPO_OWNER + '/' + REPO_NAME;

      // 1. Get latest ref commit SHA
      const refRes = await ghRequest(repoPath + '/git/ref/heads/' + BRANCH);
      if (!refRes.ok) throw new Error('Не удалось получить ветку ' + BRANCH + ' (' + refRes.status + ')');
      const refData = await refRes.json();
      const baseCommitSha = refData.object.sha;

      // 2. Get base commit tree SHA
      const commitRes = await ghRequest(repoPath + '/git/commits/' + baseCommitSha);
      if (!commitRes.ok) throw new Error('Не удалось получить последний коммит');
      const commitData = await commitRes.json();
      const baseTreeSha = commitData.tree.sha;

      const treeEntries = [];

      // 3. Create blob for updated content.json
      const jsonText = JSON.stringify(state.content, null, 2) + '\n';
      const contentBlobRes = await ghRequest(repoPath + '/git/blobs', {
        method: 'POST',
        body: {
          content: encodeUtf8Base64(jsonText),
          encoding: 'base64'
        }
      });
      if (!contentBlobRes.ok) throw new Error('Ошибка загрузки content.json (' + contentBlobRes.status + ')');
      const contentBlob = await contentBlobRes.json();
      treeEntries.push({
        path: CONTENT_PATH,
        mode: '100644',
        type: 'blob',
        sha: contentBlob.sha
      });

      // 4. Upload all queued images as blobs
      for (const [filePath, upload] of state.pendingUploads.entries()) {
        const blobRes = await ghRequest(repoPath + '/git/blobs', {
          method: 'POST',
          body: {
            content: upload.base64,
            encoding: 'base64'
          }
        });
        if (!blobRes.ok) throw new Error('Ошибка загрузки файла ' + filePath + ' (' + blobRes.status + ')');
        const blobData = await blobRes.json();
        treeEntries.push({
          path: filePath,
          mode: '100644',
          type: 'blob',
          sha: blobData.sha
        });
      }

      // 5. Mark deleted files (sha: null) unless re-uploaded at same path
      for (const delPath of state.pendingDeletes) {
        if (!state.pendingUploads.has(delPath)) {
          treeEntries.push({
            path: delPath,
            mode: '100644',
            type: 'blob',
            sha: null
          });
        }
      }

      // 6. Create new tree
      const treeRes = await ghRequest(repoPath + '/git/trees', {
        method: 'POST',
        body: {
          base_tree: baseTreeSha,
          tree: treeEntries
        }
      });
      if (!treeRes.ok) throw new Error('Ошибка создания дерева изменений (' + treeRes.status + ')');
      const treeData = await treeRes.json();

      // 7. Create commit
      const newCommitRes = await ghRequest(repoPath + '/git/commits', {
        method: 'POST',
        body: {
          message: 'chore(content): update site content via admin panel',
          tree: treeData.sha,
          parents: [baseCommitSha]
        }
      });
      if (!newCommitRes.ok) throw new Error('Ошибка создания коммита (' + newCommitRes.status + ')');
      const newCommit = await newCommitRes.json();

      // 8. Update branch ref
      const updateRefRes = await ghRequest(repoPath + '/git/refs/heads/' + BRANCH, {
        method: 'PATCH',
        body: {
          sha: newCommit.sha,
          force: false
        }
      });
      if (!updateRefRes.ok) throw new Error('Ошибка обновления ветки ' + BRANCH + ' (' + updateRefRes.status + ')');

      state.originalJson = JSON.stringify(state.content, null, 2);
      state.dirty = false;
      state.pendingUploads.clear();
      state.pendingDeletes.clear();
      showToast('Сохранено! Сайт обновится через ~1 минуту', 'success');
      renderActiveSection();
    } catch (err) {
      showToast('Ошибка сохранения: ' + err.message, 'error');
    } finally {
      state.saving = false;
      els.saveBtn.querySelector('span').textContent = originalBtnText;
      updateDirtyUI();
    }
  }

  // Helpers
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolvePreviewUrl(path) {
    if (!path) return '';
    if (state.pendingUploads.has(path)) {
      return state.pendingUploads.get(path).previewUrl;
    }
    return path;
  }

  function sanitizeFilename(name) {
    return name
      .trim()
      .replace(/[\\/:*?"<>|#%]+/g, '_')
      .replace(/\s+/g, '_');
  }

  function readFileAsUpload(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        resolve({ base64, previewUrl: dataUrl, name: sanitizeFilename(file.name) });
      };
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(file);
    });
  }

  function pickImageFiles(multiple, onFiles) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = Boolean(multiple);
    input.addEventListener('change', async () => {
      if (!input.files || !input.files.length) return;
      await onFiles(Array.from(input.files));
    });
    input.click();
  }

  function attachAspectRatioLabel(imgEl, badgeEl) {
    if (!imgEl || !badgeEl) return;
    const update = () => {
      if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
        const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
        const d = gcd(imgEl.naturalWidth, imgEl.naturalHeight);
        const rw = imgEl.naturalWidth / d;
        const rh = imgEl.naturalHeight / d;
        const ratioText =
          rw <= 32 && rh <= 32
            ? rw + ':' + rh
            : (imgEl.naturalWidth / imgEl.naturalHeight).toFixed(2) + ':1';
        badgeEl.textContent = ratioText;
      }
    };
    if (imgEl.complete) update();
    imgEl.addEventListener('load', update);
  }

  function queueReplaceImage(oldPath, folder, file) {
    return readFileAsUpload(file).then((upload) => {
      const newPath = folder.replace(/\/$/, '') + '/' + Date.now() + '_' + upload.name;
      if (oldPath && oldPath !== newPath && !oldPath.startsWith('data:')) {
        if (state.pendingUploads.has(oldPath)) {
          state.pendingUploads.delete(oldPath);
        } else {
          state.pendingDeletes.add(oldPath);
        }
      }
      state.pendingUploads.set(newPath, upload);
      state.pendingDeletes.delete(newPath);
      markDirty();
      return newPath;
    });
  }

  function queueDeleteImage(path) {
    if (!path) return;
    if (state.pendingUploads.has(path)) {
      state.pendingUploads.delete(path);
    } else {
      state.pendingDeletes.add(path);
    }
    markDirty();
  }

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function createField(labelText, value, onInput, opts) {
    const o = opts || {};
    const wrap = makeEl('div', 'field');
    const label = makeEl('label', '', labelText);
    const control = document.createElement(o.multiline ? 'textarea' : 'input');
    if (!o.multiline) control.type = o.type || 'text';
    control.value = value == null ? '' : value;
    if (o.placeholder) control.placeholder = o.placeholder;
    control.addEventListener('input', () => {
      onInput(control.value);
      markDirty();
    });
    wrap.appendChild(label);
    wrap.appendChild(control);
    if (o.hint) {
      const hint = makeEl('p', 'field-hint', o.hint);
      wrap.appendChild(hint);
    }
    return wrap;
  }

  // Rendering router
  function renderActiveSection() {
    if (!state.content) return;
    els.workspace.innerHTML = '';

    switch (state.activeSection) {
      case 'index':
        renderIndexSection();
        break;
      case 'uslugi':
        renderUslugiSection();
        break;
      case 'loshadi':
        renderLoshadiSection();
        break;
      case 'preimuschestva':
        renderPreimuschestvaSection();
        break;
      case 'galereya':
        renderGalereyaSection();
        break;
      case 'theme':
        renderThemeSection();
        break;
    }
  }

  function renderPageHeader(title, desc, actionBtn) {
    const header = makeEl('div', 'page-header');
    const left = makeEl('div');
    left.appendChild(makeEl('h1', 'page-title', title));
    if (desc) left.appendChild(makeEl('p', 'page-desc', desc));
    header.appendChild(left);
    if (actionBtn) header.appendChild(actionBtn);
    els.workspace.appendChild(header);
  }

  // 1. Index Section
  function renderIndexSection() {
    const site = state.content.site;
    const page = state.content.pages.index;
    renderPageHeader('Главная страница', 'Логотип, главный экран, карточки разделов и контакты.');

    // Brand card
    const brandCard = makeEl('section', 'card');
    const bh = makeEl('div', 'card-header');
    bh.appendChild(makeEl('h2', 'card-title', 'Бренд и футер'));
    brandCard.appendChild(bh);
    const bb = makeEl('div', 'card-body');

    const logoRow = makeEl('div', 'single-media-row');
    const logoPreview = makeEl('div', 'single-media-preview single-media-preview--logo');
    const logoImg = document.createElement('img');
    logoImg.src = resolvePreviewUrl(site.logo);
    logoImg.alt = site.logoAlt || '';
    logoPreview.appendChild(logoImg);
    logoRow.appendChild(logoPreview);

    const logoControls = makeEl('div', 'field');
    logoControls.appendChild(makeEl('label', '', 'Логотип'));
    const logoPath = makeEl('div', 'media-path', site.logo);
    const logoReplaceBtn = makeEl('button', 'btn btn-secondary btn-sm', 'Заменить логотип');
    logoReplaceBtn.type = 'button';
    logoReplaceBtn.style.alignSelf = 'flex-start';
    logoReplaceBtn.addEventListener('click', () => {
      pickImageFiles(false, async (files) => {
        site.logo = await queueReplaceImage(site.logo, 'photos', files[0]);
        renderActiveSection();
      });
    });
    logoControls.appendChild(logoPath);
    logoControls.appendChild(logoReplaceBtn);
    logoRow.appendChild(logoControls);
    bb.appendChild(logoRow);

    const brandGrid = makeEl('div', 'grid-2');
    brandGrid.appendChild(createField('Название в шапке', site.name, (v) => (site.name = v)));
    brandGrid.appendChild(createField('Текст в футере', site.footer, (v) => (site.footer = v)));
    bb.appendChild(brandGrid);
    brandCard.appendChild(bb);
    els.workspace.appendChild(brandCard);

    // Hero card
    const heroCard = makeEl('section', 'card');
    const hh = makeEl('div', 'card-header');
    hh.appendChild(makeEl('h2', 'card-title', 'Первый экран (Hero)'));
    heroCard.appendChild(hh);
    const hb = makeEl('div', 'card-body');
    hb.appendChild(createField('Надзаголовок', page.eyebrow, (v) => (page.eyebrow = v)));
    hb.appendChild(createField('Главный заголовок', page.title, (v) => (page.title = v)));
    hb.appendChild(createField('Подзаголовок', page.subtitle, (v) => (page.subtitle = v), { multiline: true }));

    const btnGrid = makeEl('div', 'grid-2');
    btnGrid.appendChild(createField('Текст основной кнопки', page.callButtonText, (v) => (page.callButtonText = v)));
    btnGrid.appendChild(createField('Телефон для кнопки', page.callPhone, (v) => (page.callPhone = v), { type: 'tel' }));
    hb.appendChild(btnGrid);
    hb.appendChild(createField('Текст второй кнопки', page.contactsButtonText, (v) => (page.contactsButtonText = v)));

    // Hero slides manager
    const slidesHeader = makeEl('div', 'card-header');
    slidesHeader.style.padding = '8px 0 0';
    slidesHeader.style.borderBottom = 'none';
    slidesHeader.appendChild(makeEl('label', 'card-title', 'Фотографии главного слайдера'));
    const addHeroBtn = makeEl('button', 'btn btn-secondary btn-sm', 'Добавить фото');
    addHeroBtn.type = 'button';
    addHeroBtn.addEventListener('click', () => {
      pickImageFiles(true, async (files) => {
        if (!Array.isArray(page.heroSlides)) page.heroSlides = [];
        for (const f of files) {
          const path = await queueReplaceImage(null, 'photos', f);
          page.heroSlides.push({ src: path, alt: 'Конные прогулки в Суздале' });
        }
        renderActiveSection();
      });
    });
    slidesHeader.appendChild(addHeroBtn);
    hb.appendChild(slidesHeader);

    hb.appendChild(
      buildMultiMediaGrid(page.heroSlides, 'photos', () => renderActiveSection())
    );
    heroCard.appendChild(hb);
    els.workspace.appendChild(heroCard);

    // Sections overview cards
    const secCard = makeEl('section', 'card');
    const sh = makeEl('div', 'card-header');
    sh.appendChild(makeEl('h2', 'card-title', 'Карточки разделов «На сайте»'));
    secCard.appendChild(sh);
    const sb = makeEl('div', 'card-body');
    const secGrid = makeEl('div', 'grid-2');
    secGrid.appendChild(createField('Надзаголовок', page.sectionsEyebrow, (v) => (page.sectionsEyebrow = v)));
    secGrid.appendChild(createField('Заголовок блока', page.sectionsTitle, (v) => (page.sectionsTitle = v)));
    sb.appendChild(secGrid);

    (page.sections || []).forEach((sec, idx) => {
      const inner = makeEl('div', 'card');
      const ih = makeEl('div', 'card-header');
      ih.appendChild(makeEl('h3', 'card-title', 'Карточка ' + (idx + 1)));
      inner.appendChild(ih);
      const ib = makeEl('div', 'card-body');
      const g = makeEl('div', 'grid-2');
      g.appendChild(createField('Заголовок', sec.title, (v) => (sec.title = v)));
      g.appendChild(createField('Текст кнопки', sec.buttonText, (v) => (sec.buttonText = v)));
      ib.appendChild(g);
      ib.appendChild(createField('Описание', sec.text, (v) => (sec.text = v)));
      ib.appendChild(createField('Ссылка', sec.link, (v) => (sec.link = v)));
      inner.appendChild(ib);
      sb.appendChild(inner);
    });
    secCard.appendChild(sb);
    els.workspace.appendChild(secCard);

    // Contacts card
    const cCard = makeEl('section', 'card');
    const ch = makeEl('div', 'card-header');
    ch.appendChild(makeEl('h2', 'card-title', 'Контакты и адрес'));
    const addContactBtn = makeEl('button', 'btn btn-secondary btn-sm', 'Добавить контакт');
    addContactBtn.type = 'button';
    addContactBtn.addEventListener('click', () => {
      page.contacts.push({
        role: 'Направление',
        name: 'Имя',
        phoneDisplay: '',
        phoneHref: '',
        telegram: '',
        whatsapp: ''
      });
      markDirty();
      renderActiveSection();
    });
    ch.appendChild(addContactBtn);
    cCard.appendChild(ch);

    const cb = makeEl('div', 'card-body');
    const cg = makeEl('div', 'grid-2');
    cg.appendChild(createField('Надзаголовок', page.contactsEyebrow, (v) => (page.contactsEyebrow = v)));
    cg.appendChild(createField('Заголовок блока', page.contactsTitle, (v) => (page.contactsTitle = v)));
    cb.appendChild(cg);
    cb.appendChild(createField('Адрес', page.address, (v) => (page.address = v)));

    (page.contacts || []).forEach((person, idx) => {
      const inner = makeEl('div', 'card');
      const ih = makeEl('div', 'card-header');
      ih.appendChild(makeEl('h3', 'card-title', person.name || 'Контакт ' + (idx + 1)));
      const delBtn = makeEl('button', 'btn btn-danger-ghost btn-sm', 'Удалить');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        page.contacts.splice(idx, 1);
        markDirty();
        renderActiveSection();
      });
      ih.appendChild(delBtn);
      inner.appendChild(ih);

      const ib = makeEl('div', 'card-body');
      const g1 = makeEl('div', 'grid-2');
      g1.appendChild(createField('Направление', person.role, (v) => (person.role = v)));
      g1.appendChild(createField('Имя', person.name, (v) => (person.name = v)));
      ib.appendChild(g1);

      const g2 = makeEl('div', 'grid-2');
      g2.appendChild(createField('Телефон (отображение)', person.phoneDisplay, (v) => (person.phoneDisplay = v)));
      g2.appendChild(createField('Телефон (ссылка tel:)', person.phoneHref, (v) => (person.phoneHref = v)));
      ib.appendChild(g2);

      const g3 = makeEl('div', 'grid-2');
      g3.appendChild(createField('Telegram URL', person.telegram, (v) => (person.telegram = v), { type: 'url' }));
      g3.appendChild(createField('WhatsApp URL', person.whatsapp, (v) => (person.whatsapp = v), { type: 'url' }));
      ib.appendChild(g3);

      inner.appendChild(ib);
      cb.appendChild(inner);
    });
    cCard.appendChild(cb);
    els.workspace.appendChild(cCard);
  }

  // Reusable multi-image grid
  function buildMultiMediaGrid(photosArray, folder, onRerender) {
    const grid = makeEl('div', 'media-grid');
    (photosArray || []).forEach((item, idx) => {
      const src = typeof item === 'string' ? item : item.src;
      const card = makeEl('div', 'media-card');

      const thumb = makeEl('div', 'media-thumb');
      const img = document.createElement('img');
      img.src = resolvePreviewUrl(src);
      img.alt = typeof item === 'string' ? '' : (item.alt || '');
      img.loading = 'lazy';
      thumb.appendChild(img);

      const ratio = makeEl('span', 'ratio-badge', '…');
      thumb.appendChild(ratio);
      attachAspectRatioLabel(img, ratio);

      if (state.pendingUploads.has(src)) {
        thumb.appendChild(makeEl('span', 'media-new-badge', 'Новое'));
      }
      card.appendChild(thumb);

      const info = makeEl('div', 'media-info');
      info.appendChild(makeEl('div', 'media-path', src));

      const actions = makeEl('div', 'media-actions');
      const replaceBtn = makeEl('button', 'btn btn-secondary btn-sm', 'Заменить');
      replaceBtn.type = 'button';
      replaceBtn.addEventListener('click', () => {
        pickImageFiles(false, async (files) => {
          const newPath = await queueReplaceImage(src, folder, files[0]);
          if (typeof item === 'string') {
            photosArray[idx] = newPath;
          } else {
            item.src = newPath;
          }
          onRerender();
        });
      });

      const delBtn = makeEl('button', 'btn btn-danger-ghost btn-sm', 'Удалить');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        queueDeleteImage(src);
        photosArray.splice(idx, 1);
        onRerender();
      });

      actions.appendChild(replaceBtn);
      actions.appendChild(delBtn);
      info.appendChild(actions);
      card.appendChild(info);
      grid.appendChild(card);
    });
    return grid;
  }

  // 2. Uslugi Section
  function renderUslugiSection() {
    const page = state.content.pages.uslugi;
    const addBtn = makeEl('button', 'btn btn-primary', 'Добавить услугу');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      page.items.push({
        title: 'Новая услуга',
        description: '',
        photos: [],
        meta: [{ label: 'Стоимость', value: '' }]
      });
      markDirty();
      renderActiveSection();
    });

    renderPageHeader('Услуги', 'Редактирование списка услуг, характеристик и фотографий.', addBtn);

    const headCard = makeEl('section', 'card');
    const hb = makeEl('div', 'card-body');
    const hg = makeEl('div', 'grid-2');
    hg.appendChild(createField('Надзаголовок страницы', page.eyebrow, (v) => (page.eyebrow = v)));
    hg.appendChild(createField('Заголовок страницы', page.title, (v) => (page.title = v)));
    hb.appendChild(hg);
    headCard.appendChild(hb);
    els.workspace.appendChild(headCard);

    page.items.forEach((item, idx) => {
      const card = makeEl('section', 'card');
      const ch = makeEl('div', 'card-header');
      ch.appendChild(makeEl('h2', 'card-title', item.title || 'Услуга ' + (idx + 1)));

      const actions = makeEl('div', 'card-actions');
      const upBtn = makeEl('button', 'icon-btn', '↑');
      upBtn.type = 'button';
      upBtn.title = 'Выше';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        const tmp = page.items[idx - 1];
        page.items[idx - 1] = page.items[idx];
        page.items[idx] = tmp;
        markDirty();
        renderActiveSection();
      });

      const downBtn = makeEl('button', 'icon-btn', '↓');
      downBtn.type = 'button';
      downBtn.title = 'Ниже';
      downBtn.disabled = idx === page.items.length - 1;
      downBtn.addEventListener('click', () => {
        const tmp = page.items[idx + 1];
        page.items[idx + 1] = page.items[idx];
        page.items[idx] = tmp;
        markDirty();
        renderActiveSection();
      });

      const delBtn = makeEl('button', 'btn btn-danger-ghost btn-sm', 'Удалить');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        page.items.splice(idx, 1);
        markDirty();
        renderActiveSection();
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(delBtn);
      ch.appendChild(actions);
      card.appendChild(ch);

      const cb = makeEl('div', 'card-body');
      cb.appendChild(createField('Название', item.title, (v) => (item.title = v)));
      cb.appendChild(createField('Описание', item.description, (v) => (item.description = v), { multiline: true }));

      // Meta rows
      const metaHeader = makeEl('div', 'card-header');
      metaHeader.style.padding = '8px 0 0';
      metaHeader.style.borderBottom = 'none';
      metaHeader.appendChild(makeEl('label', 'card-title', 'Параметры (цена, вместимость и т. д.)'));
      const addMetaBtn = makeEl('button', 'btn btn-secondary btn-sm', '+ Параметр');
      addMetaBtn.type = 'button';
      addMetaBtn.addEventListener('click', () => {
        if (!Array.isArray(item.meta)) item.meta = [];
        item.meta.push({ label: '', value: '' });
        markDirty();
        renderActiveSection();
      });
      metaHeader.appendChild(addMetaBtn);
      cb.appendChild(metaHeader);

      const metaRows = makeEl('div', 'meta-rows');
      (item.meta || []).forEach((m, mi) => {
        const row = makeEl('div', 'meta-row');
        const k = document.createElement('input');
        k.type = 'text';
        k.placeholder = 'Название';
        k.value = m.label || '';
        k.addEventListener('input', () => {
          m.label = k.value;
          markDirty();
        });
        const v = document.createElement('input');
        v.type = 'text';
        v.placeholder = 'Значение';
        v.value = m.value || '';
        v.addEventListener('input', () => {
          m.value = v.value;
          markDirty();
        });
        const rm = makeEl('button', 'icon-btn', '×');
        rm.type = 'button';
        rm.title = 'Удалить параметр';
        rm.addEventListener('click', () => {
          item.meta.splice(mi, 1);
          markDirty();
          renderActiveSection();
        });
        row.appendChild(k);
        row.appendChild(v);
        row.appendChild(rm);
        metaRows.appendChild(row);
      });
      cb.appendChild(metaRows);

      // Photos
      const pHeader = makeEl('div', 'card-header');
      pHeader.style.padding = '8px 0 0';
      pHeader.style.borderBottom = 'none';
      pHeader.appendChild(makeEl('label', 'card-title', 'Фотографии услуги'));
      const addPhotoBtn = makeEl('button', 'btn btn-secondary btn-sm', 'Добавить фото');
      addPhotoBtn.type = 'button';
      addPhotoBtn.addEventListener('click', () => {
        pickImageFiles(true, async (files) => {
          if (!Array.isArray(item.photos)) item.photos = [];
          for (const f of files) {
            const path = await queueReplaceImage(null, 'photos/вкладки', f);
            item.photos.push({ src: path, alt: item.title });
          }
          renderActiveSection();
        });
      });
      pHeader.appendChild(addPhotoBtn);
      cb.appendChild(pHeader);
      cb.appendChild(buildMultiMediaGrid(item.photos, 'photos/вкладки', () => renderActiveSection()));

      card.appendChild(cb);
      els.workspace.appendChild(card);
    });
  }

  // 3. Loshadi Section
  function renderLoshadiSection() {
    const page = state.content.pages.loshadi;
    const addBtn = makeEl('button', 'btn btn-primary', 'Добавить лошадь');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      page.items.push({
        name: 'Новая лошадь',
        meta: '',
        description: '',
        photos: []
      });
      markDirty();
      renderActiveSection();
    });

    renderPageHeader('Лошади', 'Карточки лошадей, описания и фотографии.', addBtn);

    const headCard = makeEl('section', 'card');
    const hb = makeEl('div', 'card-body');
    const hg = makeEl('div', 'grid-2');
    hg.appendChild(createField('Надзаголовок страницы', page.eyebrow, (v) => (page.eyebrow = v)));
    hg.appendChild(createField('Заголовок страницы', page.title, (v) => (page.title = v)));
    hb.appendChild(hg);
    headCard.appendChild(hb);
    els.workspace.appendChild(headCard);

    page.items.forEach((item, idx) => {
      const card = makeEl('section', 'card');
      const ch = makeEl('div', 'card-header');
      ch.appendChild(makeEl('h2', 'card-title', item.name || 'Лошадь ' + (idx + 1)));

      const actions = makeEl('div', 'card-actions');
      const upBtn = makeEl('button', 'icon-btn', '↑');
      upBtn.type = 'button';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        const tmp = page.items[idx - 1];
        page.items[idx - 1] = page.items[idx];
        page.items[idx] = tmp;
        markDirty();
        renderActiveSection();
      });

      const downBtn = makeEl('button', 'icon-btn', '↓');
      downBtn.type = 'button';
      downBtn.disabled = idx === page.items.length - 1;
      downBtn.addEventListener('click', () => {
        const tmp = page.items[idx + 1];
        page.items[idx + 1] = page.items[idx];
        page.items[idx] = tmp;
        markDirty();
        renderActiveSection();
      });

      const delBtn = makeEl('button', 'btn btn-danger-ghost btn-sm', 'Удалить');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        page.items.splice(idx, 1);
        markDirty();
        renderActiveSection();
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(delBtn);
      ch.appendChild(actions);
      card.appendChild(ch);

      const cb = makeEl('div', 'card-body');
      const g = makeEl('div', 'grid-2');
      g.appendChild(createField('Кличка', item.name, (v) => (item.name = v)));
      g.appendChild(createField('Порода / год рождения', item.meta, (v) => (item.meta = v)));
      cb.appendChild(g);
      cb.appendChild(createField('Описание', item.description, (v) => (item.description = v), { multiline: true }));

      const pHeader = makeEl('div', 'card-header');
      pHeader.style.padding = '8px 0 0';
      pHeader.style.borderBottom = 'none';
      pHeader.appendChild(makeEl('label', 'card-title', 'Фотографии'));
      const addPhotoBtn = makeEl('button', 'btn btn-secondary btn-sm', 'Добавить фото');
      addPhotoBtn.type = 'button';
      addPhotoBtn.addEventListener('click', () => {
        pickImageFiles(true, async (files) => {
          if (!Array.isArray(item.photos)) item.photos = [];
          for (const f of files) {
            const path = await queueReplaceImage(null, 'photos/кони', f);
            item.photos.push({ src: path, alt: item.name });
          }
          renderActiveSection();
        });
      });
      pHeader.appendChild(addPhotoBtn);
      cb.appendChild(pHeader);
      cb.appendChild(buildMultiMediaGrid(item.photos, 'photos/кони', () => renderActiveSection()));

      card.appendChild(cb);
      els.workspace.appendChild(card);
    });
  }

  // 4. Preimuschestva Section
  function renderPreimuschestvaSection() {
    const page = state.content.pages.preimuschestva;
    const addBtn = makeEl('button', 'btn btn-primary', 'Добавить преимущество');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      page.items.push({
        title: 'Новое преимущество',
        description: '',
        image: '',
        alt: ''
      });
      markDirty();
      renderActiveSection();
    });

    renderPageHeader('Преимущества', 'Блоки страницы «Наши преимущества».', addBtn);

    const headCard = makeEl('section', 'card');
    const hb = makeEl('div', 'card-body');
    const hg = makeEl('div', 'grid-2');
    hg.appendChild(createField('Надзаголовок страницы', page.eyebrow, (v) => (page.eyebrow = v)));
    hg.appendChild(createField('Заголовок страницы', page.title, (v) => (page.title = v)));
    hb.appendChild(hg);
    headCard.appendChild(hb);
    els.workspace.appendChild(headCard);

    page.items.forEach((item, idx) => {
      const card = makeEl('section', 'card');
      const ch = makeEl('div', 'card-header');
      ch.appendChild(makeEl('h2', 'card-title', item.title || 'Преимущество ' + (idx + 1)));

      const delBtn = makeEl('button', 'btn btn-danger-ghost btn-sm', 'Удалить');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        page.items.splice(idx, 1);
        markDirty();
        renderActiveSection();
      });
      ch.appendChild(delBtn);
      card.appendChild(ch);

      const cb = makeEl('div', 'card-body');
      const row = makeEl('div', 'single-media-row');

      const preview = makeEl('div', 'single-media-preview');
      if (item.image) {
        const img = document.createElement('img');
        img.src = resolvePreviewUrl(item.image);
        img.alt = item.alt || item.title || '';
        preview.appendChild(img);
        const ratio = makeEl('span', 'ratio-badge', '…');
        preview.appendChild(ratio);
        attachAspectRatioLabel(img, ratio);
      }
      row.appendChild(preview);

      const fields = makeEl('div', 'section-stack');
      fields.appendChild(createField('Заголовок', item.title, (v) => (item.title = v)));
      fields.appendChild(createField('Описание', item.description, (v) => (item.description = v), { multiline: true }));
      const pathEl = makeEl('div', 'media-path', item.image || 'Изображение не выбрано');
      const replaceBtn = makeEl('button', 'btn btn-secondary btn-sm', item.image ? 'Заменить фото' : 'Загрузить фото');
      replaceBtn.type = 'button';
      replaceBtn.style.alignSelf = 'flex-start';
      replaceBtn.addEventListener('click', () => {
        pickImageFiles(false, async (files) => {
          item.image = await queueReplaceImage(item.image, 'photos/вкладки', files[0]);
          item.alt = item.title;
          renderActiveSection();
        });
      });
      fields.appendChild(pathEl);
      fields.appendChild(replaceBtn);
      row.appendChild(fields);

      cb.appendChild(row);
      card.appendChild(cb);
      els.workspace.appendChild(card);
    });
  }

  // 5. Galereya Section
  function renderGalereyaSection() {
    const page = state.content.pages.galereya;
    const addBtn = makeEl('button', 'btn btn-primary', 'Добавить фото');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      pickImageFiles(true, async (files) => {
        for (const f of files) {
          const newPath = await queueReplaceImage(null, 'photos/галерея', f);
          page.photos.push(newPath);
        }
        renderActiveSection();
      });
    });

    renderPageHeader(
      'Галерея',
      'Всего фотографий: ' + (page.photos || []).length + '. Новые и удалённые фото применяются после сохранения.',
      addBtn
    );

    const headCard = makeEl('section', 'card');
    const hb = makeEl('div', 'card-body');
    const hg = makeEl('div', 'grid-2');
    hg.appendChild(createField('Надзаголовок страницы', page.eyebrow, (v) => (page.eyebrow = v)));
    hg.appendChild(createField('Заголовок страницы', page.title, (v) => (page.title = v)));
    hb.appendChild(hg);
    headCard.appendChild(hb);
    els.workspace.appendChild(headCard);

    const gridCard = makeEl('section', 'card');
    const gb = makeEl('div', 'card-body');
    gb.appendChild(buildMultiMediaGrid(page.photos, 'photos/галерея', () => renderActiveSection()));
    gridCard.appendChild(gb);
    els.workspace.appendChild(gridCard);
  }

  // 6. Theme & Colors Section
  function renderThemeSection() {
    const theme = state.content.theme;
    const resetBtn = makeEl('button', 'btn btn-secondary', 'Сбросить цвета');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      Object.assign(theme, DEFAULT_THEME);
      markDirty();
      renderActiveSection();
      showToast('Цвета сброшены к исходным', 'success');
    });

    renderPageHeader('Цвета и оформление', 'Палитра сайта в HEX-формате с живым предпросмотром.', resetBtn);

    const layout = makeEl('div', 'theme-layout');

    // Left: color controls
    const controlsCard = makeEl('section', 'card');
    const ch = makeEl('div', 'card-header');
    ch.appendChild(makeEl('h2', 'card-title', 'Цветовые токены'));
    controlsCard.appendChild(ch);

    const list = makeEl('div', 'card-body color-list');
    const previewEls = {};

    const updatePreview = () => {
      if (!previewEls.stage) return;
      previewEls.stage.style.backgroundColor = theme['--color-bg'];
      previewEls.alt.style.backgroundColor = theme['--color-bg-alt'];
      previewEls.card.style.backgroundColor = theme['--color-card'];
      previewEls.eyebrow.style.color = theme['--color-muted'];
      previewEls.heading.style.color = theme['--color-heading'];
      previewEls.text.style.color = theme['--color-text'];
      previewEls.btn.style.backgroundColor = theme['--color-heading'];
      previewEls.pill.style.color = theme['--color-accent'];
      previewEls.pill.style.borderColor = theme['--color-accent-soft'];
    };

    THEME_LABELS.forEach(({ key, label }) => {
      const current = theme[key] || DEFAULT_THEME[key] || '#000000';
      const row = makeEl('div', 'color-row');

      const meta = makeEl('div');
      meta.appendChild(makeEl('div', 'color-label-title', label));
      meta.appendChild(makeEl('div', 'color-label-var', key));
      row.appendChild(meta);

      const controls = makeEl('div', 'color-controls');
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.className = 'color-swatch';
      picker.value = /^#[0-9a-fA-F]{6}$/.test(current) ? current : '#000000';
      picker.setAttribute('aria-label', label);

      const hex = document.createElement('input');
      hex.type = 'text';
      hex.className = 'color-hex';
      hex.value = current;
      hex.spellcheck = false;
      hex.setAttribute('aria-label', label + ' HEX');

      picker.addEventListener('input', () => {
        theme[key] = picker.value;
        hex.value = picker.value;
        markDirty();
        updatePreview();
      });

      hex.addEventListener('input', () => {
        const val = hex.value.trim();
        theme[key] = val;
        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
          picker.value = val;
        }
        markDirty();
        updatePreview();
      });

      controls.appendChild(picker);
      controls.appendChild(hex);
      row.appendChild(controls);
      list.appendChild(row);
    });

    controlsCard.appendChild(list);
    layout.appendChild(controlsCard);

    // Right: universal live preview card
    const previewWrap = makeEl('div', 'preview-sticky');
    const previewCardWrap = makeEl('section', 'card');
    const ph = makeEl('div', 'card-header');
    ph.appendChild(makeEl('h2', 'card-title', 'Предпросмотр палитры'));
    previewCardWrap.appendChild(ph);

    const pb = makeEl('div', 'card-body');
    const stage = makeEl('div', 'preview-stage');
    const alt = makeEl('div', 'preview-alt-band');
    const card = makeEl('div', 'preview-card');
    const eyebrow = makeEl('div', 'preview-eyebrow', 'Суздаль • Конный двор');
    const heading = makeEl('h3', 'preview-heading', 'Прогулки в санях и верхом');
    const text = makeEl(
      'p',
      'preview-text',
      'Так будут выглядеть фон страницы, карточка, заголовки, основной текст и кнопка с вашими цветами.'
    );
    const actions = makeEl('div', 'preview-actions');
    const btn = makeEl('span', 'preview-btn', 'Позвонить');
    const pill = makeEl('span', 'preview-pill', 'Акцент');

    actions.appendChild(btn);
    actions.appendChild(pill);
    card.appendChild(eyebrow);
    card.appendChild(heading);
    card.appendChild(text);
    card.appendChild(actions);
    alt.appendChild(card);
    stage.appendChild(alt);
    pb.appendChild(stage);
    previewCardWrap.appendChild(pb);
    previewWrap.appendChild(previewCardWrap);
    layout.appendChild(previewWrap);

    previewEls.stage = stage;
    previewEls.alt = alt;
    previewEls.card = card;
    previewEls.eyebrow = eyebrow;
    previewEls.heading = heading;
    previewEls.text = text;
    previewEls.btn = btn;
    previewEls.pill = pill;
    updatePreview();

    els.workspace.appendChild(layout);
  }
})();
