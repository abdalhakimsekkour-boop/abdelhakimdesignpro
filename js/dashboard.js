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
  const frameNo = (i) => String(i + 1).padStart(2, '0');

  let editingId = null;   // null = new project
  let gallery = [];       // [{ src, alt }]
  let cover = '';         // src of the cover image

  // ── Helpers ──
  const toast = (msg) => {
    const el = $('adminToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2800);
  };

  const lockScroll = () => {
    document.body.style.overflow = document.querySelector('.layer.open') ? 'hidden' : '';
  };

  const openLayer = (id) => {
    $(id).classList.add('open');
    lockScroll();
  };

  const closeLayer = (id) => {
    $(id).classList.remove('open');
    lockScroll();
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

  // ── Contact sheet ──
  const render = () => {
    const projects = PortfolioStore.getAll();
    const imageTotal = projects.reduce((n, p) => n + (p.images || []).length, 0);
    $('statTotal').textContent = projects.length;
    $('statImages').textContent = imageTotal;

    const list = $('adminList');
    if (!projects.length) {
      list.innerHTML = '<li class="empty">لا توجد مشاريع بعد. ابدأ بمشروع جديد.</li>';
      return;
    }

    list.innerHTML = projects.map((p, i) => {
      const cats = (p.categories || []).map((id) => {
        const meta = PortfolioStore.CATEGORIES.find((c) => c.id === id);
        return meta ? meta.labelAr : id;
      }).join('، ');
      const count = (p.images || []).length;
      return `
        <li class="frame">
          <div class="film">
            <img src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy" />
            <span class="no">${frameNo(i)}</span>
          </div>
          <div class="cap">
            <h3 dir="auto">${esc(p.title)}</h3>
            <div class="meta">${count} صور${cats ? ' · ' + esc(cats) : ''}</div>
            <div class="row">
              <button class="txt" type="button" data-edit="${esc(p.id)}">تعديل</button>
              <span class="spacer"></span>
              <span class="move">
                <button class="txt" type="button" data-move="-1" data-id="${esc(p.id)}" ${i === 0 ? 'disabled' : ''} aria-label="تقديم المشروع">↑</button>
                <button class="txt" type="button" data-move="1" data-id="${esc(p.id)}" ${i === projects.length - 1 ? 'disabled' : ''} aria-label="تأخير المشروع">↓</button>
              </span>
              <button class="txt danger" type="button" data-delete="${esc(p.id)}">حذف</button>
            </div>
          </div>
        </li>`;
    }).join('');
  };

  // ── Editor ──
  const renderCategories = (selected) => {
    $('fCats').innerHTML = PortfolioStore.CATEGORIES.map((c) => {
      const checked = selected.includes(c.id);
      return `
        <label class="cat-check-pill${checked ? ' checked' : ''}">
          <input type="checkbox" value="${esc(c.id)}" ${checked ? 'checked' : ''} />
          ${esc(c.labelAr)}
        </label>`;
    }).join('');
  };

  const renderGallery = () => {
    const box = $('gallery');
    if (!gallery.length) {
      box.innerHTML = '<p class="hint" style="grid-column:1/-1;">لا توجد صور بعد.</p>';
      return;
    }
    box.innerHTML = gallery.map((im, i) => {
      const isCover = im.src === cover;
      return `
        <figure class="gallery-edit-item${isCover ? ' is-cover' : ''}" style="margin:0;">
          <img src="${esc(im.src)}" alt="${esc(im.alt || '')}" />
          <figcaption class="gallery-tools">
            ${isCover
              ? '<span class="cover-tag">الغلاف</span>'
              : `<button class="txt" type="button" data-g="cover" data-i="${i}">اجعله الغلاف</button>`}
            <button class="txt" type="button" data-g="left" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="تحريك لليسار">◀</button>
            <button class="txt" type="button" data-g="right" data-i="${i}" ${i === gallery.length - 1 ? 'disabled' : ''} aria-label="تحريك لليمين">▶</button>
            <button class="txt danger" type="button" data-g="remove" data-i="${i}">حذف</button>
          </figcaption>
        </figure>`;
    }).join('');
  };

  const openEditor = (id = null) => {
    editingId = id;
    const p = id ? PortfolioStore.getById(id) : null;
    $('projectModalTitle').textContent = p ? 'تعديل المشروع' : 'مشروع جديد';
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
    openLayer('projectModal');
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

    closeLayer('projectModal');
    render();
    toast(editingId ? 'تم حفظ التعديلات.' : 'تمت إضافة المشروع.');
  };

  // ── Wiring ──
  const wire = () => {
    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('loginError');
      try {
        const ok = (await sha256($('loginPassword').value)) === PASS_HASH;
        if (!ok) {
          errEl.textContent = 'كلمة المرور غير صحيحة.';
          return;
        }
        try { sessionStorage.setItem(AUTH_KEY, '1'); } catch (_) {}
        errEl.textContent = '';
        $('loginPassword').value = '';
        showApp();
      } catch (err) {
        errEl.textContent = 'تعذّر التحقق. افتح الصفحة عبر https.';
      }
    });

    $('toggleLoginPass').addEventListener('click', () => {
      const input = $('loginPassword');
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      $('toggleLoginPass').textContent = reveal ? 'إخفاء' : 'إظهار';
    });

    $('btnLogout').addEventListener('click', () => {
      try { sessionStorage.removeItem(AUTH_KEY); } catch (_) {}
      showLogin();
    });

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
      const pill = e.target.closest('.cat-check-pill');
      if (pill) pill.classList.toggle('checked', e.target.checked);
    });

    $('btnSave').addEventListener('click', saveProject);

    // Close buttons, backdrop and Escape
    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeLayer(el.dataset.closeModal));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') document.querySelectorAll('.layer.open').forEach((m) => closeLayer(m.id));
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
