'use strict';
/* ============================================================
   ADMIN.JS — Portfolio Admin Dashboard Controller
   Auth · CRUD · 1080x1440 Auto-Crop · Reordering · JSON Sync
   ============================================================ */

const escapeHTML = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// ══════════════════════════════════════
// THEME SYNC (shared with index.html)
// ══════════════════════════════════════
const AdminTheme = (() => {
  const root = document.documentElement;
  const KEY  = 'abdelhakim-theme';

  const apply = (theme) => {
    root.setAttribute('data-theme', theme);
    ['authThemeIcon', 'adminThemeIcon'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
    });
    try { localStorage.setItem(KEY, theme); } catch (_) {}
  };

  const toggle = () => apply(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');

  const init = () => {
    let saved;
    try { saved = localStorage.getItem(KEY); } catch (_) {}
    const pref = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    apply(saved || pref);

    ['authThemeBtn', 'adminThemeBtn'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', toggle);
    });
  };

  return { init };
})();

// ══════════════════════════════════════
// AUTH MANAGER (SHA-256 + SessionStorage)
// ══════════════════════════════════════
const AdminAuth = (() => {
  const PASS_HASH_KEY = 'abdelhakim_admin_pass_hash_v1';
  const SESSION_KEY   = 'abdelhakim_admin_authed';
  // SHA-256 of the default admin password (the plain password is not stored in the code)
  const DEFAULT_HASH  = 'a93a417a4c23cbea0d9ef7985cd2d3c8f1b05323bd71f8c28af21a0904188cec';

  // Fallback hash for file:// or non-HTTPS contexts where crypto.subtle may be unavailable
  const fallbackHash = (str) => {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'fb_' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  };

  const hashPassword = async (plain) => {
    if (window.crypto && window.crypto.subtle) {
      const buf = new TextEncoder().encode(plain);
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return fallbackHash(plain);
  };

  const getStoredHash = async () => {
    try {
      const saved = localStorage.getItem(PASS_HASH_KEY);
      if (saved) return saved;
    } catch (_) {}
    return DEFAULT_HASH;
  };

  const hasCustomPassword = () => {
    try { return Boolean(localStorage.getItem(PASS_HASH_KEY)); } catch (_) { return false; }
  };

  const verify = async (plain) => {
    const [expected, actual] = await Promise.all([getStoredHash(), hashPassword(plain)]);
    return expected === actual;
  };

  const changePassword = async (currentPlain, newPlain) => {
    if (!(await verify(currentPlain))) {
      return { ok: false, error: 'كلمة المرور الحالية غير صحيحة.' };
    }
    if (!newPlain || newPlain.length < 6) {
      return { ok: false, error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' };
    }
    const newHash = await hashPassword(newPlain);
    try {
      localStorage.setItem(PASS_HASH_KEY, newHash);
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'تعذر حفظ كلمة المرور.' };
    }
  };

  const isAuthenticated = () => {
    try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch (_) { return false; }
  };

  const setAuthenticated = (val) => {
    try {
      if (val) sessionStorage.setItem(SESSION_KEY, '1');
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  };

  return { verify, changePassword, isAuthenticated, setAuthenticated, hasCustomPassword };
})();

// ══════════════════════════════════════
// DASHBOARD CONTROLLER
// ══════════════════════════════════════
const AdminApp = (() => {
  const authScreen   = document.getElementById('authScreen');
  const dashboardApp = document.getElementById('dashboardApp');
  const toastEl      = document.getElementById('adminToast');

  let projects       = [];
  let activeFilter   = 'all';
  let searchQuery    = '';
  let deleteTargetId = null;
  let lastCoverFile  = null;
  let currentCover   = '';
  let currentGallery = [];
  let dragSrcId      = null;
  let toastTimer     = null;

  const showToast = (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
  };

  // ── Modal Helpers ──
  const openModal = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    if (!document.querySelector('.admin-modal.open')) {
      document.body.style.overflow = '';
    }
  };

  // ── Render Stats ──
  const updateStats = () => {
    const countCat = (id) => projects.filter(p => p.categories.includes(id)).length;
    document.getElementById('statTotal').textContent    = projects.length;
    document.getElementById('statBranding').textContent = countCat('branding');
    document.getElementById('statSocial').textContent   = countCat('social');
    document.getElementById('statUiux').textContent     = countCat('uiux');

    // LocalStorage estimate (~5MB typical limit)
    let bytes = 0;
    try {
      const raw = localStorage.getItem(PortfolioStore.STORAGE_KEY) || '';
      bytes = raw.length * 2;
    } catch (_) {}
    const kb = Math.round(bytes / 1024);
    const pct = Math.min(100, Math.round((bytes / (5 * 1024 * 1024)) * 100));
    document.getElementById('statStorage').textContent = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
    document.getElementById('storageFill').style.width = `${pct}%`;
  };

  // ── Render Filter Pills ──
  const renderFilterPills = () => {
    const container = document.getElementById('adminFilterPills');
    const items = [
      { id: 'all', label: 'الكل' },
      ...PortfolioStore.CATEGORIES.map(c => ({ id: c.id, label: c.labelAr })),
    ];

    container.innerHTML = items.map(item => `
      <button
        type="button"
        class="chip chip-filter${activeFilter === item.id ? ' active' : ''}"
        data-admin-filter="${escapeHTML(item.id)}"
      >
        ${escapeHTML(item.label)}
      </button>
    `).join('');

    container.querySelectorAll('[data-admin-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.adminFilter;
        renderFilterPills();
        renderList();
      });
    });
  };

  // ── Render Projects List ──
  const renderList = () => {
    const listEl = document.getElementById('adminList');
    const q = searchQuery.trim().toLowerCase();

    const filtered = projects.filter(p => {
      const matchesCat = activeFilter === 'all' || p.categories.includes(activeFilter);
      const matchesQuery = !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.eyebrow.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="portfolio-empty">
          <span class="icon" style="font-size:2.25rem; opacity:.5; margin-bottom:8px;">inventory_2</span>
          <p>لا توجد مشاريع مطابقة حالياً. يمكنك إضافة مشروع جديد من الزر بالأعلى.</p>
        </div>
      `;
      return;
    }

    const canReorder = activeFilter === 'all' && !q;

    listEl.innerHTML = filtered.map((proj, i) => {
      const catBadges = proj.categories.map(catId => {
        const meta = PortfolioStore.CATEGORIES.find(c => c.id === catId);
        return `<span class="item-cat-badge">${escapeHTML(meta ? meta.labelAr : catId)}</span>`;
      }).join('');

      const imgCount = proj.images?.length || (proj.cover ? 1 : 0);

      return `
        <article class="admin-item" draggable="${canReorder}" data-item-id="${escapeHTML(proj.id)}">
          <div class="item-order-col">
            <button type="button" class="order-btn" data-move="-1" data-id="${escapeHTML(proj.id)}"
                    title="تحريك للأعلى" aria-label="تحريك للأعلى" ${!canReorder || i === 0 ? 'disabled' : ''}>
              <span class="icon">keyboard_arrow_up</span>
            </button>
            <span class="item-order-num">#${proj.order}</span>
            <button type="button" class="order-btn" data-move="1" data-id="${escapeHTML(proj.id)}"
                    title="تحريك للأسفل" aria-label="تحريك للأسفل" ${!canReorder || i === filtered.length - 1 ? 'disabled' : ''}>
              <span class="icon">keyboard_arrow_down</span>
            </button>
          </div>

          <img src="${escapeHTML(proj.cover)}" alt="${escapeHTML(proj.title)}" class="item-thumb" loading="lazy" />

          <div class="item-body">
            <div class="item-title-row">
              <h3 class="item-title" dir="auto">${escapeHTML(proj.title)}</h3>
              ${catBadges}
            </div>
            <p class="item-desc" dir="auto">${escapeHTML(proj.description)}</p>
            <div class="item-meta">
              <span><span class="icon">aspect_ratio</span> 1080×1440 (3:4)</span>
              <span><span class="icon">photo_library</span> ${imgCount} صور</span>
              ${proj.link ? `<span><span class="icon">link</span> رابط مرفق</span>` : ''}
            </div>
          </div>

          <div class="item-actions">
            <button type="button" class="btn btn-tonal" data-edit="${escapeHTML(proj.id)}">
              <span class="icon">edit</span>
              <span>تعديل</span>
            </button>
            <button type="button" class="btn btn-danger-tonal" data-delete="${escapeHTML(proj.id)}">
              <span class="icon">delete</span>
              <span>حذف</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    // Wire buttons
    listEl.querySelectorAll('[data-move]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = PortfolioStore.move(btn.dataset.id, parseInt(btn.dataset.move, 10));
        if (res.ok) {
          refresh();
          showToast('تم تحديث ترتيب المشروع.');
        }
      });
    });

    listEl.querySelectorAll('[data-edit]').forEach(btn => {
      btn.addEventListener('click', () => openProjectEditor(btn.dataset.edit));
    });

    listEl.querySelectorAll('[data-delete]').forEach(btn => {
      btn.addEventListener('click', () => openDeleteConfirm(btn.dataset.delete));
    });

    // Drag & Drop reordering
    if (canReorder) {
      listEl.querySelectorAll('.admin-item').forEach(row => {
        row.addEventListener('dragstart', () => {
          dragSrcId = row.dataset.itemId;
          row.classList.add('dragging');
        });
        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          listEl.querySelectorAll('.admin-item').forEach(r => r.classList.remove('drag-over'));
        });
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (row.dataset.itemId !== dragSrcId) row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('drag-over');
          const targetId = row.dataset.itemId;
          if (!dragSrcId || dragSrcId === targetId) return;

          const fromIdx = projects.findIndex(p => p.id === dragSrcId);
          const toIdx   = projects.findIndex(p => p.id === targetId);
          if (fromIdx === -1 || toIdx === -1) return;

          const reordered = [...projects];
          const [moved] = reordered.splice(fromIdx, 1);
          reordered.splice(toIdx, 0, moved);
          reordered.forEach((p, idx) => { p.order = idx + 1; });

          const res = PortfolioStore.saveAll(reordered);
          if (res.ok) {
            refresh();
            showToast('تم حفظ الترتيب الجديد.');
          }
        });
      });
    }
  };

  const refresh = () => {
    projects = PortfolioStore.getAll();
    updateStats();
    renderFilterPills();
    renderList();
  };

  // ── Project Editor Modal ──
  const updateCoverPreview = (src) => {
    currentCover = src || '';
    const imgEl = document.getElementById('coverPreviewImg');
    const phEl  = document.getElementById('coverPlaceholder');
    if (currentCover) {
      imgEl.src = currentCover;
      imgEl.hidden = false;
      phEl.hidden = true;
    } else {
      imgEl.removeAttribute('src');
      imgEl.hidden = true;
      phEl.hidden = false;
    }
  };

  const renderCategoryCheckboxes = (selectedIds = ['branding']) => {
    const container = document.getElementById('fieldCategories');
    container.innerHTML = PortfolioStore.CATEGORIES.map(c => {
      const checked = selectedIds.includes(c.id);
      return `
        <label class="cat-check-pill${checked ? ' checked' : ''}">
          <input type="checkbox" value="${escapeHTML(c.id)}" ${checked ? 'checked' : ''} />
          <span class="icon" style="font-size:1rem;">${checked ? 'check_circle' : 'radio_button_unchecked'}</span>
          <span>${escapeHTML(c.labelAr)} (${escapeHTML(c.label)})</span>
        </label>
      `;
    }).join('');

    container.querySelectorAll('.cat-check-pill input').forEach(input => {
      input.addEventListener('change', () => {
        const pill = input.closest('.cat-check-pill');
        pill.classList.toggle('checked', input.checked);
        pill.querySelector('.icon').textContent = input.checked ? 'check_circle' : 'radio_button_unchecked';
      });
    });
  };

  const renderGalleryStrip = () => {
    const strip = document.getElementById('galleryEditStrip');
    if (!currentGallery.length) {
      strip.innerHTML = `<span style="font-size:0.8125rem; color:var(--md-sys-on-surface-variant);">لم تتم إضافة صور إضافية بعد (سيتم عرض صورة الغلاف تلقائياً في المعرض).</span>`;
      return;
    }

    strip.innerHTML = currentGallery.map((im, i) => `
      <div class="gallery-edit-item">
        <img src="${escapeHTML(im.src)}" alt="${escapeHTML(im.alt || 'Gallery image')}" />
        <button type="button" class="gallery-remove-btn" data-remove-gallery="${i}" title="إزالة الصورة" aria-label="إزالة الصورة">
          <span class="icon" style="font-size:0.9rem;">close</span>
        </button>
      </div>
    `).join('');

    strip.querySelectorAll('[data-remove-gallery]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentGallery.splice(parseInt(btn.dataset.removeGallery, 10), 1);
        renderGalleryStrip();
      });
    });
  };

  const openProjectEditor = (projectId = null) => {
    const proj = projectId ? projects.find(p => p.id === projectId) : null;
    lastCoverFile = null;

    document.getElementById('projectModalTitle').textContent = proj ? 'تعديل المشروع' : 'إضافة مشروع جديد';
    document.getElementById('fieldId').value       = proj ? proj.id : '';
    document.getElementById('fieldTitle').value    = proj ? proj.title : '';
    document.getElementById('fieldEyebrow').value  = proj ? proj.eyebrow : '';
    document.getElementById('fieldDesc').value     = proj ? proj.description : '';
    document.getElementById('fieldLink').value     = proj ? (proj.link || '') : '';
    document.getElementById('fieldCoverUrl').value = proj && !proj.cover.startsWith('data:') ? proj.cover : '';
    document.getElementById('coverFileInput').value = '';
    document.getElementById('galleryFilesInput').value = '';
    document.getElementById('projectFormError').classList.remove('show');

    renderCategoryCheckboxes(proj ? proj.categories : ['branding']);
    updateCoverPreview(proj ? proj.cover : '');
    currentGallery = proj ? JSON.parse(JSON.stringify(proj.images || [])) : [];
    renderGalleryStrip();

    openModal('projectModal');
  };

  const processSelectedCoverFile = async () => {
    if (!lastCoverFile) return;
    const focal = document.getElementById('coverFocalSelect').value;
    try {
      const result = await PortfolioStore.processCoverImage(lastCoverFile, {
        width: 1080,
        height: 1440,
        focal,
        quality: 0.86,
      });
      updateCoverPreview(result.dataUrl);
      document.getElementById('fieldCoverUrl').value = '';
      showToast(`تم قص وضبط الغلاف تلقائياً (${result.width}×${result.height})`);
    } catch (err) {
      showToast(err.message || 'تعذر معالجة الصورة.');
    }
  };

  // ── Delete Confirmation ──
  const openDeleteConfirm = (projectId) => {
    const proj = projects.find(p => p.id === projectId);
    if (!proj) return;
    deleteTargetId = projectId;
    document.getElementById('deleteTargetName').textContent = proj.title;
    openModal('deleteModal');
  };

  // ── Social Links Modal ──
  const renderSocialFields = (links) => {
    const container = document.getElementById('socialsFieldsContainer');
    container.innerHTML = PortfolioStore.SOCIAL_PLATFORMS.map(p => `
      <div class="form-group">
        <label for="socialInput_${escapeHTML(p.id)}" class="form-label">${escapeHTML(p.label)}</label>
        <input
          type="url"
          id="socialInput_${escapeHTML(p.id)}"
          data-social-field="${escapeHTML(p.id)}"
          class="form-input"
          dir="ltr"
          value="${escapeHTML(links[p.id] || '')}"
          placeholder="${escapeHTML(p.placeholder)}"
        />
      </div>
    `).join('');
  };

  const openSocialSettings = () => {
    document.getElementById('socialsError').classList.remove('show');
    renderSocialFields(PortfolioStore.getSocialLinks());
    openModal('socialsModal');
  };

  // ── Wire Events ──
  const wireDashboardEvents = () => {
    document.getElementById('btnAddProject').addEventListener('click', () => openProjectEditor(null));
    document.getElementById('btnSocialSettings').addEventListener('click', openSocialSettings);
    document.addEventListener('portfolio:published', () => refresh());
    document.getElementById('btnBackendGuide').addEventListener('click', () => openModal('backendModal'));
    document.getElementById('btnSecurity').addEventListener('click', () => {
      document.getElementById('securityForm').reset();
      document.getElementById('securityError').classList.remove('show');
      openModal('securityModal');
    });

    document.getElementById('btnLogout').addEventListener('click', () => {
      AdminAuth.setAuthenticated(false);
      dashboardApp.hidden = true;
      authScreen.hidden = false;
      document.getElementById('loginPassword').value = '';
    });

    // Search
    document.getElementById('adminSearch').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderList();
    });

    // Cover upload & auto 1080x1440 crop
    document.getElementById('coverFileInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      lastCoverFile = file;
      await processSelectedCoverFile();
    });

    document.getElementById('coverFocalSelect').addEventListener('change', async () => {
      if (lastCoverFile) await processSelectedCoverFile();
    });

    document.getElementById('fieldCoverUrl').addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (val) {
        lastCoverFile = null;
        updateCoverPreview(val);
      }
    });

    // Gallery uploads & URLs
    document.getElementById('galleryFilesInput').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        try {
          const dataUrl = await PortfolioStore.processGalleryImage(file);
          currentGallery.push({
            src: dataUrl,
            alt: document.getElementById('fieldTitle').value.trim() || 'Project gallery image',
          });
        } catch (_) {}
      }
      e.target.value = '';
      renderGalleryStrip();
      if (files.length) showToast(`تمت إضافة ${files.length} صورة للمعرض.`);
    });

    document.getElementById('btnAddGalleryUrl').addEventListener('click', () => {
      const input = document.getElementById('galleryUrlInput');
      const url = input.value.trim();
      if (!url) return;
      currentGallery.push({
        src: url,
        alt: document.getElementById('fieldTitle').value.trim() || 'Project gallery image',
      });
      input.value = '';
      renderGalleryStrip();
    });

    // Save Project Form (Create or Update)
    document.getElementById('projectForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = document.getElementById('projectFormError');
      const showErr = (msg) => { errEl.textContent = msg; errEl.classList.add('show'); };

      const id      = document.getElementById('fieldId').value.trim();
      const title   = document.getElementById('fieldTitle').value.trim();
      const eyebrow = document.getElementById('fieldEyebrow').value.trim();
      const desc    = document.getElementById('fieldDesc').value.trim();
      const link    = document.getElementById('fieldLink').value.trim();
      const cats    = Array.from(document.querySelectorAll('#fieldCategories input:checked')).map(i => i.value);

      if (!title) return showErr('يرجى إدخال عنوان المشروع.');
      if (!cats.length) return showErr('يرجى اختيار قسم واحد على الأقل.');
      if (!currentCover) return showErr('يرجى رفع صورة الغلاف أو إدخال رابطها.');
      if (!desc) return showErr('يرجى إدخال وصف مختصر للمشروع.');
      if (link && !/^https?:\/\//i.test(link)) return showErr('يرجى إدخال رابط يبدأ بـ https:// أو http://.');

      errEl.classList.remove('show');

      // Ensure cover is first in gallery if gallery is empty or cover changed
      const gallery = [...currentGallery];
      if (!gallery.length) {
        gallery.push({ src: currentCover, alt: title });
      } else if (gallery[0].src !== currentCover && !gallery.some(g => g.src === currentCover)) {
        gallery.unshift({ src: currentCover, alt: title });
      }

      const payload = {
        title,
        eyebrow: eyebrow || PortfolioStore.buildDefaultEyebrow(cats),
        categories: cats,
        description: desc,
        cover: currentCover,
        link,
        images: gallery,
      };

      const res = id ? PortfolioStore.update(id, payload) : PortfolioStore.create(payload);
      if (!res.ok) return showErr(res.error);

      closeModal('projectModal');
      refresh();
      showToast(id ? 'تم تحديث بيانات المشروع بنجاح.' : 'تمت إضافة المشروع بنجاح.');
    });

    // Confirm Delete
    document.getElementById('btnConfirmDelete').addEventListener('click', () => {
      if (!deleteTargetId) return;
      const res = PortfolioStore.remove(deleteTargetId);
      deleteTargetId = null;
      closeModal('deleteModal');
      if (res.ok) {
        refresh();
        showToast('تم حذف المشروع.');
      }
    });

    // Social Links Settings
    document.getElementById('socialsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = document.getElementById('socialsError');
      const nextLinks = {};
      let invalidLabel = null;

      document.querySelectorAll('[data-social-field]').forEach(input => {
        const val = input.value.trim();
        if (val && !/^https?:\/\//i.test(val)) {
          invalidLabel = input.previousElementSibling?.textContent || input.dataset.socialField;
        }
        nextLinks[input.dataset.socialField] = val;
      });

      if (invalidLabel) {
        errEl.textContent = `يرجى إدخال رابط صحيح يبدأ بـ https:// لحساب ${invalidLabel}.`;
        errEl.classList.add('show');
        return;
      }

      errEl.classList.remove('show');
      const res = PortfolioStore.saveSocialLinks(nextLinks);
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.classList.add('show');
        return;
      }

      closeModal('socialsModal');
      showToast('تم حفظ روابط التواصل الاجتماعي بنجاح.');
    });

    document.getElementById('btnResetSocials').addEventListener('click', () => {
      const res = PortfolioStore.resetSocialLinks();
      renderSocialFields(res.data);
      document.getElementById('socialsError').classList.remove('show');
      showToast('تمت استعادة روابط التواصل الافتراضية.');
    });

    // Export JSON
    document.getElementById('btnExportJson').addEventListener('click', () => {
      const blob = new Blob([PortfolioStore.exportJSON()], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = 'projects.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('تم تصدير ملف projects.json.');
    });

    // Import JSON
    document.getElementById('inputImportJson').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = PortfolioStore.importJSON(reader.result);
        if (res.ok) {
          refresh();
          showToast('تم استيراد المشاريع بنجاح.');
        } else {
          showToast(res.error || 'فشل استيراد الملف.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Reset Defaults
    document.getElementById('btnResetDefaults').addEventListener('click', () => {
      if (!window.confirm('هل تريد استعادة المشاريع الافتراضية؟ سيتم استبدال التعديلات المحلية الحالية.')) return;
      PortfolioStore.resetToDefaults();
      refresh();
      showToast('تمت استعادة البيانات الافتراضية.');
    });

    // Change Password
    document.getElementById('securityForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('securityError');
      const cur   = document.getElementById('currentPassInput').value;
      const next  = document.getElementById('newPassInput').value;
      const conf  = document.getElementById('confirmPassInput').value;

      if (next !== conf) {
        errEl.textContent = 'تأكيد كلمة المرور غير متطابق.';
        errEl.classList.add('show');
        return;
      }

      const res = await AdminAuth.changePassword(cur, next);
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.classList.add('show');
        return;
      }

      closeModal('securityModal');
      showToast('تم تغيير كلمة المرور بنجاح.');
    });

    // Modal close buttons & Escape key
    document.querySelectorAll('[data-close-modal]').forEach(el => {
      el.addEventListener('click', () => closeModal(el.dataset.closeModal));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.admin-modal.open').forEach(m => closeModal(m.id));
      }
    });
  };

  const enterDashboard = async () => {
    authScreen.hidden = true;
    dashboardApp.hidden = false;
    await PortfolioStore.hydrateFromJsonIfEmpty();
    refresh();
  };

  const init = () => {

    const passInput  = document.getElementById('loginPassword');
    const togglePass = document.getElementById('toggleLoginPass');
    const loginForm  = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');

    togglePass.addEventListener('click', () => {
      const isPass = passInput.type === 'password';
      passInput.type = isPass ? 'text' : 'password';
      togglePass.querySelector('.icon').textContent = isPass ? 'visibility_off' : 'visibility';
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = await AdminAuth.verify(passInput.value);
      if (!ok) {
        loginError.textContent = 'كلمة المرور غير صحيحة. حاول مرة أخرى.';
        loginError.classList.add('show');
        passInput.classList.add('error');
        return;
      }
      loginError.classList.remove('show');
      passInput.classList.remove('error');
      AdminAuth.setAuthenticated(true);
      await enterDashboard();
    });

    wireDashboardEvents();

    if (AdminAuth.isAuthenticated()) {
      enterDashboard();
    }
  };

  return { init };
})();

document.addEventListener('DOMContentLoaded', () => {
  AdminTheme.init();
  AdminApp.init();
});
