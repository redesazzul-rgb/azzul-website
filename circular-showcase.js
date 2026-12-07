/* ==========================================================================
   AZZUL BUILDING PRODUCTS — SCROLL-DRIVEN CIRCULAR CAROUSEL & HOVER FOLLOWER
   Powers BOTH Silicones (8 PRO Sealants) and Cementicios (18 Formulations)
   Zero Cart / Zero Pricing — Pure Architectural & Technical Specification UX
   ========================================================================== */

(function initCircularShowcaseEngine() {
  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const supportsHover = () =>
    Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  function getLang() {
    return localStorage.getItem('preferredLang') || document.documentElement.getAttribute('lang') || 'es';
  }

  function getProductsForCategory(category, familyFilter) {
    const all = window.AZZUL_BUILDING_PRODUCTS || [];
    if (category === 'siliconas') {
      return all.filter((p) => p.family === 'silicones');
    }
    const cemFams = ['fam1', 'fam2', 'fam3', 'fam4', 'fam5'];
    return all.filter((p) => {
      if (!cemFams.includes(p.family)) return false;
      if (familyFilter && familyFilter !== 'all' && p.family !== familyFilter) return false;
      return true;
    });
  }

  function buildSplitTitleHtml(text) {
    let idx = 0;
    return String(text || '')
      .split(' ')
      .map((word) => {
        const chars = Array.from(word)
          .map((ch) => {
            const delay = idx * 25; // Exact 25ms staggered delay
            idx++;
            return `<span class="cc-char-mask"><span class="cc-char" style="--char-delay:${delay}ms">${ch}</span></span>`;
          })
          .join('');
        return `<span class="cc-word">${chars}</span>`;
      })
      .join('<span class="cc-space">&nbsp;</span>');
  }

  function truncateDesc(str, maxLen) {
    if (!str || str.length <= maxLen) return str || '';
    const cut = str.slice(0, maxLen);
    return cut.slice(0, cut.lastIndexOf(' ')) + '…';
  }

  // Singleton Floating Cutout Image Follower (shared across Silicones & Cementicios)
  let followerEl = null;
  let followerImg = null;
  let followerState = {
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    rot: 0,
    visible: false,
    rafId: null
  };

  function ensureFollower() {
    if (followerEl) return followerEl;
    followerEl = document.createElement('div');
    followerEl.id = 'cc-hover-follower';
    followerEl.className = 'cc-hover-follower';
    followerEl.setAttribute('aria-hidden', 'true');
    followerEl.innerHTML = `<img id="cc-hover-follower-img" src="" alt="">`;
    document.body.appendChild(followerEl);
    followerImg = document.getElementById('cc-hover-follower-img');
    return followerEl;
  }

  function tickFollower() {
    if (!followerEl) return;
    const dx = followerState.tx - followerState.x;
    const dy = followerState.ty - followerState.y;
    followerState.x += dx * 0.14;
    followerState.y += dy * 0.14;
    const targetRot = Math.max(-10, Math.min(10, dx * 0.18));
    followerState.rot += (targetRot - followerState.rot) * 0.14;

    followerEl.style.transform = `translate3d(${followerState.x.toFixed(1)}px, ${followerState.y.toFixed(1)}px, 0) rotate(${followerState.rot.toFixed(2)}deg)`;

    if (followerState.visible || Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
      followerState.rafId = requestAnimationFrame(tickFollower);
    } else {
      followerState.rafId = null;
    }
  }

  function hideFollower() {
    followerState.visible = false;
    if (followerEl) followerEl.classList.remove('is-visible');
  }

  // Per-category instance registry so switching tabs never leaks rAF loops
  const instances = {};

  function destroyInstance(category) {
    const inst = instances[category];
    if (!inst) return;
    if (inst.rafId) cancelAnimationFrame(inst.rafId);
    if (inst.magRafId) cancelAnimationFrame(inst.magRafId);
    (inst.cleanups || []).forEach((fn) => {
      try {
        fn();
      } catch (_) {}
    });
    delete instances[category];
  }

  function renderCircularShowcase(category, options) {
    const opts = options || {};
    const mountId = category === 'siliconas' ? 'circular-silicones-mount' : 'circular-cementicios-mount';
    const mount = document.getElementById(mountId);
    if (!mount) return;

    const prevFilter = (instances[category] && instances[category].familyFilter) || 'all';
    const familyFilter = opts.familyFilter !== undefined ? opts.familyFilter : prevFilter;

    destroyInstance(category);
    hideFollower();

    const products = getProductsForCategory(category, familyFilter);
    if (!products.length) return;

    const lang = getLang();
    const reduced = prefersReducedMotion();
    const isDesktopHover = supportsHover() && !reduced;
    const families = window.AZZUL_BP_FAMILIES || {};

    const N = products.length;
    // Proportional scroll height based on product count (always active on desktop)
    const runwayVh = Math.max(210, Math.min(680, N * 44));
    // Generous angular spacing on the circular disc
    const slotStep = N <= 8 ? (2 * Math.PI) / N : 0.62; // ~35.5 deg per slot for 18 items

    const famFilterBarHtml =
      category === 'cementicios'
        ? `
        <div class="cc-fam-filter-bar" role="group" aria-label="${lang === 'en' ? 'Filter cementitious family' : 'Filtrar familia cementicia'}">
          <button type="button" class="cc-fam-chip${familyFilter === 'all' ? ' is-active' : ''}" data-cc-fam="all">
            ${lang === 'en' ? 'All (18)' : 'Todas (18)'}
          </button>
          <button type="button" class="cc-fam-chip${familyFilter === 'fam1' ? ' is-active' : ''}" data-cc-fam="fam1" style="--chip-c:#134e4a;">
            ${lang === 'en' ? 'Fam 1 · Putties (3)' : 'Fam 1 · Masillas (3)'}
          </button>
          <button type="button" class="cc-fam-chip${familyFilter === 'fam2' ? ' is-active' : ''}" data-cc-fam="fam2" style="--chip-c:#0f4c5c;">
            ${lang === 'en' ? 'Fam 2 · Waterproofing (5)' : 'Fam 2 · Impermeab. (5)'}
          </button>
          <button type="button" class="cc-fam-chip${familyFilter === 'fam3' ? ' is-active' : ''}" data-cc-fam="fam3" style="--chip-c:#7f1d1d;">
            ${lang === 'en' ? 'Fam 3 · Mortars (4)' : 'Fam 3 · Morteros (4)'}
          </button>
          <button type="button" class="cc-fam-chip${familyFilter === 'fam4' ? ' is-active' : ''}" data-cc-fam="fam4" style="--chip-c:#0284c7;">
            ${lang === 'en' ? 'Fam 4 · Adhesives (5)' : 'Fam 4 · Adhesivos (5)'}
          </button>
          <button type="button" class="cc-fam-chip${familyFilter === 'fam5' ? ' is-active' : ''}" data-cc-fam="fam5" style="--chip-c:#5b1316;">
            ${lang === 'en' ? 'Fam 5 · Finishes (1)' : 'Fam 5 · Acabados (1)'}
          </button>
        </div>
      `
        : '';

    const firstProd = products[0];

    mount.innerHTML = `
      <section class="cc-showcase-section" id="cc-section-${category}" style="--cc-accent: ${firstProd.accentColor};">
        <!-- A. SCROLL-DRIVEN 100VH STICKY CIRCULAR CAROUSEL -->
        <div class="cc-runway" id="cc-runway-${category}" style="--cc-runway-h: ${runwayVh}vh;">
          <div class="cc-sticky-stage" id="cc-stage-${category}">
            <div class="cc-arch-texture" aria-hidden="true"></div>
            <div class="cc-chromatic-glow" aria-hidden="true"></div>

            <div class="container cc-stage-container">
              <!-- Top Utility Row: Eyebrow de Marca + Line Switcher -->
              <div class="cc-stage-topbar">
                <div class="cc-division-eyebrow-wrap">
                  <span class="cc-division-eyebrow">
                    ${
                      category === 'siliconas'
                        ? lang === 'en'
                          ? 'DIVISION 01 · SEALING TECHNOLOGY & INNOVATION'
                          : 'DIVISIÓN 01 · TECNOLOGÍA DE SELLADO E INNOVACIÓN'
                        : lang === 'en'
                        ? 'DIVISION 02 · MINERAL INNOVATION CHEMISTRY'
                        : 'DIVISIÓN 02 · QUÍMICA MINERAL DE INNOVACIÓN'
                    }
                  </span>
                </div>

                <div class="cc-line-switcher" role="navigation" aria-label="${lang === 'en' ? 'Switch product line' : 'Cambiar línea de productos'}">
                  <button type="button" class="cc-line-btn${category === 'siliconas' ? ' is-active' : ''}" data-cc-switch-line="siliconas">
                    <span class="cc-line-dot" style="background:#1AB2E8;"></span>
                    <span>${lang === 'en' ? 'Silicones (8)' : 'Silicones (8)'}</span>
                  </button>
                  <button type="button" class="cc-line-btn${category === 'cementicios' ? ' is-active' : ''}" data-cc-switch-line="cementicios">
                    <span class="cc-line-dot" style="background:#14b8a6;"></span>
                    <span>${lang === 'en' ? 'Cementitious (18)' : 'Cementicios (18)'}</span>
                  </button>
                </div>

                ${famFilterBarHtml}
              </div>

              <!-- Main 2-Column Editorial + Circular Disc Grid -->
              <div class="cc-stage-grid">
                <!-- LEFT PANEL: Active Product Info + Split-Text Reveal + Magnetic CTA -->
                <div class="cc-left-panel">
                  <div class="cc-meta-header">
                    <span class="cc-family-pill" id="cc-fam-pill-${category}"></span>
                    <span class="cc-counter" id="cc-counter-${category}">01 / ${String(N).padStart(2, '0')}</span>
                  </div>

                  <h2 class="cc-split-title" id="cc-title-${category}" aria-live="polite"></h2>
                  <p class="cc-app-subtitle" id="cc-subtitle-${category}"></p>
                  <p class="cc-short-desc" id="cc-desc-${category}"></p>

                  <div class="cc-prop-tags" id="cc-tags-${category}"></div>

                  <div class="cc-cta-row">
                    <button type="button" class="cc-magnetic-cta" id="cc-cta-${category}">
                      <span class="cc-cta-inner">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                          <polyline points="14 2 14 8 20 8"/>
                          <line x1="16" y1="13" x2="8" y2="13"/>
                          <line x1="16" y1="17" x2="8" y2="17"/>
                        </svg>
                        <span>${lang === 'en' ? 'Open Technical Sheet' : 'Ver Ficha Técnica'}</span>
                        <svg class="cc-cta-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
                          <line x1="5" y1="12" x2="19" y2="12"/>
                          <polyline points="12 5 19 12 12 19"/>
                        </svg>
                      </span>
                    </button>

                    <div class="cc-nav-controls">
                      <button type="button" class="cc-nav-btn" id="cc-prev-${category}" aria-label="${lang === 'en' ? 'Previous product' : 'Producto anterior'}">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg>
                      </button>
                      <button type="button" class="cc-nav-btn" id="cc-next-${category}" aria-label="${lang === 'en' ? 'Next product' : 'Siguiente producto'}">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
                      </button>
                    </div>
                  </div>

                  <div class="cc-scroll-cue" aria-hidden="true">
                    <div class="cc-progress-track">
                      <div class="cc-progress-fill" id="cc-progress-${category}"></div>
                    </div>
                    <span>${lang === 'en' ? 'ELASTOMERIC INNOVATION · INTERNATIONAL JOBSITE STANDARD' : 'INNOVACIÓN ELASTOMÉRICA · ESTÁNDAR INTERNACIONAL EN OBRA'}</span>
                  </div>
                </div>

                <!-- RIGHT PANEL: Rotating Architectural Disc with Product Renders -->
                <div class="cc-right-disc-col" id="cc-disc-col-${category}">
                  <div class="cc-disc-assembly" id="cc-disc-assembly-${category}">
                    <!-- Rotating Architectural Dial Ring -->
                    <div class="cc-disc-plate" id="cc-disc-plate-${category}" aria-hidden="true">
                      <div class="cc-disc-inner-ring"></div>
                      <div class="cc-disc-crosshair"></div>
                    </div>

                    <!-- Orbiting Product Renders -->
                    <div class="cc-disc-items" id="cc-disc-items-${category}">
                      ${products
                        .map((prod, i) => {
                          const t = prod[lang] || prod.es;
                          return `
                            <button type="button" class="cc-disc-item" data-cc-idx="${i}" data-prod-id="${prod.id}" aria-label="${t.name}">
                              <div class="cc-render-wrap">
                                <img src="${prod.mockupImage}" alt="${t.name}" draggable="false" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async">
                              </div>
                              <span class="cc-render-shadow" aria-hidden="true"></span>
                            </button>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- B. BOTTOM TECHNICAL INDEX WITH HOVER REVEAL IMAGE FOLLOWER -->
        <div class="cc-index-section" id="cc-index-${category}">
          <div class="container">
            <div class="cc-index-header">
              <div>
                <span class="cc-index-eyebrow">
                  ${
                    category === 'siliconas'
                      ? lang === 'en'
                        ? 'TECHNICAL DIRECTORY · PRO SILICONE LINE'
                        : 'ÍNDICE TÉCNICO · LÍNEA SILICONAS PRO'
                      : lang === 'en'
                      ? 'TECHNICAL DIRECTORY · CEMENTITIOUS & PASTES'
                      : 'ÍNDICE TÉCNICO · CEMENTICIOS Y PASTAS'
                  }
                </span>
                <h3 class="cc-index-heading">
                  ${lang === 'en' ? 'Complete Line Specification Index' : 'Índice Completo de Formulaciones'}
                </h3>
              </div>
              <span class="cc-index-count">${N} ${lang === 'en' ? 'products' : 'productos'}</span>
            </div>

            <div class="cc-index-rows" id="cc-index-rows-${category}" role="list">
              ${products
                .map((prod, idx) => {
                  const t = prod[lang] || prod.es;
                  const fam = families[prod.family];
                  const famName = fam && fam[lang] ? fam[lang].name : prod.family;
                  return `
                    <div class="cc-index-row" role="listitem" data-row-idx="${idx}" data-prod-id="${prod.id}" style="--row-accent: ${prod.accentColor};">
                      <div class="cc-row-left">
                        <span class="cc-row-color-bar" style="background: ${prod.accentColor};" aria-hidden="true"></span>
                        <span class="cc-row-num">${String(idx + 1).padStart(2, '0')}</span>
                        <div class="cc-row-mobile-thumb">
                          <img src="${prod.mockupImage}" alt="${t.name}" loading="lazy">
                        </div>
                        <div class="cc-row-identity">
                          <strong>${prod.code}</strong>
                          <span>${t.categoryTitle}</span>
                        </div>
                      </div>

                      <div class="cc-row-mid">
                        <span class="cc-row-norm">${prod.normOrClass}</span>
                        <span class="cc-row-fam">${famName} · ${prod.weightOrVolume}</span>
                      </div>

                      <div class="cc-row-right">
                        <button type="button" class="cc-row-spec-btn" data-open-spec="${prod.id}">
                          <span>${lang === 'en' ? 'Technical Sheet' : 'Ficha Técnica'}</span>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </section>
    `;

    // ---- Instance State & DOM Refs ----
    const sectionEl = document.getElementById(`cc-section-${category}`);
    const runwayEl = document.getElementById(`cc-runway-${category}`);
    const discColEl = document.getElementById(`cc-disc-col-${category}`);
    const discPlateEl = document.getElementById(`cc-disc-plate-${category}`);
    const discItems = Array.from(mount.querySelectorAll('.cc-disc-item'));

    const famPillEl = document.getElementById(`cc-fam-pill-${category}`);
    const counterEl = document.getElementById(`cc-counter-${category}`);
    const titleEl = document.getElementById(`cc-title-${category}`);
    const subtitleEl = document.getElementById(`cc-subtitle-${category}`);
    const descEl = document.getElementById(`cc-desc-${category}`);
    const tagsEl = document.getElementById(`cc-tags-${category}`);
    const ctaBtn = document.getElementById(`cc-cta-${category}`);
    const progressFill = document.getElementById(`cc-progress-${category}`);

    const inst = {
      category,
      familyFilter,
      activeIdx: -1,
      scrollProgress: 0,
      manualIdx: 0,
      useManual: false,
      targetPos: 0,
      currentPos: 0,
      rafId: null,
      magRafId: null,
      cleanups: []
    };
    instances[category] = inst;

    function updateLeftPanel(idx) {
      const prod = products[idx];
      if (!prod) return;
      const t = prod[lang] || prod.es;
      const fam = families[prod.family];
      const famLabel = fam && fam[lang] ? fam[lang].badge : prod.family;

      // Update chromatic background accent dynamically
      if (sectionEl) {
        sectionEl.style.setProperty('--cc-accent', prod.accentColor);
      }
      if (famPillEl) {
        famPillEl.textContent = famLabel;
        famPillEl.style.borderColor = 'rgba(26, 178, 232, 0.35)';
        famPillEl.style.color = '#1AB2E8';
        famPillEl.style.background = 'rgba(26, 178, 232, 0.12)';
      }
      if (counterEl) {
        counterEl.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
      }

      // Split-Text Staggered Reveal (re-triggers on EVERY product change)
      if (titleEl) {
        const displayTitle = prod.code;
        titleEl.classList.remove('is-revealed');
        titleEl.innerHTML = buildSplitTitleHtml(displayTitle);
        titleEl.setAttribute('aria-label', displayTitle);
        if (reduced) {
          titleEl.classList.add('is-revealed');
        } else {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (titleEl) titleEl.classList.add('is-revealed');
            });
          });
        }
      }

      if (subtitleEl) subtitleEl.textContent = t.categoryTitle || '';
      if (descEl) descEl.textContent = truncateDesc(t.description, 175);

      if (tagsEl) {
        const propertyTags = [
          prod.normOrClass,
          prod.weightOrVolume,
          ...(t.uses || []).slice(0, 2).map((u) => truncateDesc(u, 42))
        ].filter(Boolean);

        tagsEl.innerHTML = propertyTags
          .map((tag, ti) => `<span class="cc-prop-tag${ti === 0 ? ' is-accent' : ''}">${tag}</span>`)
          .join('');
      }

      if (ctaBtn) {
        ctaBtn.setAttribute('data-active-prod', prod.id);
      }

      // Highlight active row in bottom index
      mount.querySelectorAll('.cc-index-row').forEach((r, rIdx) => {
        r.classList.toggle('is-active-row', rIdx === idx);
      });
    }

    function readScrollProgress() {
      const pane = document.getElementById(`tab-pane-${category}`);
      if (pane && pane.hasAttribute('hidden')) return;
      if (!runwayEl || window.innerWidth < 960) return;

      const stickyTop = 138;
      const rect = runwayEl.getBoundingClientRect();
      const stageH = window.innerHeight - stickyTop;
      const scrollable = runwayEl.offsetHeight - stageH;
      if (scrollable <= 30) {
        inst.scrollProgress = 0;
        return;
      }
      const p = Math.min(1, Math.max(0, (stickyTop - rect.top) / scrollable));
      inst.scrollProgress = p;
      inst.useManual = false;
      inst.targetPos = p * (N - 1);
    }

    function navigateToIndex(nextIdx) {
      const clamped = ((nextIdx % N) + N) % N;
      inst.manualIdx = clamped;
      inst.useManual = true;
      inst.targetPos = clamped;

      // Sync scroll position on desktop so scroll + click stay harmonious
      if (runwayEl && window.innerWidth >= 960 && N > 1) {
        const stickyTop = 138;
        const stageH = window.innerHeight - stickyTop;
        const scrollable = runwayEl.offsetHeight - stageH;
        if (scrollable > 30) {
          const runwayTop = runwayEl.getBoundingClientRect().top + window.scrollY - stickyTop;
          const targetScrollY = runwayTop + (clamped / (N - 1)) * scrollable;
          window.scrollTo({ top: targetScrollY, behavior: reduced ? 'auto' : 'smooth' });
        }
      }
    }

    let lastScrollY = window.scrollY;

    function frame() {
      if (Math.abs(window.scrollY - lastScrollY) > 0.5) {
        lastScrollY = window.scrollY;
        readScrollProgress();
      }

      if (reduced) {
        inst.currentPos = inst.targetPos;
      } else {
        inst.currentPos += (inst.targetPos - inst.currentPos) * 0.11;
      }

      const colW = discColEl ? discColEl.clientWidth : 520;
      const colH = discColEl ? discColEl.clientHeight : 520;
      const isCompact = window.innerWidth < 960;
      const radius = isCompact
        ? Math.min(155, colW * 0.36)
        : Math.min(265, Math.max(195, Math.min(colW, colH) * 0.44));

      // Rotate the etched architectural disc plate visibly with scroll
      const discDeg = -inst.currentPos * (slotStep * (180 / Math.PI));
      if (discPlateEl) {
        discPlateEl.style.transform = `translate3d(-50%, -50%, 0) rotate(${discDeg.toFixed(2)}deg)`;
      }

      if (progressFill) {
        const pct = N > 1 ? Math.min(100, Math.max(0, (inst.currentPos / (N - 1)) * 100)) : 100;
        progressFill.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
      }

      // Position each product render on the circular disc
      // Focal spotlight sits at 9 o'clock (Math.PI) on desktop, 12 o'clock (-Math.PI/2) on mobile
      const focalAngle = isCompact ? -Math.PI / 2 : Math.PI;

      discItems.forEach((el, i) => {
        const deltaIndex = i - inst.currentPos;
        const deltaAngle = deltaIndex * slotStep;
        const absAngle = Math.abs(deltaAngle);

        // Hide items far around the back of large 18-item rings to keep the dial ultra-clean
        if (absAngle > 2.25) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          el.style.zIndex = '1';
          return;
        }

        const theta = focalAngle + deltaAngle;
        const x = Math.cos(theta) * radius;
        const y = Math.sin(theta) * radius;

        // Proximity to focal spotlight (1.0 at exact focus -> 0.0 at edges)
        const focus = Math.max(0, Math.cos((absAngle / 2.25) * (Math.PI / 2)));
        const scale = isCompact ? 0.56 + 0.54 * Math.pow(focus, 1.4) : 0.54 + 0.64 * Math.pow(focus, 1.5);
        const opacity = Math.pow(focus, 1.2);
        const zIndex = Math.round(10 + focus * 90);

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.pointerEvents = opacity > 0.25 ? 'auto' : 'none';
        el.style.zIndex = String(zIndex);
        el.classList.toggle('is-focal', absAngle < slotStep * 0.45);
      });

      const nearestIdx = Math.min(N - 1, Math.max(0, Math.round(inst.currentPos)));
      if (nearestIdx !== inst.activeIdx) {
        inst.activeIdx = nearestIdx;
        updateLeftPanel(nearestIdx);
      }

      inst.rafId = requestAnimationFrame(frame);
    }

    // Start loop
    readScrollProgress();
    inst.currentPos = inst.targetPos;
    updateLeftPanel(0);
    inst.activeIdx = 0;
    frame();

    // Scroll & Resize Listeners
    const onScroll = () => readScrollProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    inst.cleanups.push(() => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    });

    // Line Switcher Buttons (Silicones <-> Cementicios)
    mount.querySelectorAll('[data-cc-switch-line]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-cc-switch-line');
        if (target && target !== category && typeof window.azzulActivateBpTab === 'function') {
          window.azzulActivateBpTab(target, { updateHash: true, scroll: true });
        }
      });
    });

    // Cementitious Family Filter Chips
    mount.querySelectorAll('[data-cc-fam]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const nextFam = chip.getAttribute('data-cc-fam') || 'all';
        renderCircularShowcase('cementicios', { familyFilter: nextFam });
      });
    });

    // Prev / Next Controls
    const prevBtn = document.getElementById(`cc-prev-${category}`);
    const nextBtn = document.getElementById(`cc-next-${category}`);
    if (prevBtn) prevBtn.addEventListener('click', () => navigateToIndex(inst.activeIdx - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => navigateToIndex(inst.activeIdx + 1));

    // Clicking Orbiting Renders
    discItems.forEach((el) => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.getAttribute('data-cc-idx'), 10);
        if (idx === inst.activeIdx) {
          const prod = products[idx];
          if (prod && typeof window.azzulOpenProductModal === 'function') {
            window.azzulOpenProductModal(prod.id);
          }
        } else {
          navigateToIndex(idx);
        }
      });
    });

    // Touch Swipe on Disc Column (mobile)
    if (discColEl) {
      let sx = 0;
      const onTS = (e) => {
        if (e.touches && e.touches.length) sx = e.touches[0].clientX;
      };
      const onTE = (e) => {
        if (!e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - sx;
        if (Math.abs(dx) > 34) {
          navigateToIndex(inst.activeIdx + (dx < 0 ? 1 : -1));
        }
      };
      discColEl.addEventListener('touchstart', onTS, { passive: true });
      discColEl.addEventListener('touchend', onTE, { passive: true });
      inst.cleanups.push(() => {
        discColEl.removeEventListener('touchstart', onTS);
        discColEl.removeEventListener('touchend', onTE);
      });
    }

    // ---- Magnetic Button (Smooth Lerp Tracking) ----
    if (ctaBtn) {
      if (isDesktopHover) {
        let tx = 0;
        let ty = 0;
        let cx = 0;
        let cy = 0;
        let hovering = false;

        const tickMag = () => {
          cx += (tx - cx) * 0.18;
          cy += (ty - cy) * 0.18;
          ctaBtn.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
          if (hovering || Math.abs(cx) > 0.08 || Math.abs(cy) > 0.08) {
            inst.magRafId = requestAnimationFrame(tickMag);
          } else {
            ctaBtn.style.transform = '';
            inst.magRafId = null;
          }
        };

        ctaBtn.addEventListener('mousemove', (e) => {
          const r = ctaBtn.getBoundingClientRect();
          const rx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
          const ry = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
          tx = Math.max(-1, Math.min(1, rx)) * 12;
          ty = Math.max(-1, Math.min(1, ry)) * 7;
          hovering = true;
          if (!inst.magRafId) inst.magRafId = requestAnimationFrame(tickMag);
        });

        ctaBtn.addEventListener('mouseleave', () => {
          hovering = false;
          tx = 0;
          ty = 0;
          if (!inst.magRafId) inst.magRafId = requestAnimationFrame(tickMag);
        });
      }

      ctaBtn.addEventListener('click', () => {
        const prodId = ctaBtn.getAttribute('data-active-prod') || (products[inst.activeIdx] && products[inst.activeIdx].id);
        if (prodId && typeof window.azzulOpenProductModal === 'function') {
          window.azzulOpenProductModal(prodId);
        }
      });
    }

    // ---- Bottom Index + Hover Reveal Image Follower (Cutout Render) ----
    const rows = Array.from(mount.querySelectorAll('.cc-index-row'));
    if (isDesktopHover) {
      ensureFollower();
      rows.forEach((row) => {
        row.addEventListener('mouseenter', (e) => {
          const idx = parseInt(row.getAttribute('data-row-idx'), 10);
          const prod = products[idx];
          if (!prod || !followerImg) return;
          followerImg.src = prod.mockupImage;
          const cardW = 160;
          const cardH = 210;
          followerState.tx = Math.min(window.innerWidth - cardW - 16, e.clientX + 26);
          followerState.ty = Math.max(88, Math.min(window.innerHeight - cardH - 16, e.clientY - cardH * 0.5));
          if (!followerState.visible) {
            followerState.x = followerState.tx;
            followerState.y = followerState.ty;
          }
          followerState.visible = true;
          followerEl.classList.add('is-visible');
          if (!followerState.rafId) followerState.rafId = requestAnimationFrame(tickFollower);
        });

        row.addEventListener('mousemove', (e) => {
          const cardW = 160;
          const cardH = 210;
          const prefX = e.clientX + 26;
          followerState.tx = prefX + cardW > window.innerWidth - 16 ? e.clientX - cardW - 26 : prefX;
          followerState.ty = Math.max(88, Math.min(window.innerHeight - cardH - 16, e.clientY - cardH * 0.5));
        });

        row.addEventListener('mouseleave', () => {
          hideFollower();
        });
      });
    }

    rows.forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const prodId = row.getAttribute('data-prod-id');
        if (prodId && typeof window.azzulOpenProductModal === 'function') {
          window.azzulOpenProductModal(prodId);
        }
      });
    });

    mount.querySelectorAll('[data-open-spec]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const prodId = btn.getAttribute('data-open-spec');
        if (prodId && typeof window.azzulOpenProductModal === 'function') {
          window.azzulOpenProductModal(prodId);
        }
      });
    });
  }

  // Global Exports & Lifecycle
  window.azzulRenderCircularShowcase = renderCircularShowcase;

  document.addEventListener('DOMContentLoaded', () => {
    renderCircularShowcase('siliconas');
    renderCircularShowcase('cementicios');
  });

  window.addEventListener('azzul:languageChanged', () => {
    renderCircularShowcase('siliconas');
    renderCircularShowcase('cementicios');
  });

  window.addEventListener('azzul:bpTabChanged', (e) => {
    hideFollower();
    const tab = e.detail && e.detail.tab;
    if (tab === 'siliconas' || tab === 'cementicios') {
      requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    }
  });
})();
