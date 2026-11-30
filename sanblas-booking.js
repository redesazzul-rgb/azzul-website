/* ==========================================================================
   AZZUL SAN BLAS — SMART AVAILABILITY, 15-MIN ATOMIC HOLD & PAYMENT CHECKOUT
   Connects detalle.html to /api/properties, /api/properties/:id/availability,
   /api/bookings/hold, and /api/webhooks/payments (Stripe & Wompi El Salvador)
   ========================================================================== */

(function initSanBlasPublicBooking() {
  const API_BASE = window.location.protocol === 'file:' ? 'http://127.0.0.1:3000' : '';

  const FALLBACK_PROPERTIES = {
    1: {
      id: 1,
      name: 'Casa 1 · Villa Aqua — San Blas',
      title: 'Casa 1 · Villa Aqua — San Blas',
      slug: 'villa-aqua',
      description: 'Exclusiva villa de primer nivel construida con tecnología monolítica AZZUL ICF. Piscina privada rodeada de jardín tropical, aislamiento termoacústico R-22+ y acabados de alta gama.',
      capacity: 6,
      base_price_per_night: 200,
      cleaning_fee: 40,
      min_nights: 2,
      tax_rate: 0.13,
      is_active: true,
      level: '1er Nivel · Piscina Privada',
      amenities: ['Piscina Privada', 'Wi-Fi de Alta Velocidad', 'Aire Acondicionado', 'Parqueo Privado', 'Cocina Equipada', 'Barbacoa', 'Smart TV', 'Seguridad 24/7'],
      cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png',
      gallery_images: ['assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png', 'assets/hogar/01_Cocinas/AZZ-COC-001.png', 'assets/hogar/02_Banos/AZZ-BAN-005.png', 'assets/hogar/03_Closets_Dormitorios/AZZ-CLO-003.png'],
      rules: ['Check-in: 3:00 PM', 'Check-out: 11:00 AM', 'No se permite fumar dentro de la villa', 'Silencio después de las 10:00 PM', 'Capacidad máxima: 6 huéspedes']
    },
    2: {
      id: 2,
      name: 'Casa 2 · Villa Coral — San Blas',
      title: 'Casa 2 · Villa Coral — San Blas',
      slug: 'villa-coral',
      description: 'Lujo moderno en primer nivel con piscina privada, comedor exterior y climatización eficiente gracias al sistema estructural AZZUL ICF.',
      capacity: 6,
      base_price_per_night: 200,
      cleaning_fee: 40,
      min_nights: 2,
      tax_rate: 0.13,
      is_active: true,
      level: '1er Nivel · Piscina Privada',
      amenities: ['Piscina Privada', 'Wi-Fi de Alta Velocidad', 'Aire Acondicionado', 'Parqueo Privado', 'Cocina Equipada', 'Comedor Exterior', 'Barbacoa', 'Smart TV'],
      cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png',
      gallery_images: ['assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png', 'assets/hogar/01_Cocinas/AZZ-COC-002.png', 'assets/hogar/02_Banos/AZZ-BAN-003.png', 'assets/hogar/03_Closets_Dormitorios/AZZ-CLO-001.png'],
      rules: ['Check-in: 3:00 PM', 'Check-out: 11:00 AM', 'No se permite fumar dentro de la villa', 'Mascotas pequeñas bajo aviso previo', 'Capacidad máxima: 6 huéspedes']
    },
    3: {
      id: 3,
      name: 'Casa 3 · Terraza Brisa — San Blas',
      title: 'Casa 3 · Terraza Brisa — San Blas',
      slug: 'terraza-brisa',
      description: 'Residencia elevada de segundo nivel con terraza panorámica privada para contemplar el atardecer y la brisa marina de San Blas.',
      capacity: 4,
      base_price_per_night: 150,
      cleaning_fee: 30,
      min_nights: 1,
      tax_rate: 0.13,
      is_active: true,
      level: '2do Nivel · Terraza Panorámica',
      amenities: ['Terraza Panorámica', 'Wi-Fi de Alta Velocidad', 'Aire Acondicionado', 'Parqueo Privado', 'Cocina Equipada', 'Hamaca', 'Smart TV'],
      cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png',
      gallery_images: ['assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png', 'assets/hogar/01_Cocinas/AZZ-COC-003.png', 'assets/hogar/02_Banos/AZZ-BAN-004.png', 'assets/hogar/03_Closets_Dormitorios/AZZ-CLO-002.png'],
      rules: ['Check-in: 3:00 PM', 'Check-out: 11:00 AM', 'No se permite fumar dentro de la villa', 'No se permiten mascotas', 'Capacidad máxima: 4 huéspedes']
    },
    4: {
      id: 4,
      name: 'Casa 4 · Terraza Cielo — San Blas',
      title: 'Casa 4 · Terraza Cielo — San Blas',
      slug: 'terraza-cielo',
      description: 'Villa de segundo nivel con amplia terraza abierta al cielo de San Blas, techos altos y aislamiento termoacústico avanzado AZZUL ICF.',
      capacity: 4,
      base_price_per_night: 150,
      cleaning_fee: 30,
      min_nights: 1,
      tax_rate: 0.13,
      is_active: true,
      level: '2do Nivel · Terraza de Lujo',
      amenities: ['Terraza de Lujo', 'Wi-Fi de Alta Velocidad', 'Aire Acondicionado', 'Parqueo Privado', 'Cocina Completa', 'Área de Estar Exterior', 'Smart TV'],
      cover_image: 'assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png',
      gallery_images: ['assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png', 'assets/hogar/01_Cocinas/AZZ-COC-005.png', 'assets/hogar/02_Banos/AZZ-BAN-007.png', 'assets/hogar/03_Closets_Dormitorios/AZZ-CLO-006.png'],
      rules: ['Check-in: 3:00 PM', 'Check-out: 11:00 AM', 'No se permite fumar dentro de la villa', 'No se permiten fiestas o eventos', 'Capacidad máxima: 4 huéspedes']
    }
  };

  let activeProp = null;
  let disabledDates = [];
  let selectedCheckIn = null;
  let selectedCheckOut = null;
  let activeHold = null;
  let holdTimerInterval = null;
  let offlineMode = false;

  function toIso(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function calcNights(inDate, outDate) {
    return Math.round((outDate.getTime() - inDate.getTime()) / 86400000);
  }

  function hasDisabledDateInRange(inDate, outDate) {
    const cur = new Date(inDate.getTime());
    while (cur < outDate) {
      if (disabledDates.includes(toIso(cur))) return true;
      cur.setDate(cur.getDate() + 1);
    }
    return false;
  }

  function renderPropertyDetails(prop) {
    const titleEl = document.getElementById('prop-title-element');
    const priceEl = document.getElementById('price-value-element');
    const descEl = document.getElementById('prop-desc-element');
    const levelEl = document.getElementById('level-badge-element');
    const capEl = document.getElementById('capacity-badge-element');
    const mainImg = document.getElementById('primary-gallery-img');
    const thumbContainer = document.getElementById('thumbnails-container');
    const amContainer = document.getElementById('amenities-container');
    const rulesContainer = document.getElementById('rules-container');

    const baseRate = Number(prop.base_price_per_night ?? prop.price_per_night ?? 150);
    if (titleEl) titleEl.textContent = prop.name || prop.title;
    if (priceEl) priceEl.textContent = `$${baseRate.toFixed(0)}`;
    if (descEl) descEl.textContent = prop.description;
    if (levelEl && levelEl.querySelector('span')) levelEl.querySelector('span').textContent = prop.level || 'San Blas';
    if (capEl) capEl.textContent = `Capacidad: ${prop.capacity} Huéspedes · Mín. ${prop.min_nights || 1} noche(s)`;

    const guestsInput = document.getElementById('sb-guests-count');
    if (guestsInput) {
      guestsInput.max = String(prop.capacity || 6);
      if (Number(guestsInput.value) > prop.capacity) guestsInput.value = String(prop.capacity);
    }

    if (mainImg) {
      mainImg.src = prop.cover_image;
      mainImg.alt = prop.name || prop.title;
    }

    if (thumbContainer) {
      thumbContainer.innerHTML = '';
      (prop.gallery_images || [prop.cover_image]).forEach((imgUrl, idx) => {
        const thumb = document.createElement('div');
        thumb.className = `h-24 md:h-28 rounded-2xl overflow-hidden border-2 cursor-pointer shadow-sm ${idx === 0 ? 'border-secondary-container' : 'border-white/60 hover:border-secondary'} thumbnail-item transition-all duration-300`;
        thumb.innerHTML = `<img src="${imgUrl}" alt="Galería ${idx + 1}" class="w-full h-full object-cover" loading="lazy">`;
        thumb.addEventListener('click', () => {
          thumbContainer.querySelectorAll('.thumbnail-item').forEach((t) => {
            t.classList.remove('border-secondary-container');
            t.classList.add('border-white/60');
          });
          thumb.classList.remove('border-white/60');
          thumb.classList.add('border-secondary-container');
          if (mainImg) mainImg.src = imgUrl;
        });
        thumbContainer.appendChild(thumb);
      });
    }

    if (amContainer) {
      amContainer.innerHTML = (prop.amenities || [])
        .map(
          (am) => `
        <div class="flex items-center gap-3 p-3.5 glass-card rounded-2xl">
          <div class="text-primary bg-primary-fixed/50 p-2 rounded-full w-9 h-9 flex items-center justify-center flex-shrink-0">
            <span class="material-symbols-outlined text-[18px]">check_circle</span>
          </div>
          <span class="font-body-sm text-body-sm text-on-surface font-medium">${am}</span>
        </div>`
        )
        .join('');
    }

    if (rulesContainer) {
      rulesContainer.innerHTML = (prop.rules || [])
        .map(
          (r) => `
        <li class="flex items-center gap-3 bg-white/50 p-3.5 rounded-xl border border-white/60">
          <div class="w-2.5 h-2.5 rounded-full bg-secondary-container flex-shrink-0"></div>
          <span class="font-body-sm text-body-sm text-on-surface">${r}</span>
        </li>`
        )
        .join('');
    }
  }

  function updateBreakdownUI() {
    const box = document.getElementById('calc-breakdown');
    const warn = document.getElementById('sb-date-warning');
    const btn = document.getElementById('request-booking-btn');
    if (!box || !btn || !activeProp) return;

    if (!selectedCheckIn || !selectedCheckOut) {
      box.style.display = 'none';
      btn.disabled = true;
      return;
    }

    const nights = calcNights(selectedCheckIn, selectedCheckOut);
    const minNights = Number(activeProp.min_nights || 1);

    if (nights < minNights) {
      if (warn) {
        warn.textContent = `Estadía mínima requerida: ${minNights} noche(s).`;
        warn.style.display = 'block';
      }
      box.style.display = 'none';
      btn.disabled = true;
      return;
    }

    if (hasDisabledDateInRange(selectedCheckIn, selectedCheckOut)) {
      if (warn) {
        warn.textContent = 'El rango seleccionado incluye fechas ya reservadas o bloqueadas.';
        warn.style.display = 'block';
      }
      box.style.display = 'none';
      btn.disabled = true;
      return;
    }

    if (warn) warn.style.display = 'none';

    const baseRate = Number(activeProp.base_price_per_night ?? activeProp.price_per_night ?? 150);
    const cleaningFee = Number(activeProp.cleaning_fee ?? 35);
    const taxRate = Number(activeProp.tax_rate ?? 0.13);

    const subtotal = nights * baseRate;
    const taxes = (subtotal + cleaningFee) * taxRate;
    const total = subtotal + cleaningFee + taxes;

    document.getElementById('calc-nights-text').textContent = `$${baseRate.toFixed(2)} × ${nights} ${nights === 1 ? 'noche' : 'noches'}`;
    document.getElementById('calc-subtotal-val').textContent = `$${subtotal.toFixed(2)}`;
    document.getElementById('calc-cleaning-val').textContent = `$${cleaningFee.toFixed(2)}`;
    document.getElementById('calc-tax-val').textContent = `$${taxes.toFixed(2)}`;
    document.getElementById('calc-total-val').textContent = `$${total.toFixed(2)} USD`;

    box.style.display = 'block';
    btn.disabled = activeProp.is_active === false;
  }

  function initCalendar() {
    if (typeof flatpickr === 'undefined') return;
    const lang = localStorage.getItem('preferredLang') || 'es';
    flatpickr('#date-range-picker', {
      mode: 'range',
      minDate: 'today',
      dateFormat: 'Y-m-d',
      locale: lang === 'es' && flatpickr.l10ns && flatpickr.l10ns.es ? flatpickr.l10ns.es : 'default',
      disable: disabledDates,
      onChange(selectedDates) {
        if (selectedDates.length === 2) {
          selectedCheckIn = selectedDates[0];
          selectedCheckOut = selectedDates[1];
        } else {
          selectedCheckIn = null;
          selectedCheckOut = null;
        }
        updateBreakdownUI();
      }
    });
  }

  function startHoldCountdown(secondsTotal) {
    if (holdTimerInterval) clearInterval(holdTimerInterval);
    let remaining = secondsTotal;
    const timerEl = document.getElementById('sb-hold-timer');

    const render = () => {
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `${m}:${s}`;
    };
    render();

    holdTimerInterval = setInterval(() => {
      remaining--;
      render();
      if (remaining <= 0) {
        clearInterval(holdTimerInterval);
        releaseCurrentHold();
      }
    }, 1000);
  }

  async function releaseCurrentHold() {
    if (!activeHold) return;
    const hold = activeHold;
    activeHold = null;
    if (holdTimerInterval) clearInterval(holdTimerInterval);
    try {
      await fetch(`${API_BASE}/api/webhooks/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: hold.booking.payment_provider,
          event: 'payment_expired',
          booking_id: hold.booking.id,
          payment_intent_id: hold.booking.payment_intent_id
        })
      });
    } catch (_) {}
    document.getElementById('sb-hold-step').style.display = 'none';
    document.getElementById('reservation-form').style.display = 'block';
    document.getElementById('booking-modal').style.display = 'none';
  }

  function wireCheckoutModal() {
    const modal = document.getElementById('booking-modal');
    const openBtn = document.getElementById('request-booking-btn');
    const closeBtn = document.getElementById('modal-close-btn');
    const form = document.getElementById('reservation-form');
    const holdStep = document.getElementById('sb-hold-step');
    const confirmPayBtn = document.getElementById('sb-confirm-pay-btn');
    const cancelHoldBtn = document.getElementById('sb-cancel-hold-btn');

    if (openBtn) {
      openBtn.addEventListener('click', () => {
        if (!selectedCheckIn || !selectedCheckOut || !activeProp) return;
        const nights = calcNights(selectedCheckIn, selectedCheckOut);
        const baseRate = Number(activeProp.base_price_per_night ?? 150);
        const cleaning = Number(activeProp.cleaning_fee ?? 35);
        const taxes = (nights * baseRate + cleaning) * Number(activeProp.tax_rate ?? 0.13);
        const total = nights * baseRate + cleaning + taxes;

        document.getElementById('modal-prop-title').textContent = activeProp.name || activeProp.title;
        document.getElementById('modal-dates-text').textContent = `${toIso(selectedCheckIn)} → ${toIso(selectedCheckOut)} (${nights} noches)`;
        document.getElementById('modal-total-text').textContent = `Total: $${total.toFixed(2)} USD (incl. limpieza e impuestos)`;
        document.getElementById('sb-checkout-error').style.display = 'none';
        if (holdStep) holdStep.style.display = 'none';
        if (form) form.style.display = 'block';
        if (modal) modal.style.display = 'flex';
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        if (activeHold) releaseCurrentHold();
        else if (modal) modal.style.display = 'none';
      });
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('sb-checkout-error');
        const submitBtn = document.getElementById('modal-submit-btn');
        if (errBox) errBox.style.display = 'none';
        submitBtn.disabled = true;
        submitBtn.textContent = 'Bloqueando fechas (15 min HOLD)...';

        const provider = document.querySelector('input[name="payment_provider"]:checked')?.value || 'STRIPE';
        const payload = {
          property_id: activeProp.id,
          guest_name: document.getElementById('client-name').value.trim(),
          guest_email: document.getElementById('client-email').value.trim(),
          guest_phone: document.getElementById('client-phone').value.trim(),
          guests_count: Number(document.getElementById('sb-guests-count')?.value || 2),
          check_in: toIso(selectedCheckIn),
          check_out: toIso(selectedCheckOut),
          payment_provider: provider,
          notes: document.getElementById('client-comments')?.value.trim() || ''
        };

        try {
          if (offlineMode) {
            // Static / Live Server LocalStorage Hold Fallback
            const storeRaw = localStorage.getItem('azzul_sanblas_local_db_v1');
            const store = storeRaw ? JSON.parse(storeRaw) : { bookings: [] };
            const conflict = (store.bookings || []).find(
              (b) => b.property_id === activeProp.id && ['CONFIRMED', 'HOLD'].includes(b.booking_status) && b.check_in < payload.check_out && b.check_out > payload.check_in
            );
            if (conflict) throw new Error('Lo sentimos: esas fechas ya están ocupadas en el calendario.');
            const nights = calcNights(selectedCheckIn, selectedCheckOut);
            const subtotal = nights * Number(activeProp.base_price_per_night || 150);
            const cleaning = Number(activeProp.cleaning_fee || 35);
            const taxes = (subtotal + cleaning) * Number(activeProp.tax_rate || 0.13);
            const total = Number((subtotal + cleaning + taxes).toFixed(2));
            const localBooking = {
              id: ((store.bookings || []).reduce((m, b) => Math.max(m, b.id || 0), 0) || 100) + 1,
              property_id: activeProp.id,
              property_name: activeProp.name || activeProp.title,
              source: 'DIRECT_WEB',
              guest_name: payload.guest_name,
              guest_email: payload.guest_email,
              guest_phone: payload.guest_phone,
              guests_count: payload.guests_count,
              check_in: payload.check_in,
              check_out: payload.check_out,
              nights,
              total_amount: total,
              payment_provider: provider,
              payment_status: 'PENDING',
              booking_status: 'HOLD',
              payment_intent_id: `pi_local_${Date.now()}`
            };
            store.bookings = store.bookings || [];
            store.bookings.unshift(localBooking);
            localStorage.setItem('azzul_sanblas_local_db_v1', JSON.stringify(store));
            activeHold = { booking: localBooking, hold_minutes: 15, payment_session: { payment_intent_id: localBooking.payment_intent_id } };
          } else {
            const resp = await fetch(`${API_BASE}/api/bookings/hold`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            const ct = resp.headers.get('content-type') || '';
            if (!ct.includes('application/json')) throw new Error('API no disponible');
            const resData = await resp.json();
            if (!resp.ok) {
              throw new Error(resData.error || 'No se pudieron bloquear las fechas.');
            }
            activeHold = resData;
          }

          form.style.display = 'none';
          holdStep.style.display = 'block';
          document.getElementById('sb-hold-provider-label').textContent =
            provider === 'WOMPI' ? 'Wompi El Salvador (Tarjeta Local)' : 'Stripe (Tarjeta Internacional)';
          document.getElementById('sb-hold-ref').textContent = `Reserva #${activeHold.booking.id} · Intent: ${activeHold.payment_session.payment_intent_id}`;
          document.getElementById('sb-hold-amount').textContent = `$${Number(activeHold.booking.total_amount).toFixed(2)} USD`;
          startHoldCountdown((activeHold.hold_minutes || 15) * 60);
        } catch (err) {
          if (errBox) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Bloquear Fechas y Continuar al Pago';
        }
      });
    }

    if (confirmPayBtn) {
      confirmPayBtn.addEventListener('click', async () => {
        if (!activeHold) return;
        confirmPayBtn.disabled = true;
        confirmPayBtn.textContent = 'Confirmando pago vía Webhook...';
        try {
          let b = activeHold.booking;
          if (offlineMode) {
            const storeRaw = localStorage.getItem('azzul_sanblas_local_db_v1');
            if (storeRaw) {
              const store = JSON.parse(storeRaw);
              const found = (store.bookings || []).find((x) => x.id === b.id);
              if (found) {
                found.booking_status = 'CONFIRMED';
                found.payment_status = 'PAID';
                b = found;
              }
              localStorage.setItem('azzul_sanblas_local_db_v1', JSON.stringify(store));
            }
          } else {
            const resp = await fetch(`${API_BASE}/api/webhooks/payments`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                provider: activeHold.booking.payment_provider,
                event: 'payment_succeeded',
                booking_id: activeHold.booking.id,
                payment_intent_id: activeHold.booking.payment_intent_id
              })
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Error confirmando pago');
            b = data.booking;
          }
          if (holdTimerInterval) clearInterval(holdTimerInterval);
          activeHold = null;
          window.location.href = `success.html?id=${b.id}&total=${b.total_amount}&nights=${b.nights}&client=${encodeURIComponent(b.guest_name)}&prop=${encodeURIComponent(activeProp.name || activeProp.title)}`;
        } catch (err) {
          alert(err.message);
          confirmPayBtn.disabled = false;
          confirmPayBtn.textContent = 'Confirmar Pago Seguro';
        }
      });
    }

    if (cancelHoldBtn) {
      cancelHoldBtn.addEventListener('click', releaseCurrentHold);
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const propId = parseInt(params.get('id'), 10) || 1;

    try {
      const [propResp, availResp] = await Promise.all([
        fetch(`${API_BASE}/api/properties/${propId}`),
        fetch(`${API_BASE}/api/properties/${propId}/availability`)
      ]);
      const ct = propResp.headers.get('content-type') || '';
      if (!propResp.ok || !ct.includes('application/json')) throw new Error('Property API unavailable');
      activeProp = await propResp.json();
      if (availResp.ok && (availResp.headers.get('content-type') || '').includes('application/json')) {
        const avail = await availResp.json();
        disabledDates = avail.disabled_dates || [];
      }
    } catch (_) {
      offlineMode = true;
      const offEl = document.getElementById('offline-cal-msg');
      if (offEl) offEl.style.display = 'none';
      activeProp = FALLBACK_PROPERTIES[propId] || FALLBACK_PROPERTIES[1];
      disabledDates = [];
    }

    renderPropertyDetails(activeProp);
    initCalendar();
    wireCheckoutModal();
  });
})();
