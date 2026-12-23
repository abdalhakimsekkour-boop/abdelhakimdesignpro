'use strict';
/* ============================================================
   DASHBOARD.JS — Portfolio dashboard (login, projects, images)
   Uses PortfolioStore for data and AdminGitHub (github-publish.js)
   for publishing to GitHub.
   ============================================================ */

const Dashboard = (() => {
  // SHA-256 of the dashboard password (the plain password is not stored here)
  const PASS_HASH = 'a93a417a4c23cbea0d9ef7985cd2d3c8f1b05323bd71f8c28af21a0904188cec';
  const AUTH_KEY  = 'pf_dashboard_authed';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  let editingId = null;   // null = new project
  let gallery = [];       // [{ src, alt }]
  let cover = '';         // src of the cover image

  // ── Helpers ──
  const toast = (msg) => {
    const el = $('adminToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 3000);
  };

  const openModal = (id) => {
    $(id).classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = (id) => {
    $(id).classList.remove('open');
    if (!document.querySelector('.admin-modal.open')) document.body.style.overflow = '';
  };

  const sha256 = async (text) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  // ── Login / session ──
  const showApp = () => {
    $('authScreen').hidden = true;
    $('dashboardApp').hidden = false;
    render();
  };

  const showLogin = () => {
    $('dashboardApp').hidden = true;
    $('authScreen').hidden = false;
  };

  const isAuthed = () => {
    try { return sessionStorage.getItem(AUTH_KEY) === '1'; } catch (_) { return false; }
  };

  // ── Project list ──
  const render = () => {
    const projects = PortfolioStore.getAll();
    const imageTotal = projects.reduce((n, p) => n + (p.images || []).length, 0);
    $('statTotal').textContent = projects.length;
    $('statImages').textContent = imageTotal;

    const list = $('adminList');
    if (!projects.length) {
      list.innerHTML = '<div class="item-empty">لا توجد مشاريع بعد. اضغط "إضافة مشروع".</div>';
      return;
    }

    list.innerHTML = projects.map((p, i) => {
      const badges = (p.categories || []).map((id) => {
        const meta = PortfolioStore.CATEGORIES.find((c) => c.id === id);
        return `<span class="item-cat-badge">${esc(meta ? meta.labelAr : id)}</span>`;
      }).join('');
      const count = (p.images || []).length;
      return `
        <article class="admin-item" data-item-id="${esc(p.id)}">
          <div class="item-order-col">
            <button type="button" class="order-btn" data-move="-1" data-id="${esc(p.id)}" title="تحريك للأعلى" aria-label="تحريك للأعلى" ${i === 0 ? 'disabled' : ''}>
              <span class="icon">keyboard_arrow_up</span>
            </button>
            <span class="item-order-num">#${i + 1}</span>
            <button type="button" class="order-btn" data-move="1" data-id="${esc(p.id)}" title="تحريك للأسفل" aria-label="تحريك للأسفل" ${i === projects.length - 1 ? 'disabled' : ''}>
              <span class="icon">keyboard_arrow_down</span>
            </button>
          </div>

          <img src="${esc(p.cover)}" alt="${esc(p.title)}" class="item-thumb" loading="lazy" />

          <div class="item-body">
            <div class="item-title-row">
              <h3 class="item-title" dir="auto">${esc(p.title)}</h3>
              ${badges}
            </div>
            <p class="item-desc" dir="auto">${esc(p.description)}</p>
            <div class="item-meta">
              <span><span class="icon">photo_library</span> ${count} صور</span>
              ${p.link ? '<span><span class="icon">link</span> رابط مرفق</span>' : ''}
            </div>
          </div>

          <div class="item-actions">
            <button type="button" class="btn btn-tonal" data-edit="${esc(p.id)}">
              <span class="icon">edit</span>
              <span>تعديل الصور</span>
            </button>
            <button type="button" class="btn btn-danger-tonal" data-delete="${esc(p.id)}">
              <span class="icon">delete</span>
              <span>حذف</span>
            </button>
          </div>
        </article>`;
    }).join('');
  };

  // ── Editor ──
  const renderCategories = (selected) => {
    $('fCats').innerHTML = PortfolioStore.CATEGORIES.map((c) => {
      const checked = selected.includes(c.id);
      return `
        <label class="cat-check-pill${checked ? ' checked' : ''}">
          <input type="checkbox" value="${esc(c.id)}" ${checked ? 'checked' : ''} />
          <span class="icon" style="font-size:1rem;">${checked ? 'check_circle' : 'radio_button_unchecked'}</span>
          <span>${esc(c.labelAr)} (${esc(c.label)})</span>
        </label>`;
    }).join('');
  };

  const renderGallery = () => {
    const box = $('gallery');
    if (!gallery.length) {
      box.innerHTML = '<p style="color:var(--md-sys-on-surface-variant); font-size:.875rem;">لا توجد صور بعد. ارفع صورة أو أضف مساراً.</p>';
      return;
    }
    box.innerHTML = gallery.map((im, i) => {
      const isCover = im.src === cover;
      return `
        <div class="gallery-edit-item" style="${isCover ? 'outline:2px solid var(--md-sys-primary);' : ''}">
          <img src="${esc(im.src)}" alt="${esc(im.alt || '')}" />
          <div class="gallery-tools">
            ${isCover
              ? '<span class="cover-badge">الغلاف</span>'
              : `<button type="button" class="btn btn-tonal" data-g="cover" data-i="${i}">تعيين كغلاف</button>`}
            <button type="button" class="btn btn-tonal" data-g="left" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="تحريك لليسار">◀</button>
            <button type="button" class="btn btn-tonal" data-g="right" data-i="${i}" ${i === gallery.length - 1 ? 'disabled' : ''} title="تحريك لليمين">▶</button>
            <button type="button" class="btn btn-danger-tonal" data-g="remove" data-i="${i}">حذف</button>
          </div>
        </div>`;
    }).join('');
  };

  const openEditor = (id = null) => {
    editingId = id;
    const p = id ? PortfolioStore.getById(id) : null;
    $('projectModalTitle').textContent = p ? 'تعديل المشروع' : 'إضافة مشروع جديد';
    $('fTitle').value = p ? p.title : '';
    $('fEyebrow').value = p ? p.eyebrow : '';
    $('fDesc').value = p ? p.description : '';
    $('fLink').value = p ? p.link : '';
    $('fPath').value = '';
    $('fFiles').value = '';
    $('editorErr').textContent = '';
    renderCategories(p ? p.categories : ['branding']);
    gallery = p ? (p.images || []).map((im) => ({ ...im })) : [];
    cover = p ? p.cover : (gallery[0] ? gallery[0].src : '');
    renderGallery();
    openModal('projectModal');
  };

  const addImage = (src) => {
    if (!src) return;
    if (gallery.some((g) => g.src === src)) {
      toast('هذه الصورة موجودة بالفعل.');
      return;
    }
    gallery.push({ src, alt: $('fTitle').value.trim() || 'Project image' });
    if (!cover) cover = src;
    renderGallery();
  };

  const saveProject = () => {
    const errEl = $('editorErr');
    const title = $('fTitle').value.trim();
    const desc = $('fDesc').value.trim();
    const link = $('fLink').value.trim();
    const cats = Array.from(document.querySelectorAll('#fCats input:checked')).map((i) => i.value);

    if (!title) return (errEl.textContent = 'أدخل عنوان المشروع.');
    if (!cats.length) return (errEl.textContent = 'اختر قسماً واحداً على الأقل.');
    if (!desc) return (errEl.textContent = 'أدخل وصفاً للمشروع.');
    if (!gallery.length) return (errEl.textContent = 'أضف صورة واحدة على الأقل.');
    if (link && !/^https?:\/\//i.test(link)) return (errEl.textContent = 'الرابط يجب أن يبدأ بـ https://');

    const coverSrc = gallery.some((g) => g.src === cover) ? cover : gallery[0].src;
    const payload = {
      title,
      eyebrow: $('fEyebrow').value.trim() || PortfolioStore.buildDefaultEyebrow(cats),
      categories: cats,
      description: desc,
      link,
      cover: coverSrc,
      images: gallery.map((g) => ({ src: g.src, alt: g.alt || title })),
    };

    const res = editingId ? PortfolioStore.update(editingId, payload) : PortfolioStore.create(payload);
    if (!res.ok) return (errEl.textContent = res.error || 'تعذّر الحفظ.');

    closeModal('projectModal');
    render();
    toast(editingId ? 'تم تحديث المشروع.' : 'تمت إضافة المشروع.');
  };

  // ── Wiring ──
  const wire = () => {
    // Login
    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('loginError');
      try {
        const ok = (await sha256($('loginPassword').value)) === PASS_HASH;
        if (!ok) {
          errEl.textContent = 'كلمة المرور غير صحيحة. حاول مرة أخرى.';
          errEl.classList.add('show');
          return;
        }
        try { sessionStorage.setItem(AUTH_KEY, '1'); } catch (_) {}
        errEl.classList.remove('show');
        $('loginPassword').value = '';
        showApp();
      } catch (err) {
        errEl.textContent = 'تعذّر التحقق. افتح الصفحة عبر https.';
        errEl.classList.add('show');
      }
    });

    $('toggleLoginPass').addEventListener('click', () => {
      const input = $('loginPassword');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      $('toggleLoginPass').querySelector('.icon').textContent = show ? 'visibility_off' : 'visibility';
    });

    $('btnLogout').addEventListener('click', () => {
      try { sessionStorage.removeItem(AUTH_KEY); } catch (_) {}
      showLogin();
    });

    // Projects
    $('btnNew').addEventListener('click', () => openEditor(null));

    $('adminList').addEventListener('click', (e) => {
      const edit = e.target.closest('[data-edit]');
      const del = e.target.closest('[data-delete]');
      const move = e.target.closest('[data-move]');
      if (edit) return openEditor(edit.dataset.edit);
      if (move) {
        PortfolioStore.move(move.dataset.id, parseInt(move.dataset.move, 10));
        return render();
      }
      if (del) {
        const p = PortfolioStore.getById(del.dataset.delete);
        if (!p || !confirm(`حذف المشروع "${p.title}"؟`)) return;
        PortfolioStore.remove(p.id);
        render();
        toast('تم حذف المشروع.');
      }
    });

    // Editor: images
    $('fFiles').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        try {
          const dataUrl = await PortfolioStore.processGalleryImage(file);
          addImage(dataUrl);
        } catch (err) {
          $('editorErr').textContent = 'تعذّر قراءة إحدى الصور.';
        }
      }
      e.target.value = '';
    });

    $('btnAddPath').addEventListener('click', () => {
      const path = $('fPath').value.trim();
      if (!path) return;
      addImage(path);
      $('fPath').value = '';
    });

    $('gallery').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-g]');
      if (!btn) return;
      const i = parseInt(btn.dataset.i, 10);
      const act = btn.dataset.g;
      if (act === 'cover') cover = gallery[i].src;
      if (act === 'remove') {
        const removed = gallery.splice(i, 1)[0];
        if (removed && removed.src === cover) cover = gallery[0] ? gallery[0].src : '';
      }
      if (act === 'left' && i > 0) [gallery[i - 1], gallery[i]] = [gallery[i], gallery[i - 1]];
      if (act === 'right' && i < gallery.length - 1) [gallery[i + 1], gallery[i]] = [gallery[i], gallery[i + 1]];
      renderGallery();
    });

    // Category pills
    $('fCats').addEventListener('change', (e) => {
      const input = e.target;
      const pill = input.closest('.cat-check-pill');
      if (!pill) return;
      pill.classList.toggle('checked', input.checked);
      pill.querySelector('.icon').textContent = input.checked ? 'check_circle' : 'radio_button_unchecked';
    });

    $('btnSave').addEventListener('click', saveProject);

    // Close buttons, backdrop and Escape
    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeModal(el.dataset.closeModal));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') document.querySelectorAll('.admin-modal.open').forEach((m) => closeModal(m.id));
    });

    // Refresh after a successful GitHub publish
    document.addEventListener('portfolio:published', render);
  };

  const init = () => {
    wire();
    if (isAuthed()) showApp();
    else showLogin();
  };

  return { init };
})();

document.addEventListener('DOMContentLoaded', Dashboard.init);
