(() => {
  const API_URL = '/api/bookings';
  const WEB3FORMS_KEY = '6734da8f-5ab3-45a2-b9e8-e3924fb4f10d';
  const SLOTS = ['09:00', '14:00'];
  const HALF_DAY_ONLY_SVCS = ['bidet shower', 'tv mounting', 'tap change'];
  function isHalfDayOnly(svcName) {
    const low = String(svcName || '').toLowerCase();
    return HALF_DAY_ONLY_SVCS.some((k) => low.includes(k));
  }
  const SERVICES = [
    'Tiling', 'Kitchen Fitting', 'Door Fitting', 'Bidet Shower Fitting', 'TV Mounting', 'Tap Change',
    'Carpentry', 'Bathroom Fitting', 'Plumbing',
    'Property Maintenance', 'Refurbishments',
    'Garden Outhouse & Shed', 'Garden Slabs & Gardening', 'Other',
  ];

  const UPSELL_SVCS = [
    { slug: 'bidet-shower-fitting', name: 'Bidet Shower Fitting', img: '/assets/bidet-shower-fitting/copper-fitting.jpg', tag: '£100' },
    { slug: 'tv-mounting', name: 'TV Mounting', img: '/assets/tv-mounting/hero.jpg', tag: '£100' },
    { slug: 'tap-change', name: 'Tap Change', img: '/assets/tap-change/hero.jpg', tag: '£100' },
    { slug: 'door-fitting', name: 'Door Fitting', img: '/assets/tiling/project-doors.jpg', tag: 'Local' },
    { slug: 'plumbing', name: 'Plumbing', img: '/assets/plumbing/hero.jpg', tag: 'Local' },
    { slug: 'tiling', name: 'Tiling', img: '/assets/tiling/hero.jpg', tag: 'Local' },
    { slug: 'bathroom-fitting', name: 'Bathroom Fitting', img: '/assets/bathroom-fitting/hero.jpg', tag: 'Full' },
  ];

  const SLUG_TO_SERVICE = {
    'tiling': 'Tiling',
    'plumbing': 'Plumbing',
    'carpentry': 'Carpentry',
    'bathroom-fitting': 'Bathroom Fitting',
    'kitchen-fitting': 'Kitchen Fitting',
    'property-maintenance': 'Property Maintenance',
    'refurbishments': 'Refurbishments',
    'door-fitting': 'Door Fitting',
    'garden-outhouse-shed': 'Garden Outhouse & Shed',
    'garden-slabs-gardening': 'Garden Slabs & Gardening',
    'bidet-shower-fitting': 'Bidet Shower Fitting',
    'tv-mounting': 'TV Mounting',
    'tap-change': 'Tap Change',
  };

  function londonToday() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', hour12: false,
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const hour = map.hour === '24' ? 0 : parseInt(map.hour, 10);
    return { date: `${map.year}-${map.month}-${map.day}`, hour };
  }

  function addDays(ymd, n) {
    const d = new Date(`${ymd}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function formatSlotRange(slot, date, days) {
    if (slot === 'full') return 'Full Day (09:00–18:00)';
    if (slot === 'multi') {
      const n = days || 2;
      if (date) return `${n} Days (${formatNiceDate(date)} – ${formatNiceDate(addDays(date, n - 1))})`;
      return `${n} Full Days`;
    }
    const h = parseInt(slot.slice(0, 2), 10);
    return `${slot}–${String(h + 4).padStart(2, '0')}:00`;
  }

  function slotLabel(slot) {
    if (slot === 'full') return 'Full Day';
    if (slot === 'multi') return 'Multi-Day';
    return slot === '09:00' ? 'Morning' : 'Afternoon';
  }

  function isFullDayAvailable(date) {
    return !isSlotUnavailable(date, '09:00') && !isSlotUnavailable(date, '14:00');
  }

  function isMultiDayAvailable(startDate, numDays) {
    for (let i = 0; i < numDays; i++) {
      if (!isFullDayAvailable(addDays(startDate, i))) return false;
    }
    return true;
  }

  function isCurrentPickValid() {
    if (!state.selectedSlot) return false;
    if (state.selectedSlot === 'full') return isFullDayAvailable(state.selectedDate);
    if (state.selectedSlot === 'multi') return isMultiDayAvailable(state.selectedDate, state.selectedDays);
    return !isSlotUnavailable(state.selectedDate, state.selectedSlot);
  }

  function formatNiceDate(ymd) {
    const d = new Date(`${ymd}T12:00:00Z`);
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
    }).format(d);
  }

  function dayParts(ymd) {
    const d = new Date(`${ymd}T12:00:00Z`);
    return {
      dow: new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(d),
      num: d.getUTCDate(),
    };
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const initNow = londonToday();
  const state = {
    loaded: false,
    slots: SLOTS,
    booked: {},
    blockedDays: [],
    blockedSlots: {},
    serverDate: initNow.date,
    serverHour: initNow.hour,
    selectedDate: initNow.date,
    selectedSlot: '',
    selectedDays: 2,
    multiExpanded: false,
    selectedOption: '',
  };

  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn());

  function isSlotUnavailable(date, slot) {
    if (state.blockedDays.includes(date)) return 'off';
    if ((state.booked[date] || []).includes(slot)) return 'booked';
    if ((state.blockedSlots[date] || []).includes(slot)) return 'booked';
    if (date === state.serverDate) {
      const h = parseInt(slot.slice(0, 2), 10);
      if (h <= state.serverHour) return 'past';
    }
    if (date < state.serverDate) return 'past';
    return null;
  }

  function availableCount(date) {
    if (state.blockedDays.includes(date)) return 0;
    return state.slots.filter((s) => !isSlotUnavailable(date, s)).length;
  }

  function pickFirstOpenDate() {
    for (let i = 0; i < 14; i++) {
      const d = addDays(state.serverDate, i);
      if (availableCount(d) > 0) return d;
    }
    return state.serverDate;
  }

  function applyAvailability(data) {
    if (!data) return;
    if (Array.isArray(data.slots)) state.slots = data.slots;
    state.booked = data.booked || {};
    state.blockedDays = data.blockedDays || [];
    state.blockedSlots = data.blockedSlots || {};
    if (data.serverDate) state.serverDate = data.serverDate;
    if (typeof data.serverHour === 'number') state.serverHour = data.serverHour;
    if (!state.loaded) {
      state.loaded = true;
      state.selectedDate = pickFirstOpenDate();
    }
    if (state.selectedSlot && !isCurrentPickValid()) {
      state.selectedSlot = '';
    }
    notify();
  }

  async function refresh() {
    try {
      const res = await fetch(`${API_URL}?_=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      applyAvailability(await res.json());
    } catch {
      // ignore transient network errors
    }
  }

  function defaultPageService() {
    const slug = document.body.getAttribute('data-svc') || '';
    return SLUG_TO_SERVICE[slug] || '';
  }

  async function reserveSlot(payload) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        date: payload.date,
        slot: payload.slot,
        days: payload.days || 1,
        service: payload.service || defaultPageService(),
        name: payload.name,
        phone: payload.phone,
        email: payload.email || '',
        postcode: payload.postcode || '',
        address: payload.address || '',
        message: payload.message || '',
        page: location.pathname,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (json.availability) applyAvailability(json.availability);
    if (!res.ok) {
      const err = new Error(json.error || 'Could not book this slot. Please try another.');
      err.status = res.status;
      throw err;
    }
    return json;
  }

  function sendBookingEmail(payload) {
    return fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject: `New Confirmed Booking: ${payload.date} (${formatSlotRange(payload.slot, payload.date, payload.days)}) · ${payload.service}`,
        from_name: 'TileTapTimber Live Booking',
        replyto: payload.email || undefined,
        page: location.pathname,
        booking_date: payload.date,
        booking_time: formatSlotRange(payload.slot, payload.date, payload.days),
        booking_days: payload.days || 1,
        service: payload.service,
        name: payload.name,
        phone: payload.phone,
        email: payload.email || '',
        postcode: payload.postcode || '',
        address: payload.address || '',
        message: payload.message || '',
      }),
    }).catch(() => {});
  }

  const sectionCtrls = new Map();

  window.TTTBooking = {
    refresh,
    reserveSlot,
    formatSlotRange,
    mountInlineInto,
    openModal,
    setSectionService: (id, svc) => {
      const ctrl = sectionCtrls.get(id);
      if (ctrl && svc) ctrl.setService(svc);
    },
    getSelection: () => ({ date: state.selectedDate, slot: state.selectedSlot }),
  };

  /* =========================================================
     Reusable Compact Booking Shell (used in both #book-slot section & Popup Modal)
     ========================================================= */
  function buildBookingShell(container, initialService) {
    const pageSvc = initialService || defaultPageService();
    const isTvPage = document.body.getAttribute('data-svc') === 'tv-mounting';
    const maxDate = addDays(state.serverDate, 60);

    container.innerHTML = `
      <div class="bk__shell">
        <div class="bk__top">
          <div class="bk__title-wrap">
            <span class="bk__kicker"><i></i>Live Schedule · 09:00–13:00 &amp; 14:00–18:00</span>
            <h2 class="bk__title">Hire &amp; Book Your Visit</h2>
          </div>
          <div class="bk__controls">
            <input type="date" class="bk__date-native" data-bk-date-input min="${state.serverDate}" max="${maxDate}" value="${state.selectedDate}" aria-label="Pick any date" />
          </div>
        </div>

        <div class="bk__days" data-bk-days></div>

        <div class="bk__bar">
          <span><strong data-bk-day-label>${formatNiceDate(state.selectedDate)}</strong><span data-bk-mode-sub>${isHalfDayOnly(pageSvc) ? ' · Morning or Afternoon (4h)' : ' · Half, Full or Multi-Day'}</span></span>
          <div class="bk__legend">
            <span><i class="bk__dot bk__dot--open"></i>Open</span>
            <span><i class="bk__dot bk__dot--picked"></i>Picked</span>
            <span><i class="bk__dot bk__dot--booked"></i>Booked</span>
          </div>
        </div>

        <div data-bk-slots-wrap></div>

        <div class="bk__prompt" data-bk-prompt>
          <span>${isHalfDayOnly(pageSvc) ? 'Pick Morning (09:00–13:00) or Afternoon (14:00–18:00) above to reserve.' : 'Pick Morning, Afternoon, Full Day, or Multi-Day (2–5 days) above to reserve.'}</span>
        </div>

        <form class="bk__drawer" data-bk-form hidden novalidate>
          <div class="bk__drawer-head">
            <span class="bk__drawer-pill" data-bk-pill></span>
            <button type="button" class="bk__drawer-close" data-bk-cancel>Change slot</button>
          </div>
          <div class="bk__inputs">
            <input class="bk__input" type="text" name="name" required placeholder="Your name*" autocomplete="name" />
            <input class="bk__input" type="tel" name="phone" required placeholder="Phone / WhatsApp*" autocomplete="tel" />
            <input class="bk__input" type="text" name="postcode" required placeholder="Postcode (e.g. IG1)*" autocomplete="postal-code" />
            <input class="bk__input" type="email" name="email" placeholder="Email (optional)" autocomplete="email" />
            <div class="bk__addr-wrap">
              <div class="bk__addr-head">
                <span class="bk__addr-lbl">Full Address <small style="font-weight:400;opacity:.7;">(house/flat no., street)</small></span>
                <button type="button" class="loc-btn" data-use-location>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3m0 14v3M2 12h3m14 0h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/></svg>
                  <span>Use My Location</span>
                </button>
              </div>
              <input class="bk__input" type="text" name="address" placeholder="e.g. 14 High Street, Ilford" autocomplete="street-address" />
              <p class="loc-note" data-loc-note hidden></p>
            </div>
            <select class="bk__select bk__in-full" name="service" aria-label="Service">
              ${SERVICES.map((s) => `<option value="${esc(s)}"${s === pageSvc ? ' selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
            ${isTvPage ? `<input class="bk__input bk__in-full" type="text" name="tv_size" required placeholder="TV size in inches (e.g. 55&quot;, 65&quot;)*" />` : ''}
            <input class="bk__input bk__in-full" type="text" name="message" placeholder="Short note about the job (optional)" />
          </div>
          <button type="submit" class="btn btn--primary bk__submit" data-bk-submit>
            <span class="btn__label">Confirm &amp; Book Now</span>
          </button>
          <p class="bk__msg" data-bk-msg role="status" aria-live="polite"></p>
        </form>

        <div data-bk-done hidden></div>
      </div>
    `;

    const daysEl = container.querySelector('[data-bk-days]');
    const dateInput = container.querySelector('[data-bk-date-input]');
    const dayLabel = container.querySelector('[data-bk-day-label]');
    const slotsWrap = container.querySelector('[data-bk-slots-wrap]');
    const promptEl = container.querySelector('[data-bk-prompt]');
    const formEl = container.querySelector('[data-bk-form]');
    const svcSelect = formEl.querySelector('select[name="service"]');
    const pillEl = container.querySelector('[data-bk-pill]');
    const cancelBtn = container.querySelector('[data-bk-cancel]');
    const submitBtn = container.querySelector('[data-bk-submit]');
    const msgEl = container.querySelector('[data-bk-msg]');
    const doneEl = container.querySelector('[data-bk-done]');

    function renderShell() {
      dateInput.min = state.serverDate;
      dateInput.max = addDays(state.serverDate, 60);
      dateInput.value = state.selectedDate;
      dayLabel.textContent = formatNiceDate(state.selectedDate);

      const dayCards = [];
      for (let i = 0; i < 14; i++) {
        const ymd = addDays(state.serverDate, i);
        const p = dayParts(ymd);
        const isOff = state.blockedDays.includes(ymd);
        const open = availableCount(ymd);
        const cls = [
          'bk__day',
          ymd === state.selectedDate ? 'is-selected' : '',
          isOff ? 'is-off' : open === 0 ? 'is-full' : '',
        ].filter(Boolean).join(' ');
        const tag = isOff ? 'Off' : open === 0 ? 'Full' : `${open}`;
        dayCards.push(
          `<button type="button" class="${cls}" data-pick-date="${ymd}">
            <span class="bk__day-dow">${i === 0 ? 'Today' : p.dow}</span>
            <span class="bk__day-num">${p.num}</span>
            <span class="bk__day-dot">${tag}</span>
          </button>`
        );
      }
      daysEl.innerHTML = dayCards.join('');

      if (state.blockedDays.includes(state.selectedDate)) {
        slotsWrap.innerHTML = `
          <div class="bk__off-banner">
            <strong>Unavailable — Day Off</strong>
            Not working on ${esc(formatNiceDate(state.selectedDate))}. Please pick another date above.
          </div>`;
      } else {
        const halfCards = state.slots.map((slot) => {
          const reason = isSlotUnavailable(state.selectedDate, slot);
          const selected = !reason && state.selectedSlot === slot;
          const statusTxt = reason === 'booked' ? 'Booked' : reason === 'past' ? 'Passed' : slotLabel(slot);
          return `<button type="button" class="bk__slot${selected ? ' is-selected' : ''}" data-pick-slot="${slot}" ${reason ? 'disabled' : ''}>
            <span class="bk__slot-name">${statusTxt}</span>
            <span class="bk__slot-time">${formatSlotRange(slot)}</span>
          </button>`;
        });

        const activeSvc = (formEl && formEl.elements.service && formEl.elements.service.value) || pageSvc;
        const halfOnly = isHalfDayOnly(activeSvc);
        const modeSubEl = container.querySelector('[data-bk-mode-sub]');
        if (modeSubEl) modeSubEl.textContent = halfOnly ? ' · Morning or Afternoon (4h)' : ' · Half, Full or Multi-Day';
        if (promptEl) {
          promptEl.innerHTML = `<span>${halfOnly ? 'Pick Morning (09:00–13:00) or Afternoon (14:00–18:00) above to reserve.' : 'Pick Morning, Afternoon, Full Day, or Multi-Day (2–5 days) above to reserve.'}</span>`;
        }

        if (halfOnly) {
          slotsWrap.innerHTML = `<div class="bk__slots">${halfCards.join('')}</div>`;
        } else {
          const fullOk = isFullDayAvailable(state.selectedDate);
          const fullSel = fullOk && state.selectedSlot === 'full';
          const fullCard = `<button type="button" class="bk__slot${fullSel ? ' is-selected' : ''}" data-pick-slot="full" ${fullOk ? '' : 'disabled'}>
            <span class="bk__slot-name">${fullOk ? 'Full Day' : 'Unavailable'}</span>
            <span class="bk__slot-time">09:00–18:00</span>
          </button>`;

          const multiAny = [2, 3, 4, 5].some((n) => isMultiDayAvailable(state.selectedDate, n));
          const multiSel = multiAny && (state.selectedSlot === 'multi' || state.multiExpanded);
          const multiCard = `<button type="button" class="bk__slot${multiSel ? ' is-selected' : ''}" data-pick-slot="multi" ${multiAny ? '' : 'disabled'}>
            <span class="bk__slot-name">${multiAny ? 'Multi-Day' : 'Unavailable'}</span>
            <span class="bk__slot-time">2–5 Full Days</span>
          </button>`;

          let multiPicker = '';
          if (multiAny && (state.selectedSlot === 'multi' || state.multiExpanded)) {
            const dayBtns = [2, 3, 4, 5].map((n) => {
              const ok = isMultiDayAvailable(state.selectedDate, n);
              const active = ok && state.selectedSlot === 'multi' && state.selectedDays === n;
              const endNice = formatNiceDate(addDays(state.selectedDate, n - 1));
              return `<button type="button" class="bk__md-btn${active ? ' is-selected' : ''}" data-pick-days="${n}" ${ok ? '' : 'disabled'}>
                <strong>${n} Days</strong>
                <span>to ${esc(endNice)}</span>
              </button>`;
            }).join('');
            multiPicker = `<div class="bk__md"><span class="bk__md-lbl">How many consecutive full days? (Starting ${esc(formatNiceDate(state.selectedDate))})</span><div class="bk__md-grid">${dayBtns}</div></div>`;
          }

          slotsWrap.innerHTML = `<div class="bk__slots">${halfCards.join('')}${fullCard}${multiCard}</div>${multiPicker}`;
        }
      }

      const hasPick = isCurrentPickValid();
      if (hasPick) {
        const optSuffix = state.selectedOption ? ` · ${state.selectedOption}` : '';
        const rangeTxt = state.selectedSlot === 'multi'
          ? formatSlotRange('multi', state.selectedDate, state.selectedDays)
          : `${formatNiceDate(state.selectedDate)} · ${formatSlotRange(state.selectedSlot)}`;
        pillEl.textContent = `${rangeTxt}${optSuffix}`;
        formEl.hidden = false;
        promptEl.hidden = true;
      } else {
        formEl.hidden = true;
        promptEl.hidden = !doneEl.hidden || state.blockedDays.includes(state.selectedDate);
      }
    }

    if (formEl && formEl.elements.service) {
      formEl.elements.service.addEventListener('change', () => {
        if (isHalfDayOnly(formEl.elements.service.value) && (state.selectedSlot === 'full' || state.selectedSlot === 'multi')) {
          state.selectedSlot = '';
          state.multiExpanded = false;
        }
        notify();
      });
    }

    daysEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-date]');
      if (!btn) return;
      state.selectedDate = btn.dataset.pickDate;
      state.selectedSlot = '';
      state.multiExpanded = false;
      doneEl.hidden = true;
      msgEl.textContent = '';
      notify();
    });

    dateInput.addEventListener('change', () => {
      if (!dateInput.value) return;
      state.selectedDate = dateInput.value;
      state.selectedSlot = '';
      state.multiExpanded = false;
      doneEl.hidden = true;
      msgEl.textContent = '';
      notify();
    });

    slotsWrap.addEventListener('click', (e) => {
      const dayBtn = e.target.closest('[data-pick-days]');
      if (dayBtn && !dayBtn.disabled) {
        state.selectedSlot = 'multi';
        state.selectedDays = parseInt(dayBtn.dataset.pickDays, 10) || 2;
        state.multiExpanded = true;
        doneEl.hidden = true;
        msgEl.textContent = '';
        notify();
        return;
      }
      const btn = e.target.closest('[data-pick-slot]');
      if (!btn || btn.disabled) return;
      const picked = btn.dataset.pickSlot;
      if (picked === 'multi') {
        if (state.selectedSlot === 'multi' || state.multiExpanded) {
          state.selectedSlot = '';
          state.multiExpanded = false;
        } else {
          state.multiExpanded = true;
          const firstAvail = [2, 3, 4, 5].find((n) => isMultiDayAvailable(state.selectedDate, n));
          if (firstAvail) {
            state.selectedDays = firstAvail;
            state.selectedSlot = 'multi';
          }
        }
      } else {
        state.multiExpanded = false;
        state.selectedSlot = state.selectedSlot === picked ? '' : picked;
      }
      doneEl.hidden = true;
      msgEl.textContent = '';
      notify();
    });

    cancelBtn.addEventListener('click', () => {
      state.selectedSlot = '';
      state.multiExpanded = false;
      msgEl.textContent = '';
      notify();
    });

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      msgEl.className = 'bk__msg';
      if (!state.selectedSlot) return;
      const fd = Object.fromEntries(new FormData(formEl));
      if (!fd.name?.trim() || !fd.phone?.trim() || !fd.postcode?.trim()) {
        msgEl.textContent = 'Please enter your name, phone number, and postcode.';
        msgEl.classList.add('is-error');
        return;
      }
      const emInput = formEl.querySelector('input[name="email"]');
      if (emInput && emInput.value.trim() && !emInput.checkValidity()) {
        msgEl.textContent = 'Please enter a valid email address (or leave it blank).';
        msgEl.classList.add('is-error');
        return;
      }
      if (isTvPage && !fd.tv_size?.trim()) {
        msgEl.textContent = 'Please enter your TV size in inches (e.g. 55").';
        msgEl.classList.add('is-error');
        return;
      }
      submitBtn.disabled = true;
      msgEl.textContent = 'Confirming…';

      const bookedDate = state.selectedDate;
      const bookedSlot = state.selectedSlot;
      const bookedDays = bookedSlot === 'multi' ? state.selectedDays : 1;
      const baseSvc = fd.service || pageSvc || 'General Inquiry';
      const tvSizeClean = (fd.tv_size || '').trim();
      const extras = [tvSizeClean ? `${tvSizeClean.replace(/["”]+$/, '')}" TV` : '', state.selectedOption].filter(Boolean);
      const fullSvc = extras.length ? `${baseSvc} (${extras.join(' · ')})` : baseSvc;
      const fullMsg = [tvSizeClean ? `TV Size: ${tvSizeClean}` : '', (fd.message || '').trim()].filter(Boolean).join(' · ');
      const addrClean = (fd.address || '').trim();
      const emailClean = (fd.email || '').trim();

      try {
        await reserveSlot({
          date: bookedDate,
          slot: bookedSlot,
          days: bookedDays,
          service: fullSvc,
          name: fd.name.trim(),
          phone: fd.phone.trim(),
          email: emailClean,
          postcode: fd.postcode.trim(),
          address: addrClean,
          message: fullMsg,
        });

        sendBookingEmail({
          date: bookedDate,
          slot: bookedSlot,
          days: bookedDays,
          service: fullSvc,
          name: fd.name.trim(),
          phone: fd.phone.trim(),
          email: emailClean,
          postcode: fd.postcode.trim(),
          address: addrClean,
          message: fullMsg,
        });

        state.selectedSlot = '';
        state.multiExpanded = false;
        formEl.reset();
        const locNote = formEl.querySelector('[data-loc-note]');
        if (locNote) { locNote.hidden = true; locNote.textContent = ''; }
        if (svcSelect && pageSvc) svcSelect.value = pageSvc;
        msgEl.textContent = '';
        const rangeNice = bookedSlot === 'multi'
          ? formatSlotRange('multi', bookedDate, bookedDays)
          : `${formatNiceDate(bookedDate)} · ${formatSlotRange(bookedSlot)}`;
        const locSummary = addrClean ? `${addrClean}, ${fd.postcode.trim()}` : fd.postcode.trim();
        const waText = encodeURIComponent(
          `Hi, I booked ${rangeNice} for ${fullSvc} at ${locSummary}. Name: ${fd.name.trim()}`
        );
        const curSlug = document.body.getAttribute('data-svc') || '';
        const otherCards = UPSELL_SVCS.filter((s) => s.slug !== curSlug)
          .slice(0, 3)
          .map(
            (s) =>
              `<a class="bk__upsell-item" href="/services/${s.slug}"><span class="bk__upsell-pic"><img src="${s.img}" alt="" loading="lazy" /><span class="bk__upsell-tag">${esc(s.tag)}</span></span><span class="bk__upsell-name">${esc(s.name)}</span></a>`
          )
          .join('');
        doneEl.innerHTML = `
          <div class="bk__done">
            <div class="bk__done-top">
              <div>
                <h4>Slot Booked!</h4>
                <p><strong>${esc(rangeNice)}</strong> is now reserved.</p>
              </div>
              <a class="btn btn--secondary btn--sm" href="https://wa.me/447438709790?text=${waText}" target="_blank" rel="noopener"><img src="/assets/whatsapp-dark.svg" width="16" height="16" alt="" /><span class="btn__label">WhatsApp</span></a>
            </div>
            <div class="bk__upsell">
              <p class="bk__upsell-title">We also offer these services — tap any to view:</p>
              <div class="bk__upsell-row">${otherCards}</div>
            </div>
          </div>`;
        doneEl.hidden = false;
        submitBtn.disabled = false;
        notify();
      } catch (err) {
        msgEl.textContent = err.message || 'Could not complete booking. Please try again.';
        msgEl.classList.add('is-error');
        submitBtn.disabled = false;
        notify();
      }
    });

    listeners.add(renderShell);
    renderShell();
    return {
      setService(svc) {
        if (svcSelect && svc && SERVICES.includes(svc)) svcSelect.value = svc;
        doneEl.hidden = true;
        msgEl.textContent = '';
      },
    };
  }

  /* =========================================================
     1. Compact Live Booking Section (#book-slot or inline drop under Book a Slot)
     ========================================================= */
  function mountSection() {
    document.querySelectorAll('[data-booking-section]').forEach((host) => {
      let ctrl;
      if (host.hasAttribute('data-booking-inline-drop')) {
        ctrl = buildBookingShell(host, defaultPageService());
      } else {
        const inner = document.createElement('div');
        inner.className = 'container';
        host.appendChild(inner);
        ctrl = buildBookingShell(inner, defaultPageService());
      }
      if (host.id && ctrl) sectionCtrls.set(host.id, ctrl);
    });
  }

  document.addEventListener('click', (e) => {
    const optBtn = e.target.closest('[data-pick-option]');
    if (optBtn) {
      e.preventDefault();
      const val = optBtn.getAttribute('data-pick-option') || '';
      const already = state.selectedOption === val;
      state.selectedOption = already ? '' : val;
      document.querySelectorAll('[data-pick-option]').forEach((b) => {
        const on = b.getAttribute('data-pick-option') === state.selectedOption;
        b.classList.toggle('is-selected', on);
        b.setAttribute('aria-pressed', String(on));
      });
      const bar = document.querySelector('[data-picked-bar]');
      const barVal = document.querySelector('[data-picked-val]');
      if (bar && barVal) {
        bar.hidden = !state.selectedOption;
        barVal.textContent = state.selectedOption;
      }
      notify();
      return;
    }

    const opener = e.target.closest('[data-open-booking-drop]');
    if (opener) {
      e.preventDefault();
      const id = opener.getAttribute('data-open-booking-drop');
      const target = document.getElementById(id);
      if (!target) return;
      target.hidden = false;
      const toggleBtn = document.querySelector(`[data-toggle-booking="${id}"]`);
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'true');
        const lbl = toggleBtn.querySelector('.btn__label');
        if (lbl) lbl.textContent = 'Hide Schedule';
      }
      refresh();
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return;
    }

    const toggle = e.target.closest('[data-toggle-booking]');
    if (!toggle) return;
    e.preventDefault();
    const target = document.getElementById(toggle.getAttribute('data-toggle-booking'));
    if (!target) return;
    const willOpen = target.hidden;
    target.hidden = !willOpen;
    toggle.setAttribute('aria-expanded', String(willOpen));
    const lbl = toggle.querySelector('.btn__label');
    if (lbl) lbl.textContent = willOpen ? 'Hide Schedule' : 'Hire & Book Now';
    if (willOpen) {
      refresh();
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  });

  /* =========================================================
     1b. Compact Live Booking Popup Modal (for Homepage Service Cards)
     ========================================================= */
  let modalEl = null;
  let modalCtrl = null;

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.className = 'bk-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Book a Time Slot');
    modalEl.setAttribute('data-lenis-prevent', '');
    modalEl.hidden = true;
    modalEl.innerHTML = `
      <div class="bk-modal__scrim" data-bk-modal-close></div>
      <div class="bk-modal__card">
        <button type="button" class="bk-modal__close" data-bk-modal-close aria-label="Close">&times;</button>
        <div data-bk-modal-body></div>
      </div>
    `;
    document.body.appendChild(modalEl);
    modalCtrl = buildBookingShell(modalEl.querySelector('[data-bk-modal-body]'), '');

    const closeModal = () => {
      modalEl.hidden = true;
      document.documentElement.style.overflow = '';
    };
    modalEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-bk-modal-close]')) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modalEl.hidden) closeModal();
    });
  }

  function openModal(serviceName) {
    ensureModal();
    if (modalCtrl && serviceName) modalCtrl.setService(serviceName);
    modalEl.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    refresh();
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-booking]');
    if (!trigger) return;
    e.preventDefault();
    openModal(trigger.getAttribute('data-open-booking') || '');
  });

  /* =========================================================
     2. Compact Collapsible Slot Picker inside Quote/Contact forms & Hero Popup
     ========================================================= */
  function mountInlineInto(form) {
    if (!form || form.querySelector('[data-bk-inline]')) return;
    const fieldsWrap = form.querySelector('.form__fields');
    if (!fieldsWrap) return;

    const box = document.createElement('div');
    box.className = 'bk-inline';
    box.setAttribute('data-bk-inline', '');
    box.innerHTML = `
      <button type="button" class="bk-inline__toggle" data-bk-in-toggle aria-expanded="false">
        <span data-bk-in-label>Add Date &amp; Time Slot <small style="font-weight:400;opacity:.6">(optional)</small></span>
        <img class="bk-inline__chev" src="/assets/chevron-18.svg" width="16" height="16" alt="" />
      </button>
      <div class="bk-inline__body">
        <div class="bk-inline__row">
          <input type="date" class="bk-inline__date" data-bk-in-date min="${state.serverDate}" max="${addDays(state.serverDate, 60)}" value="${state.selectedDate}" aria-label="Preferred booking date" />
          <button type="button" class="bk-inline__clear" data-bk-in-clear hidden>Clear</button>
        </div>
        <div data-bk-in-slots></div>
      </div>
      <input type="hidden" name="booking_date" value="" />
      <input type="hidden" name="booking_slot" value="" />
      <input type="hidden" name="booking_days" value="1" />
    `;

    const msgField = fieldsWrap.querySelector('.field--area');
    if (msgField) fieldsWrap.insertBefore(box, msgField);
    else fieldsWrap.appendChild(box);

    const toggleBtn = box.querySelector('[data-bk-in-toggle]');
    const labelEl = box.querySelector('[data-bk-in-label]');
    const dateEl = box.querySelector('[data-bk-in-date]');
    const slotsEl = box.querySelector('[data-bk-in-slots]');
    const clearBtn = box.querySelector('[data-bk-in-clear]');
    const hiddenDate = box.querySelector('input[name="booking_date"]');
    const hiddenSlot = box.querySelector('input[name="booking_slot"]');
    const hiddenDays = box.querySelector('input[name="booking_days"]');

    form.addEventListener('change', (e) => {
      if (e.target && e.target.name === 'service') {
        if (isHalfDayOnly(e.target.value) && (state.selectedSlot === 'full' || state.selectedSlot === 'multi')) {
          state.selectedSlot = '';
          state.multiExpanded = false;
        }
        renderInline();
      }
    });

    toggleBtn.addEventListener('click', () => {
      const open = box.classList.toggle('is-open');
      toggleBtn.setAttribute('aria-expanded', String(open));
      if (open) refresh();
    });

    function renderInline() {
      if (!box.isConnected) { listeners.delete(renderInline); return; }
      dateEl.min = state.serverDate;
      dateEl.max = addDays(state.serverDate, 60);
      dateEl.value = state.selectedDate;

      const hasValidPick = isCurrentPickValid();
      hiddenDate.value = hasValidPick ? state.selectedDate : '';
      hiddenSlot.value = hasValidPick ? state.selectedSlot : '';
      hiddenDays.value = hasValidPick && state.selectedSlot === 'multi' ? String(state.selectedDays) : '1';
      clearBtn.hidden = !hasValidPick;

      const pickText = hasValidPick
        ? (state.selectedSlot === 'multi'
            ? formatSlotRange('multi', state.selectedDate, state.selectedDays)
            : `${formatNiceDate(state.selectedDate)} · ${formatSlotRange(state.selectedSlot)}`)
        : '';

      labelEl.innerHTML = hasValidPick
        ? `<span class="bk-inline__toggle-val">${esc(pickText)}</span>`
        : `Add Date &amp; Time Slot <small style="font-weight:400;opacity:.6">(optional)</small>`;

      if (state.blockedDays.includes(state.selectedDate)) {
        slotsEl.innerHTML = `<div class="bk-inline__off">Day Off — not working on ${esc(formatNiceDate(state.selectedDate))}. Pick another date.</div>`;
      } else {
        const checkedSvc = form.querySelector('input[name="service"]:checked');
        const inlineHalfOnly = isHalfDayOnly((checkedSvc && checkedSvc.value) || defaultPageService());
        const btns = state.slots.map((slot) => {
          const reason = isSlotUnavailable(state.selectedDate, slot);
          const selected = !reason && state.selectedSlot === slot;
          return `<button type="button" class="bk-inline__slot${selected ? ' is-selected' : ''}" data-in-slot="${slot}" ${reason ? 'disabled' : ''}>${slotLabel(slot)} · ${formatSlotRange(slot)}</button>`;
        });
        if (!inlineHalfOnly) {
          const fullOk = isFullDayAvailable(state.selectedDate);
          btns.push(`<button type="button" class="bk-inline__slot${fullOk && state.selectedSlot === 'full' ? ' is-selected' : ''}" data-in-slot="full" ${fullOk ? '' : 'disabled'}>Full Day · 09:00–18:00</button>`);
          for (const n of [2, 3]) {
            const ok = isMultiDayAvailable(state.selectedDate, n);
            const sel = ok && state.selectedSlot === 'multi' && state.selectedDays === n;
            btns.push(`<button type="button" class="bk-inline__slot${sel ? ' is-selected' : ''}" data-in-days="${n}" ${ok ? '' : 'disabled'}>${n} Full Days</button>`);
          }
        }
        slotsEl.innerHTML = `<div class="bk-inline__slots">${btns.join('')}</div>`;
      }
    }

    dateEl.addEventListener('change', () => {
      if (!dateEl.value) return;
      state.selectedDate = dateEl.value;
      state.selectedSlot = '';
      state.multiExpanded = false;
      notify();
    });

    slotsEl.addEventListener('click', (e) => {
      const dBtn = e.target.closest('[data-in-days]');
      if (dBtn && !dBtn.disabled) {
        const n = parseInt(dBtn.dataset.inDays, 10);
        if (state.selectedSlot === 'multi' && state.selectedDays === n) {
          state.selectedSlot = '';
        } else {
          state.selectedSlot = 'multi';
          state.selectedDays = n;
          box.classList.remove('is-open');
          toggleBtn.setAttribute('aria-expanded', 'false');
        }
        notify();
        return;
      }
      const btn = e.target.closest('[data-in-slot]');
      if (!btn || btn.disabled) return;
      state.selectedSlot = state.selectedSlot === btn.dataset.inSlot ? '' : btn.dataset.inSlot;
      if (state.selectedSlot) {
        box.classList.remove('is-open');
        toggleBtn.setAttribute('aria-expanded', 'false');
      }
      notify();
    });

    clearBtn.addEventListener('click', () => {
      state.selectedSlot = '';
      notify();
    });

    form.addEventListener('reset', () => {
      state.selectedSlot = '';
      box.classList.remove('is-open');
      toggleBtn.setAttribute('aria-expanded', 'false');
      setTimeout(notify, 0);
    });

    listeners.add(renderInline);
    renderInline();
  }

  function mountInlineFormPickers() {
    document.querySelectorAll('[data-form]:not([data-no-inline-booking])').forEach(mountInlineInto);
  }

  function initServiceGalleries() {
    document.querySelectorAll('[data-sg]').forEach((root) => {
      const mainImg = root.querySelector('[data-sg-main]');
      const countEl = root.querySelector('[data-sg-count]');
      const capEl = root.querySelector('[data-sg-cap]');
      const stage = root.querySelector('[data-sg-stage]');
      const strip = root.querySelector('.sg__strip');
      const thumbs = [...root.querySelectorAll('[data-sg-th]')];
      if (!mainImg || !thumbs.length) return;

      let autoBtn = root.querySelector('[data-sg-auto]');
      let progEl = root.querySelector('[data-sg-prog]');
      if (stage && !progEl) {
        const progWrap = document.createElement('span');
        progWrap.className = 'sg__prog';
        progWrap.setAttribute('aria-hidden', 'true');
        progEl = document.createElement('i');
        progEl.setAttribute('data-sg-prog', '');
        progWrap.appendChild(progEl);
        stage.appendChild(progWrap);
      }

      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const INTERVAL = 3600;
      let idx = 0;
      let playing = !prefersReduced;
      let timer = null;
      let swapTimer = null;

      if (autoBtn) {
        autoBtn.setAttribute('aria-pressed', String(playing));
        const sp = autoBtn.querySelector('span');
        if (sp) sp.textContent = playing ? 'Auto' : 'Paused';
      }

      const restartProg = () => {
        if (!progEl) return;
        progEl.style.transition = 'none';
        progEl.style.width = '0%';
        void progEl.offsetWidth;
        if (playing && document.visibilityState !== 'hidden') {
          progEl.style.transition = `width ${INTERVAL}ms linear`;
          progEl.style.width = '100%';
        }
      };

      const schedule = () => {
        clearTimeout(timer);
        if (!playing || document.visibilityState === 'hidden') {
          restartProg();
          return;
        }
        restartProg();
        timer = setTimeout(() => show(idx + 1, false, true), INTERVAL);
      };

      const setPlaying = (on) => {
        playing = on;
        if (autoBtn) {
          autoBtn.setAttribute('aria-pressed', String(on));
          const sp = autoBtn.querySelector('span');
          if (sp) sp.textContent = on ? 'Auto' : 'Paused';
        }
        schedule();
      };

      const show = (nextIdx, userInitiated, animate) => {
        idx = (nextIdx + thumbs.length) % thumbs.length;
        const btn = thumbs[idx];
        clearTimeout(swapTimer);
        const swap = () => {
          mainImg.src = btn.dataset.src || '';
          mainImg.alt = btn.dataset.alt || '';
          mainImg.style.objectPosition = btn.dataset.pos || 'center center';
          mainImg.classList.remove('is-fading', 'is-zoom');
          void mainImg.offsetWidth;
          if (!prefersReduced) mainImg.classList.add('is-zoom');
        };
        if (animate && !prefersReduced) {
          mainImg.classList.add('is-fading');
          swapTimer = setTimeout(swap, 150);
        } else {
          swap();
        }
        if (countEl) countEl.textContent = `${idx + 1} / ${thumbs.length}`;
        if (capEl) capEl.textContent = btn.dataset.cap || '';
        thumbs.forEach((t, i) => t.classList.toggle('is-on', i === idx));
        if (strip) {
          const targetLeft = btn.offsetLeft - (strip.clientWidth / 2) + (btn.clientWidth / 2);
          strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
        } else if (userInitiated) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
        schedule();
      };

      thumbs.forEach((btn, i) => btn.addEventListener('click', () => show(i, true, true)));
      const prevBtn = root.querySelector('[data-sg-prev]');
      const nextBtn = root.querySelector('[data-sg-next]');
      if (prevBtn) prevBtn.addEventListener('click', () => show(idx - 1, true, true));
      if (nextBtn) nextBtn.addEventListener('click', () => show(idx + 1, true, true));
      if (autoBtn) autoBtn.addEventListener('click', () => setPlaying(!playing));

      if (stage) {
        let startX = 0;
        stage.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; clearTimeout(timer); }, { passive: true });
        stage.addEventListener('touchend', (e) => {
          const dx = e.changedTouches[0].clientX - startX;
          if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1), true, true);
          else schedule();
        }, { passive: true });
      }

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') clearTimeout(timer);
        else schedule();
      });

      if (!prefersReduced) {
        requestAnimationFrame(() => mainImg.classList.add('is-zoom'));
      }
      schedule();
    });
  }

  function initRealWorkLightbox() {
    const items = [...document.querySelectorAll('[data-rw-open]')];
    if (!items.length) return;
    let lb = document.getElementById('rw-lb');
    if (!lb) {
      lb = document.createElement('div');
      lb.className = 'rw-lb';
      lb.id = 'rw-lb';
      lb.hidden = true;
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.setAttribute('aria-label', 'Full size photo viewer');
      lb.setAttribute('data-lenis-prevent', '');
      lb.innerHTML = `
        <div class="rw-lb__top">
          <span id="rw-lb-count">1 / ${items.length}</span>
          <button type="button" class="rw-lb__close" id="rw-lb-close" aria-label="Close">&times;</button>
        </div>
        <div class="rw-lb__stage" id="rw-lb-stage">
          <img id="rw-lb-img" src="" alt="" />
          <button type="button" class="rw-lb__nav rw-lb__nav--prev" id="rw-lb-prev" aria-label="Previous photo">&#8249;</button>
          <button type="button" class="rw-lb__nav rw-lb__nav--next" id="rw-lb-next" aria-label="Next photo">&#8250;</button>
        </div>
        <p class="rw-lb__cap" id="rw-lb-cap"></p>
      `;
      document.body.appendChild(lb);
    }
    const lbImg = lb.querySelector('#rw-lb-img');
    const lbCount = lb.querySelector('#rw-lb-count');
    const lbCap = lb.querySelector('#rw-lb-cap');
    const lbStage = lb.querySelector('#rw-lb-stage');
    let lbIdx = 0;

    const openLb = (i) => {
      lbIdx = (i + items.length) % items.length;
      const img = items[lbIdx].querySelector('img');
      if (!img) return;
      lbImg.src = img.getAttribute('src') || '';
      lbImg.alt = img.getAttribute('alt') || '';
      lbCount.textContent = `${lbIdx + 1} / ${items.length}`;
      lbCap.textContent = img.getAttribute('alt') || '';
      lb.hidden = false;
      document.documentElement.style.overflow = 'hidden';
    };
    const closeLb = () => {
      lb.hidden = true;
      document.documentElement.style.overflow = '';
    };

    items.forEach((el, i) => {
      el.addEventListener('click', () => openLb(i));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLb(i); }
      });
    });
    lb.querySelector('#rw-lb-close').addEventListener('click', closeLb);
    lb.querySelector('#rw-lb-prev').addEventListener('click', () => openLb(lbIdx - 1));
    lb.querySelector('#rw-lb-next').addEventListener('click', () => openLb(lbIdx + 1));
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
    document.addEventListener('keydown', (e) => {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLb();
      else if (e.key === 'ArrowLeft') openLb(lbIdx - 1);
      else if (e.key === 'ArrowRight') openLb(lbIdx + 1);
    });
    let sx = 0;
    lbStage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    lbStage.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) openLb(lbIdx + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }

  function initQuoteDropdowns() {
    const WEB3FORMS_KEY = '6734da8f-5ab3-45a2-b9e8-e3924fb4f10d';

    const setQuoteOpen = (id, open, scroll) => {
      const box = document.getElementById(id);
      if (!box) return;
      box.hidden = !open;
      const btn = document.querySelector(`[data-toggle-quote="${id}"]`);
      if (btn) {
        btn.setAttribute('aria-expanded', String(open));
        const lbl = btn.querySelector('.btn__label');
        if (lbl) lbl.textContent = open ? 'Close Quote Form' : 'Get Free Quote';
      }
      if (open && scroll) {
        requestAnimationFrame(() => {
          if (window.lenis) window.lenis.scrollTo(box, { offset: -96 });
          else box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    };

    document.addEventListener('click', (e) => {
      const opener = e.target.closest('[data-open-quote-drop]');
      if (opener) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setQuoteOpen(opener.getAttribute('data-open-quote-drop'), true, true);
        return;
      }
      const toggle = e.target.closest('[data-toggle-quote]');
      if (toggle) {
        e.preventDefault();
        const id = toggle.getAttribute('data-toggle-quote');
        const box = document.getElementById(id);
        setQuoteOpen(id, box ? box.hidden : true, true);
        return;
      }
      const closer = e.target.closest('[data-close-quote]');
      if (closer) {
        e.preventDefault();
        setQuoteOpen(closer.getAttribute('data-close-quote'), false, false);
      }
    }, true);

    document.querySelectorAll('[data-quote-drop-form]').forEach((form) => {
      const status = form.querySelector('.qd-status');
      const submitBtn = form.querySelector('button[type="submit"]');
      const reqInputs = [...form.querySelectorAll('input[required]')];

      const checkInput = (inp) => {
        const ok = inp.checkValidity() && inp.value.trim() !== '';
        const wrap = inp.closest('.qd-field');
        if (wrap) wrap.classList.toggle('is-invalid', !ok);
        return ok;
      };
      const emailInp = form.querySelector('input[name="email"]');
      const checkOptEmail = () => {
        if (!emailInp) return true;
        const ok = !emailInp.value.trim() || emailInp.checkValidity();
        const wrap = emailInp.closest('.qd-field');
        if (wrap) wrap.classList.toggle('is-invalid', !ok);
        return ok;
      };
      reqInputs.forEach((inp) => {
        inp.addEventListener('input', () => {
          const wrap = inp.closest('.qd-field');
          if (wrap && wrap.classList.contains('is-invalid')) checkInput(inp);
        });
      });
      if (emailInp) {
        emailInp.addEventListener('input', () => {
          const wrap = emailInp.closest('.qd-field');
          if (wrap && wrap.classList.contains('is-invalid')) checkOptEmail();
        });
      }

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const allOk = reqInputs.map(checkInput).every(Boolean);
        const emailOk = checkOptEmail();
        if (status) status.className = 'form__status qd-status';
        if (!allOk) {
          if (status) {
            status.textContent = 'Please fill in Name, Phone and Postcode.';
            status.classList.add('is-error');
          }
          return;
        }
        if (!emailOk) {
          if (status) {
            status.textContent = 'Please enter a valid email address (or leave it blank).';
            status.classList.add('is-error');
          }
          return;
        }
        const data = Object.fromEntries(new FormData(form));
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.classList.add('is-loading');
        }
        if (status) status.textContent = 'Sending quote request…';

        const jobTypeKey = Object.keys(data).find((k) => /(_type|_brand)$/.test(k) && data[k]);
        const quoteSaveReq = fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            type: 'quote',
            service: data.service || 'Free Quote Request',
            jobType: jobTypeKey ? data[jobTypeKey] : '',
            name: data.name || '',
            phone: data.phone || '',
            email: data.email || '',
            postcode: data.postcode || '',
            address: data.address || '',
            message: data.message || '',
            page: location.pathname,
          }),
        }).then((r) => r.json()).catch(() => ({ ok: false }));

        const web3Req = fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            access_key: WEB3FORMS_KEY,
            subject: `New quote request: ${data.service || 'Free Quote'}`,
            from_name: 'Sahab website',
            replyto: data.email || undefined,
            page: location.pathname,
            ...data,
          }),
        }).then((r) => r.json()).catch(() => ({ success: false }));

        Promise.all([quoteSaveReq, web3Req])
          .then(([qRes, wRes]) => {
            if (!qRes.ok && !wRes.success) throw new Error('Send failed');
            if (status) {
              status.textContent = "Thanks! Your free quote request has been sent. We'll be in touch soon.";
              status.classList.add('is-ok');
            }
            form.reset();
            const locNote = form.querySelector('[data-loc-note]');
            if (locNote) { locNote.hidden = true; locNote.textContent = ''; }
          })
          .catch(() => {
            if (status) {
              status.innerHTML = 'Sorry, that didn\'t send. Please call <a href="tel:+447438709790">+44 7438 709790</a> or WhatsApp us.';
              status.classList.add('is-error');
            }
          })
          .finally(() => {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.classList.remove('is-loading');
            }
          });
      });
    });
  }

  /* =========================================================
     Shared "Use My Location" GPS + UK Reverse Geocode Helper
     ========================================================= */
  function initLocationButtons() {
    if (window.__tttLocBound) return;
    window.__tttLocBound = true;

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-use-location]');
      if (!btn || btn.disabled) return;
      e.preventDefault();
      const form = btn.closest('form') || document;
      const addrEl = form.querySelector('input[name="address"]');
      const pcEl = form.querySelector('input[name="postcode"]');
      const noteEl = form.querySelector('[data-loc-note]');
      const labelSpan = btn.querySelector('span');
      const origLabel = labelSpan ? labelSpan.textContent : 'Use My Location';

      const setNote = (text, cls) => {
        if (!noteEl) return;
        noteEl.textContent = text;
        noteEl.className = `loc-note${cls ? ' ' + cls : ''}`;
        noteEl.hidden = !text;
      };

      if (!navigator.geolocation) {
        setNote('Location is not supported by your browser — please type your address.', 'is-err');
        return;
      }

      btn.disabled = true;
      if (labelSpan) labelSpan.textContent = 'Locating…';
      setNote('Detecting your current location…', '');

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const { latitude: lat, longitude: lon } = pos.coords;
            const [pcRes, nomRes] = await Promise.all([
              fetch(`https://api.postcodes.io/postcodes?lon=${encodeURIComponent(lon)}&lat=${encodeURIComponent(lat)}&limit=1`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
              fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&addressdetails=1`, {
                headers: { Accept: 'application/json' },
              })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            ]);

            const pcHit = pcRes && Array.isArray(pcRes.result) && pcRes.result[0] ? pcRes.result[0] : null;
            const a = (nomRes && nomRes.address) || {};
            const postcode = (pcHit && pcHit.postcode) || a.postcode || '';

            const line1 = [a.house_number, a.road || a.pedestrian || a.footway || a.residential].filter(Boolean).join(' ').trim();
            const area = a.suburb || a.neighbourhood || a.quarter || a.village || a.town || '';
            const city = a.city || a.county || (pcHit && pcHit.admin_district) || '';
            const parts = [];
            for (const p of [line1, area, city]) {
              if (!p) continue;
              if (!parts.some((x) => x.toLowerCase() === p.toLowerCase())) parts.push(p);
            }
            const fullAddr = parts.join(', ') || (nomRes && nomRes.display_name ? nomRes.display_name.split(',').slice(0, 3).join(',').trim() : '');

            if (pcEl && postcode) {
              pcEl.value = postcode;
              pcEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (addrEl && (fullAddr || postcode)) {
              addrEl.value = fullAddr || postcode;
              addrEl.dispatchEvent(new Event('input', { bubbles: true }));
              addrEl.focus();
            }

            if (fullAddr || postcode) {
              setNote('Location filled — please check or add your house/flat number above.', 'is-ok');
            } else {
              setNote('Could not read street address — please type it manually.', 'is-err');
            }
          } catch {
            setNote('Could not look up your address — please type it manually.', 'is-err');
          } finally {
            btn.disabled = false;
            if (labelSpan) labelSpan.textContent = origLabel;
          }
        },
        (err) => {
          btn.disabled = false;
          if (labelSpan) labelSpan.textContent = origLabel;
          if (err && err.code === 1) {
            setNote('Location access was denied — please type your address manually.', 'is-err');
          } else {
            setNote('Could not detect your location — please type your address manually.', 'is-err');
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
      );
    });
  }

  function trackPageVisit() {
    if (window.__tttVisitTracked) return;
    const p = location.pathname || '/';
    if (p.startsWith('/admin') || p.startsWith('/brand') || p.startsWith('/ad') || navigator.webdriver) return;
    window.__tttVisitTracked = true;
    try {
      let isNewSession = true;
      try {
        isNewSession = !sessionStorage.getItem('ttt_v_sess');
        sessionStorage.setItem('ttt_v_sess', '1');
      } catch { /* ignore private mode */ }
      const params = new URLSearchParams(location.search);
      const utm = params.get('utm_source') || params.get('ref') || '';
      const device = (window.innerWidth <= 820 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) ? 'mobile' : 'desktop';
      fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'visit',
          page: p,
          referrer: document.referrer || '',
          utm,
          isNewSession,
          device,
        }),
        keepalive: true,
      }).catch(() => {});
    } catch { /* ignore */ }
  }

  const boot = () => {
    trackPageVisit();
    initLocationButtons();
    initServiceGalleries();
    initRealWorkLightbox();
    initQuoteDropdowns();
    mountSection();
    mountInlineFormPickers();
    // Only fetch live schedule on load if a booking calendar is actually visible on screen;
    // hidden booking dropdowns fetch on-demand when the user clicks "Hire & Book Now".
    if (document.querySelector('[data-booking-section]:not([hidden]), .bk-inline')) {
      refresh();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
