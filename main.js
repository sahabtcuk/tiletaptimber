(() => {
  // Paste the Web3Forms access key here (from web3forms.com, sent to tiletaptimber@gmail.com).
  const WEB3FORMS_KEY = "6734da8f-5ab3-45a2-b9e8-e3924fb4f10d";
  // Web3Forms emails each request to the business inbox; also save privately to Admin Quotations.
  const sendLead = (data) => {
    const jobTypeKey = Object.keys(data || {}).find((k) => /(_type|_brand)$/.test(k) && data[k]);
    const saveQuote = fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        type: "quote",
        service: data.service || "Free Quote Request",
        jobType: jobTypeKey ? data[jobTypeKey] : "",
        name: data.name || "",
        phone: data.phone || "",
        email: data.email || "",
        postcode: data.postcode || "",
        address: data.address || "",
        message: data.message || "",
        page: location.pathname,
      }),
    }).then((r) => r.json()).catch(() => ({ ok: false }));

    const sendEmail = fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject: `New quote request: ${data.service || "Website form"}`,
        from_name: "Sahab website",
        replyto: data.email || undefined,
        page: location.pathname,
        ...data,
      }),
    }).then((r) => r.json()).catch(() => ({ success: false }));

    return Promise.all([saveQuote, sendEmail]).then(([qRes, wRes]) => {
      if (!qRes.ok && !wRes.success) throw new Error(wRes.message || "Send failed");
      return { success: true, quote: qRes.quote };
    });
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const hasGsap = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";

  /* ---------- Button arrow reveal: add an arrow to every text button ---------- */
  const ARROW = '<svg viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.querySelectorAll(".btn").forEach((btn) => {
    if (!btn.textContent.trim()) return; // icon-only buttons stay as they are
    const a = document.createElement("span");
    a.className = "btn__arrow";
    a.setAttribute("aria-hidden", "true");
    a.innerHTML = ARROW;
    btn.appendChild(a);
  });

  /* ---------- Split headings into masked words ---------- */
  document.querySelectorAll("[data-split]").forEach((el) => {
    const html = el.innerHTML.split(/(<br\s*\/?>)/i);
    el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
    el.innerHTML = html
      .map((chunk) =>
        /^<br/i.test(chunk)
          ? chunk
          : chunk
              .split(/\s+/)
              .filter(Boolean)
              .map((w) => `<span class="line" aria-hidden="true"><span>${w}</span></span>`)
              .join(" ")
      )
      .join("");
  });

  /* ---------- Navigation: scrolled state, hide on scroll down, dropdowns ---------- */
  const nav = document.querySelector("[data-nav]");
  let lastY = 0;
  const onScroll = (y) => {
    nav.classList.toggle("is-scrolled", y > 16);
    const goingDown = y > lastY + 2;
    const goingUp = y < lastY - 2;
    if (goingDown && y > 240 && !nav.querySelector(".is-open") && !document.documentElement.classList.contains("menu-open")) nav.classList.add("is-hidden");
    else if (goingUp || y < 240) nav.classList.remove("is-hidden");
    lastY = y;
  };

  document.querySelectorAll(".has-menu").forEach((item) => {
    const btn = item.querySelector("button");
    let t;
    const open = (v) => {
      item.classList.toggle("is-open", v);
      btn.setAttribute("aria-expanded", String(v));
    };
    if (finePointer && !item.hasAttribute("data-click-only")) {
      item.addEventListener("mouseenter", () => { clearTimeout(t); open(true); });
      item.addEventListener("mouseleave", () => { t = setTimeout(() => open(false), 120); });
    }
    btn.addEventListener("click", () => open(!item.classList.contains("is-open")));
    item.addEventListener("focusout", (e) => { if (!item.contains(e.relatedTarget)) open(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
  });

  /* ---------- Magnetic buttons ---------- */
  if (finePointer && !reduce && hasGsap) {
    document.querySelectorAll("[data-magnetic]").forEach((el) => {
      const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "power3.out" });
      const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "power3.out" });
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
      });
      el.addEventListener("mouseleave", () => { xTo(0); yTo(0); });
    });
  }

  /* ---------- Count-up numbers ---------- */
  const countUp = (el) => {
    const target = +el.dataset.count;
    if (reduce || !hasGsap) { el.textContent = target; return; }
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: target > 20 ? 2 : 1.4,
      ease: "power3.out",
      onUpdate: () => (el.textContent = Math.round(obj.v)),
    });
  };

  /* ---------- Nav Services dropdown: jump to the matching service card ---------- */
  document.querySelectorAll(".nav .svc[data-card]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const i = +link.dataset.card;
      const stack = document.querySelector("[data-stack]");
      if (!stack) return; // sub-pages: follow the link instead
      const cards = stack.querySelectorAll(".card");
      if (!cards[i]) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      link.closest(".has-menu").classList.remove("is-open");
      // cards are sticky, so measure from the stack instead of the (stuck) card itself
      const gap = parseFloat(getComputedStyle(stack).rowGap) || 0;
      const stickTop = parseFloat(getComputedStyle(cards[i]).top) || 0;
      const y = stack.getBoundingClientRect().top + window.scrollY + i * (cards[0].offsetHeight + gap) - stickTop;
      window.lenis ? window.lenis.scrollTo(y) : window.scrollTo({ top: y, behavior: "smooth" });
    }, true);
  });

  /* ---------- Hero service picker + Ask Quote ---------- */
  const pick = document.querySelector("[data-pick]");
  let chosenService = "";
  if (pick) {
    const pbtn = pick.querySelector(".pick__btn");
    const label = pick.querySelector(".pick__label");
    const opts = [...pick.querySelectorAll(".tile")];
    const ti = pick.querySelector(".pick__ti");
    // Phones: the menu opens as a bottom sheet (same look as the quote form's service sheet).
    // It moves to <body> while open so the hero's animated (transformed) parents can't trap it.
    const menu = pick.querySelector(".pick__menu");
    const onPhone = window.matchMedia("(max-width: 720px)");
    let sheet, sheetTimer;
    const sheetOpen = (v) => {
      if (!sheet) {
        sheet = document.createElement("div");
        sheet.className = "svc-pick__layer";
        sheet.setAttribute("role", "dialog");
        sheet.setAttribute("aria-modal", "true");
        sheet.setAttribute("aria-label", "Choose a service");
        sheet.innerHTML = '<div class="svc-pick__scrim"></div><div class="svc-pick__panel"><div class="svc-pick__head"><p>Choose a service</p><button type="button" class="svc-pick__x" aria-label="Close">&times;</button></div></div>';
        sheet.querySelector(".svc-pick__x").addEventListener("click", () => { setOpen(false); pbtn.focus({ preventScroll: true }); });
      }
      clearTimeout(sheetTimer);
      if (v) {
        menu.setAttribute("data-lenis-prevent", "");
        sheet.querySelector(".svc-pick__panel").appendChild(menu);
        document.body.appendChild(sheet);
        window.lenis && window.lenis.stop();
        document.documentElement.style.overflow = "hidden";
        sheet.offsetHeight; // start below the screen, then slide up
        sheet.classList.add("is-open");
      } else if (sheet.classList.contains("is-open")) {
        sheet.classList.remove("is-open");
        document.documentElement.style.overflow = "";
        window.lenis && window.lenis.start();
        sheetTimer = setTimeout(() => { pbtn.after(menu); sheet.remove(); }, 460);
      }
    };
    const setOpen = (v) => {
      pick.classList.toggle("is-open", v);
      pbtn.setAttribute("aria-expanded", String(v));
      if (onPhone.matches || (sheet && sheet.isConnected)) sheetOpen(v);
      if (v) {
        const first = opts.find((o) => o.getAttribute("aria-selected") === "true") || opts[0];
        setTimeout(() => first.focus({ preventScroll: true }), onPhone.matches ? 300 : 0);
      }
    };
    onPhone.addEventListener("change", () => setOpen(false));
    pbtn.addEventListener("click", () => setOpen(!pick.classList.contains("is-open")));

    // Lock the field's width to the longest option (icon + text + arrow),
    // so it never resizes when the selection changes. Phones keep the full-width field.
    const sizePick = () => {
      pick.style.width = "";
      if (window.matchMedia("(max-width: 720px)").matches) return;
      const probe = pbtn.cloneNode(true);
      probe.style.cssText = "position:absolute;left:-9999px;top:0;width:auto;visibility:hidden;";
      const pl = probe.querySelector(".pick__label");
      pl.style.flex = "none";
      pl.style.overflow = "visible";
      probe.querySelector(".pick__ti").style.display = "grid";
      pick.appendChild(probe);
      let widest = 0;
      [label.textContent, ...opts.map((o) => o.dataset.value)].forEach((t) => {
        pl.textContent = t;
        widest = Math.max(widest, probe.getBoundingClientRect().width);
      });
      probe.remove();
      pick.style.width = `${Math.ceil(widest)}px`;
    };
    sizePick();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizePick);
    window.addEventListener("resize", sizePick);

    opts.forEach((opt, i) => {
      opt.addEventListener("click", () => {
        chosenService = opt.dataset.value;
        opts.forEach((o) => o.setAttribute("aria-selected", String(o === opt)));
        label.textContent = chosenService;
        label.classList.remove("is-placeholder");
        ti.innerHTML = `<svg><use href="#ic-${opt.dataset.icon}"/></svg>`;
        pick.classList.add("is-chosen");
        pick.classList.remove("is-invalid");
        setOpen(false);
        pbtn.focus({ preventScroll: true });
      });
      opt.addEventListener("keydown", (e) => {
        const cols = getComputedStyle(opt.parentElement).gridTemplateColumns.split(" ").length;
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
        if (step) { e.preventDefault(); opts[(i + step + opts.length) % opts.length].focus(); }
      });
    });
    pbtn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); } });
    document.addEventListener("click", (e) => { if (!pick.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pick.classList.contains("is-open")) { setOpen(false); pbtn.focus(); } });

    const SERVICE_URLS = {
      "Tiling": "/services/tiling",
      "Plumbing": "/services/plumbing",
      "Carpentry": "/services/carpentry",
      "Bathroom Fitting": "/services/bathroom-fitting",
      "Kitchen Fitting": "/services/kitchen-fitting",
      "Property Maintenance": "/services/property-maintenance",
      "Refurbishments": "/services/refurbishments",
      "Door Fitting": "/services/door-fitting",
      "Garden Outhouse & Shed": "/services/garden-outhouse-shed",
      "Garden Slabs & Gardening": "/services/garden-slabs-gardening",
      "Bidet Shower Fitting": "/services/bidet-shower-fitting",
      "TV Mounting": "/services/tv-mounting",
      "Tap Change": "/services/tap-change",
      "Other": "/contact",
    };

    // Get Free Quote: with a service picked, go straight to that service's page; without one, open the picker first
    document.querySelector("[data-quote]").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!chosenService) {
        pick.classList.add("is-invalid");
        setOpen(true);
        return;
      }
      const targetUrl = SERVICE_URLS[chosenService];
      if (targetUrl) {
        window.location.href = targetUrl;
      } else {
        openQuote(chosenService);
      }
    }, true);
  }

  /* ---------- Sent: confetti burst + toast, shared by the pop-up and every form ---------- */
  const celebrate = (name) => {
    const first = name ? ", " + String(name).trim().split(/\s+/)[0].replace(/</g, "&lt;") : "";
    document.querySelector(".toast")?.remove();
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.innerHTML = '<span class="toast__tick" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
      + `<span><strong>Thanks${first}! Your request has been sent.</strong><br>We'll be in touch soon.</span>`;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-in"));
    setTimeout(() => { toast.classList.remove("is-in"); setTimeout(() => toast.remove(), 500); }, 6000);
    if (reduce) return;
    const cv = document.createElement("canvas");
    cv.className = "confetti";
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    document.body.appendChild(cv);
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
    const colors = ["#eef92c", "#70d2f3", "#ff641e", "#ddefbb", "#141414"];
    const bits = Array.from({ length: 140 }, (_, i) => {
      const left = i % 2 === 0, a = (left ? -60 : -120) * Math.PI / 180 + (Math.random() - 0.5) * 0.9, v = 9 + Math.random() * 9;
      return { x: left ? 0 : W, y: H * 0.75, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3,
        w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, c: colors[i % colors.length] };
    });
    const t0 = performance.now();
    const tick = (t) => {
      ctx.clearRect(0, 0, W, H);
      bits.forEach((b) => {
        b.vy += 0.28; b.vx *= 0.985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.cos(b.r * 2)); ctx.restore();
      });
      if (t - t0 < 3200) requestAnimationFrame(tick); else cv.remove();
    };
    requestAnimationFrame(tick);
  };

  /* ---------- Quote flow pop-up: 2 questions, then contact details, sent from the pop-up ---------- */
  const QUOTE_QS = [
    { key: "Property", q: "What is the type of property?", short: "Type of property", a: ["House", "Flat", "Commercial premises", "Other"] },
    { key: "Job", q: "What do you need doing?", short: "What do you need doing?", a: ["Install", "Replace", "Repair / Refinish", "Other"] },
  ];
  // shortcut: preview switch (?qf=dropdown); tabs are the default; drop the loser once one is approved
  const QF = new URLSearchParams(location.search).get("qf") === "dropdown" ? "dropdown" : "tabs";
  const SCREENS = [{ type: "both" }, { type: "details" }];
  const BACK_ARROW = ARROW.replace('d="M9 6l6 6-6 6"', 'd="M15 6l-6 6 6 6"');
  const qm = document.querySelector("[data-quote-modal]");
  const qmCard = qm && qm.querySelector("[data-qm-card]");
  const qmBody = qm && qm.querySelector("[data-qm-body]");
  let qStep = 0, qAnswers = {}, qDetails = {}, qService = "", qReturnFocus = null, qDone = false;
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

  const tabList = (q, name) => q.a.map((opt) => `
            <label class="qm__tab">
              <input type="radio" name="${name}" value="${esc(opt)}" ${opt === qAnswers[q.key] ? "checked" : ""} />
              <span>${esc(opt)}</span>
            </label>`).join("");
  const selectBox = (q, name) => `
          <label class="qm__select">
            <span class="qm__legend">${esc(q.short)}</span>
            <span class="qm__select-box">
              <select name="${name}">
                <option value="" disabled ${qAnswers[q.key] ? "" : "selected"}>Choose one</option>
                ${q.a.map((opt) => `<option ${opt === qAnswers[q.key] ? "selected" : ""}>${esc(opt)}</option>`).join("")}
              </select>
              <img src="/assets/chevron-down.svg" width="16" height="16" alt="" />
            </span>
          </label>`;
  const backBtn = () => qStep > 0 ? `<button type="button" class="btn btn--secondary qm__back" data-qm-back><span class="btn__arrow" aria-hidden="true">${BACK_ARROW}</span><span class="btn__label">Back</span></button>` : "";
  const stepTag = () => `<p class="qm__step">Step ${qStep + 1} of ${SCREENS.length} · ${esc(qService)}</p>`;
  const field = (name, type, label, req, auto) => `
          <label class="field">
            <input type="${type}" name="${name}" ${req ? "required" : ""} placeholder=" " autocomplete="${auto}" value="${esc(qDetails[name] || "")}" />
            <span class="field__label">${label}${req ? "<em>*</em>" : " <small>(optional)</small>"}</span>
          </label>`;

  const renderStep = () => {
    const sc = SCREENS[qStep];
    if (qDone) {
      qmBody.innerHTML = `
      <div class="qm__done">
        <span class="qm__tick" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
        <h2 class="qm__title" id="qm-title">Thanks${qDetails.name ? ", " + esc(qDetails.name.split(" ")[0]) : ""}!</h2>
        <p class="qm__lead">${qDetails._bookedLabel ? `Your slot for <strong>${esc(qDetails._bookedLabel)}</strong> is reserved. ` : ""}We have your request for ${esc(qService.toLowerCase())}. We'll be in touch soon.</p>
        <button type="button" class="btn btn--primary" data-qm-close-done><span class="btn__label">Done</span></button>
      </div>`;
      qmBody.querySelector("[data-qm-close-done]").addEventListener("click", closeQuote);
      return;
    }
    if (sc.type === "details") {
      const summary = [qService, ...QUOTE_QS.map((q) => qAnswers[q.key])].map(esc).join(" · ");
      qmBody.innerHTML = `
      ${stepTag()}
      <h2 class="qm__title" id="qm-title">Where should we send your quote?</h2>
      <form class="qm__form" novalidate data-qm-form>
        <p class="qm__summary">${summary} <button type="button" class="qm__edit" data-qm-edit>Change</button></p>
        <div class="form__fields">
          ${field("name", "text", "Full Name", true, "name")}
          ${field("phone", "tel", "Phone Number", true, "tel")}
          ${field("postcode", "text", "Your postcode / area", true, "postal-code")}
          <div class="field field--addr">
            <div class="field__loc-row">
              <label class="field__addr-in">
                <input type="text" name="address" placeholder=" " autocomplete="street-address" value="${esc(qDetails.address || "")}" />
                <span class="field__label">Full Address <small>(optional)</small></span>
              </label>
              <button type="button" class="loc-btn" data-use-location>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3m0 14v3M2 12h3m14 0h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/></svg>
                <span>Use My Location</span>
              </button>
            </div>
            <p class="loc-note" data-loc-note hidden></p>
          </div>
          ${field("email", "email", "Email", false, "email")}
          <label class="field field--area">
            <textarea name="message" rows="2" placeholder=" ">${esc(qDetails.message || "")}</textarea>
            <span class="field__label">Anything else we should know? <small>(optional)</small></span>
          </label>
        </div>
        <p class="qm__status" role="status" aria-live="polite"></p>
        <div class="qm__actions">
          ${backBtn()}
          <button type="submit" class="btn btn--primary" data-qm-next><span class="btn__label">Get my free quote</span><span class="btn__arrow" aria-hidden="true">${ARROW}</span></button>
        </div>
        <p class="qm__note">Free and no obligation. We never share your details.</p>
      </form>`;
      const f = qmBody.querySelector("[data-qm-form]");
      if (window.TTTBooking && window.TTTBooking.mountInlineInto) window.TTTBooking.mountInlineInto(f);
      f.addEventListener("input", (e) => { qDetails[e.target.name] = e.target.value; const fld = e.target.closest(".field"); if (fld) fld.classList.remove("is-invalid"); });
      f.addEventListener("submit", (e) => { e.preventDefault(); sendQuote(f); });
      qmBody.querySelector("[data-qm-edit]").addEventListener("click", () => goStep(0));
    } else {
      const ready = () => QUOTE_QS.every((q) => qAnswers[q.key]);
      const groups = QF === "dropdown"
        ? QUOTE_QS.map((q, k) => selectBox(q, "qm-" + k)).join("")
        : QUOTE_QS.map((q, k) => `
        <fieldset class="qm__group">
          <legend class="qm__legend">${esc(q.short)}</legend>
          <div class="qm__tabs">${tabList(q, "qm-" + k)}</div>
        </fieldset>`).join("");
      qmBody.innerHTML = `
      ${stepTag()}
      <h2 class="qm__title" id="qm-title">Tell us about the job</h2>
      <div class="qm__content">
        ${groups}
        <div class="qm__actions">
          <button type="button" class="btn btn--primary" data-qm-next ${ready() ? "" : "disabled"}><span class="btn__label">Continue</span><span class="btn__arrow" aria-hidden="true">${ARROW}</span></button>
        </div>
      </div>`;
      const next = qmBody.querySelector("[data-qm-next]");
      QUOTE_QS.forEach((q, k) => qmBody.querySelectorAll(`[name="qm-${k}"]`).forEach((el) => {
        el.addEventListener("change", () => { qAnswers[q.key] = el.value; next.disabled = !ready(); });
      }));
      next.addEventListener("click", () => goStep(qStep + 1));
    }
    const back = qmBody.querySelector("[data-qm-back]");
    if (back) back.addEventListener("click", () => goStep(qStep - 1));
  };

  const sendQuote = (f) => {
    const need = [...f.querySelectorAll("input[required]")];
    const bad = need.filter((i) => !i.value.trim() || !i.checkValidity());
    const em = f.querySelector('input[name="email"]');
    if (em.value && !em.checkValidity()) bad.push(em);
    need.concat(em).forEach((i) => i.closest(".field").classList.toggle("is-invalid", bad.includes(i)));
    const status = f.querySelector(".qm__status");
    if (bad.length) { status.textContent = "Please fill in the highlighted fields."; bad[0].focus(); return; }
    const btn = f.querySelector("[data-qm-next]");
    btn.classList.add("is-loading"); btn.disabled = true;
    status.textContent = "Sending…";
    const answers = Object.fromEntries(QUOTE_QS.map((q) => [q.key, qAnswers[q.key]]));
    const fd = Object.fromEntries(new FormData(f));
    const hasSlot = Boolean(fd.booking_date && fd.booking_slot && window.TTTBooking);
    const bDays = parseInt(fd.booking_days || "1", 10) || 1;
    const leadPayload = { service: qService, ...answers, ...qDetails };
    const reservePromise = hasSlot
      ? window.TTTBooking.reserveSlot({
          date: fd.booking_date,
          slot: fd.booking_slot,
          days: bDays,
          service: qService,
          name: qDetails.name,
          phone: qDetails.phone,
          email: qDetails.email,
          postcode: qDetails.postcode,
          address: qDetails.address || "",
          message: qDetails.message,
        }).then(() => {
          const range = window.TTTBooking.formatSlotRange(fd.booking_slot, fd.booking_date, bDays);
          leadPayload.booking_date = fd.booking_date;
          leadPayload.booking_time = range;
          qDetails._bookedLabel = fd.booking_slot === "multi" ? range : `${fd.booking_date} (${range})`;
        })
      : Promise.resolve().then(() => { qDetails._bookedLabel = ""; });

    reservePromise
      .then(() => (hasSlot ? sendLead(leadPayload).catch(() => {}) : sendLead(leadPayload)))
      .then(() => { qDone = true; goStep(qStep); celebrate(qDetails.name); })
      .catch((err) => {
        if (err && (err.status === 409 || err.status === 400)) {
          status.textContent = err.message || "That time slot is no longer available. Please choose another.";
        } else {
          status.innerHTML = 'Sorry, that didn\'t send. Please call <a href="tel:+447438709790">+44 7438 709790</a> or try again.';
        }
        btn.classList.remove("is-loading"); btn.disabled = false;
      });
  };

  // animate card height + slide content between steps
  const goStep = (n) => {
    if (n >= SCREENS.length) return;
    if (n < 0) return;
    const dir = n > qStep ? 1 : -1;
    qmBody.style.setProperty("--dir", dir);
    const from = qmCard.offsetHeight;
    qmBody.classList.add("is-leaving");
    setTimeout(() => {
      qStep = n;
      renderStep();
      qmCard.style.height = "auto";
      const to = qmCard.offsetHeight;
      qmCard.style.height = from + "px";
      qmBody.classList.remove("is-leaving");
      qmBody.classList.add("is-entering");
      requestAnimationFrame(() => {
        qmCard.style.height = to + "px";
        qmBody.classList.remove("is-entering");
        const first = qmBody.querySelector("input:checked") || qmBody.querySelector("input");
        if (first) first.focus({ preventScroll: true });
      });
      setTimeout(() => (qmCard.style.height = ""), 520);
    }, reduce ? 0 : 220);
  };

  const openQuote = (service) => {
    if (!qm) return;
    if (service !== qService || qDone) { qAnswers = {}; qStep = 0; qDone = false; }
    qService = service;
    qReturnFocus = document.activeElement;
    renderStep();
    qm.hidden = false;
    document.documentElement.classList.add("qm-open");
    if (window.lenis) window.lenis.stop();
    requestAnimationFrame(() => {
      qm.classList.add("is-open");
      const first = qmBody.querySelector("input:checked") || qmBody.querySelector("input");
      if (first) first.focus({ preventScroll: true });
    });
  };

  const closeQuote = () => {
    if (!qm || qm.hidden) return;
    qm.classList.remove("is-open");
    document.documentElement.classList.remove("qm-open");
    if (window.lenis) window.lenis.start();
    setTimeout(() => { qm.hidden = true; }, reduce ? 0 : 400);
    if (qReturnFocus) qReturnFocus.focus({ preventScroll: true });
  };

  if (qm) {
    qm.querySelectorAll("[data-qm-close]").forEach((el) => el.addEventListener("click", closeQuote));
    document.addEventListener("keydown", (e) => {
      if (qm.hidden) return;
      if (e.key === "Escape") closeQuote();
      if (e.key === "Enter" && e.target.matches(".qm__tab input")) { e.preventDefault(); const nx = qmBody.querySelector("[data-qm-next]"); if (nx && !nx.disabled) nx.click(); }
      if (e.key === "Tab") { // keep focus inside the pop-up
        const f = [...qm.querySelectorAll("button:not([disabled]), input:checked, input[name]:not(:checked)")].filter((el) => el.offsetParent !== null);
        const radios = f.filter((el) => el.matches("input"));
        const list = f.filter((el) => !el.matches("input")).concat(radios.slice(0, 1));
        if (!list.length) return;
        const firstEl = qm.querySelector(".qm__close"), lastEl = qmBody.querySelector("[data-qm-next]");
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    });
  }

  /* ---------- Mobile menu ---------- */
  const root = document.documentElement;
  const burger = document.querySelector("[data-burger]");
  const mmenu = document.querySelector("[data-mmenu]");
  const setMenu = (open) => {
    root.classList.toggle("menu-open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    mmenu.setAttribute("aria-hidden", String(!open));
    nav.classList.remove("is-hidden");
    if (window.lenis) open ? window.lenis.stop() : window.lenis.start();
  };
  if (burger && mmenu) {
    burger.addEventListener("click", () => setMenu(!root.classList.contains("menu-open")));
    // close first so the smooth-scroll handler can run
    mmenu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false), { capture: true }));
    mmenu.querySelectorAll("[data-mmenu-toggle]").forEach((b) => b.addEventListener("click", () => {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(open));
      document.getElementById(b.getAttribute("aria-controls")).hidden = !open;
    }));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("menu-open")) { setMenu(false); burger.focus(); } });
    window.matchMedia("(min-width: 901px)").addEventListener("change", (e) => e.matches && setMenu(false));
  }

  /* ---------- Mobile action bar: show after the hero, hide over the contact form ---------- */
  const actionbar = document.querySelector("[data-actionbar]");
  if (actionbar) {
    let contactInView = false;
    const contact = document.querySelector("#contact");
    const footer = document.querySelector(".footer");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { en.target._in = en.isIntersecting; });
      contactInView = !!((contact && contact._in) || (footer && footer._in));
      update();
    }, { threshold: 0.05 });
    if (contact) io.observe(contact);
    if (footer) io.observe(footer);
    const update = () => actionbar.classList.toggle("is-visible", window.scrollY > window.innerHeight * 0.6 && !contactInView);
    window.addEventListener("scroll", update, { passive: true });
    update();
  }

  /* ---------- Homepage Editorial Services Filter & 2-Tab Quote/Live-Booking Hub ---------- */
  const edFilters = document.querySelector("#ed-filters");
  if (edFilters) {
    const qBand = document.querySelector("#q100-band");
    const bento = document.querySelector("#ed-bento");
    const ecards = bento ? [...bento.querySelectorAll(".ecard")] : [];
    const applyFilter = (f) => {
      if (qBand) qBand.hidden = !(f === "all" || f === "quick");
      if (bento) bento.hidden = f === "quick";
      if (f !== "quick") {
        const shown = [];
        ecards.forEach((c) => {
          const ok = f === "all" || c.dataset.cat === f;
          c.hidden = !ok;
          c.classList.remove("is-span-wide");
          if (ok) shown.push(c);
        });
        if (f !== "all" && shown.length % 2 === 1 && shown[0]) {
          shown[0].classList.add("is-span-wide");
        }
      }
      if (window.ScrollTrigger) setTimeout(() => ScrollTrigger.refresh(), 60);
    };
    edFilters.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-f]");
      if (!btn) return;
      edFilters.querySelectorAll(".efilt").forEach((x) => x.classList.toggle("is-on", x === btn));
      applyFilter(btn.dataset.f);
    });
  }

  const contactHub = document.querySelector("[data-contact-hub]");
  const setContactMode = (mode, preselectService) => {
    if (!contactHub) return;
    const isBook = mode === "book";
    const quoteForm = contactHub.querySelector("[data-form]");
    const bookPanel = contactHub.querySelector("#home-live-book");
    contactHub.querySelectorAll("[data-contact-mode]").forEach((b) => {
      const on = b.dataset.contactMode === mode;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    if (quoteForm) {
      quoteForm.hidden = isBook;
      if (!isBook && hasGsap) {
        gsap.set(quoteForm, { clearProps: "opacity,visibility,transform" });
        gsap.set(quoteForm.querySelectorAll(".form__fields > *"), { clearProps: "opacity,visibility,transform" });
      }
    }
    if (bookPanel) bookPanel.hidden = !isBook;
    if (isBook) {
      if (window.TTTBooking) {
        if (preselectService && window.TTTBooking.setSectionService) {
          window.TTTBooking.setSectionService("home-live-book", preselectService);
        }
        window.TTTBooking.refresh();
      }
    } else if (preselectService && svcPick && svcPick._radios) {
      const hit = svcPick._radios.find((r) => r.value === preselectService);
      if (hit) {
        hit.checked = true;
        syncPick();
      }
    }
    if (window.ScrollTrigger) setTimeout(() => ScrollTrigger.refresh(), 80);
  };
  if (contactHub) {
    contactHub.querySelectorAll("[data-contact-mode]").forEach((b) => {
      b.addEventListener("click", () => setContactMode(b.dataset.contactMode));
    });
  }
  document.addEventListener("click", (e) => {
    const qBtn = e.target.closest("[data-jump-quote]");
    if (qBtn && contactHub) {
      e.preventDefault();
      setContactMode("quote", qBtn.dataset.jumpQuote);
      const target = document.querySelector("#contact");
      if (target) window.lenis ? window.lenis.scrollTo(target, { offset: -40 }) : target.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const bBtn = e.target.closest("[data-jump-book]");
    if (bBtn && contactHub) {
      e.preventDefault();
      setContactMode("book", bBtn.dataset.jumpBook);
      const target = document.querySelector("#contact");
      if (target) window.lenis ? window.lenis.scrollTo(target, { offset: -40 }) : target.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const hrefCard = e.target.closest("[data-href]");
    if (hrefCard && !e.target.closest("a, button")) {
      window.location.href = hrefCard.dataset.href;
    }
  });

  /* ---------- FAQ accordion (one open at a time) ---------- */
  const qas = document.querySelectorAll(".qa");
  qas.forEach((qa) => {
    qa.querySelector(".qa__q").addEventListener("click", () => {
      const willOpen = !qa.classList.contains("is-open");
      qas.forEach((o) => {
        o.classList.remove("is-open");
        o.querySelector(".qa__q").setAttribute("aria-expanded", "false");
      });
      if (willOpen) {
        qa.classList.add("is-open");
        qa.querySelector(".qa__q").setAttribute("aria-expanded", "true");
      }
      setTimeout(() => window.ScrollTrigger && ScrollTrigger.refresh(), 600);
    });
  });

  /* ---------- Contact form ---------- */
  // Service picker: pop-up grid on laptops, bottom sheet on phones
  const svcPick = document.querySelector("[data-svc-pick]");
  const phone = window.matchMedia("(max-width: 720px)");
  const syncPick = () => {
    if (!svcPick) return;
    const on = svcPick._radios.find((r) => r.checked);
    // show the chosen service with its icon, like the homepage picker
    const val = svcPick.querySelector(".svc-pick__value");
    val.replaceChildren();
    if (on) {
      const opt = on.closest(".sp-opt");
      val.append(opt.querySelector("svg").cloneNode(true), opt.querySelector("span").cloneNode(true));
    }
    svcPick.classList.toggle("has-value", !!on);
    if (on) svcPick.classList.remove("is-invalid");
  };
  if (svcPick) {
    const pForm = svcPick.closest("form");
    const toggle = svcPick.querySelector(".svc-pick__toggle");
    const layer = svcPick.querySelector(".svc-pick__layer");
    svcPick._radios = [...layer.querySelectorAll("input[type=radio]")];
    // radios stay part of the form even while the sheet sits in <body>
    if (!pForm.id) pForm.id = "quote-form";
    svcPick._radios.forEach((r) => r.setAttribute("form", pForm.id));
    let closeTimer;
    const setOpen = (open) => {
      if (open === svcPick.classList.contains("is-open")) return;
      clearTimeout(closeTimer);
      svcPick.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (open) {
        if (phone.matches) {
          document.body.appendChild(layer);
          layer.setAttribute("role", "dialog");
          layer.setAttribute("aria-modal", "true");
          layer.setAttribute("aria-label", "Choose a service");
          window.lenis && window.lenis.stop();
          document.documentElement.style.overflow = "hidden";
          layer.offsetHeight; // let the sheet start below the screen, then slide up
        }
        layer.classList.add("is-open");
        const first = svcPick._radios.find((r) => r.checked) || svcPick._radios[0];
        setTimeout(() => first.focus({ preventScroll: true }), phone.matches ? 300 : 0);
      } else {
        layer.classList.remove("is-open");
        document.documentElement.style.overflow = "";
        window.lenis && window.lenis.start();
        if (layer.parentElement !== svcPick) closeTimer = setTimeout(() => {
          ["role", "aria-modal", "aria-label"].forEach((a) => layer.removeAttribute(a));
          svcPick.appendChild(layer);
        }, 460);
      }
    };
    toggle.addEventListener("click", () => setOpen(!svcPick.classList.contains("is-open")));
    svcPick._radios.forEach((r) => r.addEventListener("change", syncPick));
    layer.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) { setOpen(false); toggle.focus(); }
      // pointer picks close the list; arrow keys also fire clicks (detail 0), so those just move the choice
      else if (e.target.matches("input[type=radio]") && e.detail > 0) setTimeout(() => { setOpen(false); toggle.focus(); }, 150);
    });
    layer.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { setOpen(false); toggle.focus(); }
      if ((e.key === "Enter" || e.key === " ") && e.target.matches("input[type=radio]")) {
        e.preventDefault();
        e.target.checked = true;
        syncPick();
        setOpen(false);
        toggle.focus();
      }
    });
    svcPick.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
    document.addEventListener("click", (e) => {
      if (svcPick.classList.contains("is-open") && !svcPick.contains(e.target) && !layer.contains(e.target)) setOpen(false);
    });
    phone.addEventListener("change", () => setOpen(false));
    pForm.addEventListener("reset", () => setTimeout(syncPick));
    syncPick();
  }

  const form = document.querySelector("[data-form]");
  if (form) {
    const status = form.querySelector(".form__status");
    const submit = form.querySelector(".form__submit");
    const fields = form.querySelectorAll("input[required]:not([type=radio])");
    const emailField = form.querySelector('input[name="email"]');
    const check = (input) => {
      const ok = input.checkValidity() && input.value.trim() !== "";
      input.closest(".field").classList.toggle("is-invalid", !ok);
      return ok;
    };
    const checkOptEmail = () => {
      if (!emailField || emailField.hasAttribute("required")) return true;
      const ok = !emailField.value.trim() || emailField.checkValidity();
      const fld = emailField.closest(".field");
      if (fld) fld.classList.toggle("is-invalid", !ok);
      return ok;
    };
    fields.forEach((i) => i.addEventListener("input", () => i.closest(".field").classList.contains("is-invalid") && check(i)));
    if (emailField && !emailField.hasAttribute("required")) {
      emailField.addEventListener("input", () => emailField.closest(".field")?.classList.contains("is-invalid") && checkOptEmail());
    }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const pickOk = !svcPick || svcPick._radios.some((r) => r.checked);
      if (svcPick) svcPick.classList.toggle("is-invalid", !pickOk);
      const allOk = [...fields].map(check).every(Boolean) && checkOptEmail() && pickOk;
      status.className = "form__status";
      if (!allOk) {
        status.textContent = "Please fill in the highlighted fields.";
        status.classList.add("is-error");
        if (hasGsap && !reduce) gsap.fromTo(form, { x: -8 }, { x: 0, duration: 0.6, ease: "elastic.out(1, 0.3)" });
        return;
      }
      submit.classList.add("is-loading");
      status.textContent = "Sending…";
      const data = Object.fromEntries(new FormData(form));
      const hasSlot = Boolean(data.booking_date && data.booking_slot && window.TTTBooking);
      const bDays = parseInt(data.booking_days || "1", 10) || 1;
      const reservePromise = hasSlot
        ? window.TTTBooking.reserveSlot({
            date: data.booking_date,
            slot: data.booking_slot,
            days: bDays,
            service: data.tv_size ? `${data.service} (${data.tv_size.replace(/["”]+$/, "")}" TV)` : data.service,
            name: data.name,
            phone: data.phone,
            email: data.email,
            postcode: data.postcode,
            address: data.address || "",
            message: [data.tv_size ? `TV Size: ${data.tv_size}` : "", data.message || ""].filter(Boolean).join(" · "),
          }).then(() => {
            data.booking_time = window.TTTBooking.formatSlotRange(data.booking_slot, data.booking_date, bDays);
          })
        : Promise.resolve();

      reservePromise
        .then(() => (hasSlot ? sendLead(data).catch(() => {}) : sendLead(data)))
        .then(() => {
          status.textContent = hasSlot
            ? `Slot booked for ${data.booking_date} (${data.booking_time})! We'll be in touch soon.`
            : "Thanks! Your request has been sent. We'll be in touch soon.";
          status.classList.add("is-ok");
          celebrate(data.name);
          form.reset();
          const locNote = form.querySelector("[data-loc-note]");
          if (locNote) { locNote.hidden = true; locNote.textContent = ""; }
        })
        .catch((err) => {
          if (err && err.status === 409) {
            status.textContent = err.message || "That slot was just booked. Please pick another time slot.";
          } else if (err && err.status === 400) {
            status.textContent = err.message || "Please pick a valid date and time slot.";
          } else {
            status.innerHTML = 'Sorry, that didn\'t send. Please call <a href="tel:+447438709790">+44 7438 709790</a> or try again.';
          }
          status.classList.add("is-error");
        })
        .finally(() => submit.classList.remove("is-loading"));
    });
  }

  /* ---------- Reviews rail: drag to scroll with momentum ---------- */
  const rail = document.querySelector("[data-rail]");
  if (rail) {
    let down = false, startX = 0, startScroll = 0, v = 0, lastX = 0, raf;
    const glide = () => {
      v *= 0.94;
      rail.scrollLeft -= v;
      if (Math.abs(v) > 0.3) raf = requestAnimationFrame(glide);
    };
    rail.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      down = true; startX = lastX = e.clientX; startScroll = rail.scrollLeft; v = 0;
      cancelAnimationFrame(raf);
      rail.setPointerCapture(e.pointerId);
    });
    rail.addEventListener("pointermove", (e) => {
      if (!down) return;
      rail.scrollLeft = startScroll - (e.clientX - startX);
      v = e.clientX - lastX; lastX = e.clientX;
    });
    const end = () => { if (!down) return; down = false; if (!reduce) raf = requestAnimationFrame(glide); };
    rail.addEventListener("pointerup", end);
    rail.addEventListener("pointercancel", end);
  }

  /* ---------- Cursor label (View / Drag) ---------- */
  const cursor = document.querySelector(".cursor");
  if (cursor && finePointer) {
    const label = cursor.querySelector("span");
    let x = 0, y = 0, cx = 0, cy = 0;
    window.addEventListener("pointermove", (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
    const loop = () => {
      cx += (x - cx) * (reduce ? 1 : 0.2);
      cy += (y - cy) * (reduce ? 1 : 0.2);
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    };
    loop();
    document.querySelectorAll("[data-cursor]").forEach((zone) => {
      zone.addEventListener("pointerenter", () => { label.textContent = zone.dataset.cursor; cursor.classList.add("is-on"); });
      zone.addEventListener("pointerleave", () => cursor.classList.remove("is-on", "is-down"));
      zone.addEventListener("pointerdown", () => cursor.classList.add("is-down"));
      zone.addEventListener("pointerup", () => cursor.classList.remove("is-down"));
    });
  }

  /* ---------- Hero photos: infinite drift (scroll-reactive), pause on hover, drag to scrub, ripple on hold & drop ---------- */
  const marquee = document.querySelector("[data-marquee]");
  if (marquee && !reduce) {
    const track = marquee.querySelector("[data-marquee-track]");
    const figs = track.children;
    const half = figs.length / 2;
    const SPEED = 38; // px per second
    let x = 0, v = SPEED, target = SPEED, last = performance.now(), started = false;
    let dragging = false, lastX = 0, lastT = 0, dragV = 0, downX = 0, hovered = false;
    // Scroll-reactive: page scroll speeds the drift up (down = left, up = right), with a slight lean
    let scrollAcc = 0, scrollSpeed = 0, lastSY = window.scrollY, skew = 0;
    window.addEventListener("scroll", () => { scrollAcc += window.scrollY - lastSY; lastSY = window.scrollY; }, { passive: true });
    // start position: the middle photo centred, like the design
    const gap = () => parseFloat(getComputedStyle(track).columnGap || 0);
    x = (marquee.clientWidth - (figs[0].offsetWidth * 3 + gap() * 2)) / 2;
    const setWidth = () => figs[half].offsetLeft - figs[0].offsetLeft;
    const wrap = () => {
      const w = setWidth();
      if (!(w > 0)) return; // not laid out yet (hidden tab / zero width)
      while (x <= -w) x += w;
      while (x > 0) x -= w;
    };
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // smoothed scroll speed (px/s, signed); feeds the drift target only when the strip isn't hovered or dragged
      scrollSpeed += (scrollAcc / Math.max(dt, 0.001) - scrollSpeed) * Math.min(1, dt * 10);
      scrollAcc = 0;
      if (!dragging && !hovered) {
        const boost = Math.max(-1400, Math.min(1400, scrollSpeed));
        target = SPEED + boost * 0.5;
      }
      if (!dragging) {
        // ease toward the drift speed (or toward a stop while hovered); after a throw this is the momentum decay
        v += (target - v) * Math.min(1, dt * (Math.abs(v) > SPEED * 2 ? 2.2 : 4));
        if (started) x -= v * dt;
      }
      wrap();
      const lean = dragging || hovered ? 0 : Math.max(-7, Math.min(7, -v / 70));
      skew += (lean - skew) * Math.min(1, dt * 8);
      track.style.transform = `translate3d(${x}px,0,0) skewX(${skew.toFixed(2)}deg)`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => (started = true), 1800); // begin drifting after the intro reveal

    if (finePointer) {
      marquee.addEventListener("pointerenter", () => { hovered = true; target = 0; });
      marquee.addEventListener("pointerleave", () => { hovered = false; if (!dragging) target = SPEED; });
    }

    // Ripple drop: rings spread from the point you press (hold) or let go (drop); a drop also opens the photo from that point
    const ripple = (clientX, clientY, reveal) => {
      const hit = document.elementFromPoint(clientX, clientY);
      const fig = hit && hit.closest(".hero__img");
      if (!fig || !marquee.contains(fig)) return;
      const r = fig.getBoundingClientRect(), px = clientX - r.left, py = clientY - r.top;
      const ease = "cubic-bezier(.22,1,.36,1)", D = 1375; // DUR 1100 * 1.25, as in the preview
      for (let i = 0; i < 3; i++) {
        const ring = document.createElement("span");
        ring.className = "hero__ring";
        ring.style.left = px + "px";
        ring.style.top = py + "px";
        fig.appendChild(ring);
        ring.animate(
          [{ transform: "scale(.2)", opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: "scale(16)", opacity: 0 }],
          { duration: D * 1.2, delay: i * 180, easing: ease, fill: "backwards" }
        ).onfinish = () => ring.remove();
      }
      if (reveal) {
        const img = fig.querySelector("img"), at = `at ${px}px ${py}px`;
        img.animate(
          [{ clipPath: `circle(18% ${at})`, scale: 1.08 }, { clipPath: `circle(150% ${at})`, scale: 1 }],
          { duration: D * 0.8, easing: ease }
        );
      }
    };

    // Drag (mouse) / swipe (touch): move the strip directly, then throw with momentum
    marquee.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      dragging = true;
      started = true;
      lastX = e.clientX;
      lastT = performance.now();
      dragV = 0;
      downX = e.clientX;
      ripple(e.clientX, e.clientY, false); // hold
      marquee.classList.add("is-dragging");
      marquee.setPointerCapture(e.pointerId);
    });
    marquee.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      x += dx;
      const dtm = Math.max(1, now - lastT);
      dragV = dragV * 0.6 + (dx / dtm) * 1000 * 0.4; // smoothed px/s
      lastX = e.clientX;
      lastT = now;
    });
    const release = (e) => {
      if (!dragging) return;
      dragging = false;
      marquee.classList.remove("is-dragging");
      v = Math.max(-2400, Math.min(2400, -dragV)); // throw
      const stillOver = e.type === "pointerup" && e.pointerType === "mouse" && marquee.matches(":hover");
      target = stillOver ? 0 : SPEED;
      if (e.type === "pointerup" && Math.abs(e.clientX - downX) > 6) ripple(e.clientX, e.clientY, true); // drop
    };
    marquee.addEventListener("pointerup", release);
    marquee.addEventListener("pointercancel", release);
    marquee.addEventListener("dragstart", (e) => e.preventDefault());
    document.addEventListener("visibilitychange", () => (last = performance.now()));
  }

  /* ---------- Service page: area tags move the map ---------- */
  const areas = document.querySelector("[data-areas]");
  const map = document.querySelector("[data-map]");
  if (areas && map) {
    areas.querySelectorAll(".area").forEach((b) => b.addEventListener("click", () => {
      areas.querySelectorAll(".area").forEach((o) => { o.classList.toggle("is-selected", o === b); o.setAttribute("aria-pressed", String(o === b)); });
      const q = b.dataset.q || `${b.textContent}, London`;
      map.src = `https://www.google.com/maps?q=${encodeURIComponent(q)}&z=13&output=embed`;
    }));
  }

  /* ---------- No-motion fallback ---------- */
  if (reduce || !hasGsap) {
    window.addEventListener("scroll", () => onScroll(window.scrollY), { passive: true });
    document.querySelectorAll("[data-count]").forEach((el) => (el.textContent = el.dataset.count));
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  gsap.config({ nullTargetWarn: false }); // shared script: sub-pages lack some home-page sections

  /* ---------- Smooth scroll (Lenis) synced with ScrollTrigger ---------- */
  let lenis = null;
  if (typeof window.Lenis !== "undefined") {
    lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    window.lenis = lenis;
    lenis.on("scroll", (e) => { ScrollTrigger.update(); onScroll(e.scroll); });
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener("click", (e) => {
        const id = a.getAttribute("href");
        if (id.length < 2) return;
        const target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -40 });
      });
    });
  } else {
    window.addEventListener("scroll", () => onScroll(window.scrollY), { passive: true });
  }

  const ease = "expo.out";

  /* ---------- Hero intro ---------- */
  const heroWords = document.querySelectorAll(".hero__title .line > span");
  const heroReveal = document.querySelectorAll(".hero [data-reveal]");
  const galleryImgs = document.querySelectorAll(".hero__img");

  gsap.set(heroWords, { yPercent: 110 });
  gsap.set(heroReveal, { y: 24, autoAlpha: 0 });
  gsap.set(nav, { y: -90, autoAlpha: 0 });
  gsap.set(galleryImgs, { clipPath: "inset(100% 0% 0% 0%)" });
  gsap.set(".hero__img img", { scale: 1.25 });

  gsap.timeline({ defaults: { ease } , delay: 0.15 })
    .to(nav, { y: 0, autoAlpha: 1, duration: 1.2, clearProps: "transform" })
    .to(heroWords, { yPercent: 0, duration: 1.3, stagger: 0.06 }, 0.1)
    .to(heroReveal, { y: 0, autoAlpha: 1, duration: 1.1, stagger: 0.12 }, 0.55)
    .to(galleryImgs, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.5, stagger: 0.12, ease: "expo.inOut" }, 0.55)
    .to(".hero__img img", { scale: 1, duration: 1.9, stagger: 0.12, ease: "expo.out" }, 0.9);

  /* Gallery: subtle parallax + horizontal drift while scrolling */
  if (galleryImgs.length) gsap.to(".hero__img img", {
    yPercent: -9,
    ease: "none",
    scrollTrigger: { trigger: ".hero__gallery", start: "top bottom", end: "bottom top", scrub: true },
  });

  /* ---------- Scroll reveals (outside hero) ---------- */
  document.querySelectorAll("[data-split]:not(.hero__title)").forEach((el) => {
    const words = el.querySelectorAll(".line > span");
    gsap.from(words, {
      yPercent: 110,
      duration: 1.2,
      stagger: 0.05,
      ease,
      scrollTrigger: { trigger: el, start: "top 85%", once: true },
    });
  });

  const reveals = gsap.utils.toArray("[data-reveal]").filter((el) => !el.closest(".hero"));
  gsap.set(reveals, { y: 28, autoAlpha: 0 });
  ScrollTrigger.batch(reveals, {
    start: "top 88%",
    once: true,
    onEnter: (batch) => gsap.to(batch, { y: 0, autoAlpha: 1, duration: 1.1, stagger: 0.1, ease }),
  });

  /* Stats: count up when visible */
  ScrollTrigger.create({
    trigger: ".stats",
    start: "top 85%",
    once: true,
    onEnter: () => {
      document.querySelectorAll("[data-count]").forEach(countUp);
      gsap.from(".stat__star", { scale: 0, rotate: -90, duration: 1, ease: "back.out(2.2)", delay: 0.5 });
    },
  });

  /* ---------- Services: sticky stacking cards ---------- */
  const cards = gsap.utils.toArray(".card");
  const mm = gsap.matchMedia();

  cards.forEach((card) => {
    // card rises in + image settles
    gsap.from(card, {
      y: 80,
      duration: 1.2,
      ease,
      scrollTrigger: { trigger: card, start: "top 95%", once: true },
    });
    gsap.from(card.querySelectorAll(".card__index, .card__title, .card__list li, .card__actions"), {
      y: 24,
      autoAlpha: 0,
      duration: 1,
      stagger: 0.06,
      ease,
      scrollTrigger: { trigger: card, start: "top 70%", once: true },
    });
    gsap.fromTo(card.querySelector(".card__media img"), { yPercent: -6 }, {
      yPercent: 6,
      ease: "none",
      scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: true },
    });
  });

  // As the next card slides over, push the previous one back
  mm.add("(min-width: 721px)", () => {
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (!next) return;
      gsap.to(card, {
        scale: 0.92 - (cards.length - i - 2) * 0.015,
        "--dim": 0.14,
        ease: "none",
        scrollTrigger: {
          trigger: next,
          start: "top bottom",
          end: () => `top ${parseFloat(getComputedStyle(next).top) + 10}px`,
          scrub: true,
          invalidateOnRefresh: true,
        },
      });
    });
  });

  /* ---------- Process: pin and scroll the steps sideways ---------- */
  const track = document.querySelector("[data-process-track]");
  const steps = gsap.utils.toArray(".step");
  const bar = document.querySelector("[data-process-bar]");
  if (track) mm.add("(min-width: 721px)", () => {
    const viewport = document.querySelector(".process__viewport");
    const distance = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: ".process",
        start: () => `top top+=${Math.max(80, (window.innerHeight - document.querySelector(".process__inner").offsetHeight) / 2 - 160)}`,
        end: () => `+=${distance() + window.innerHeight * 0.6}`,
        pin: true,
        scrub: 0.8,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const active = Math.min(steps.length - 1, Math.floor(self.progress * steps.length * 0.999));
          steps.forEach((s, i) => s.classList.toggle("is-active", i <= active));
        },
      },
    });
    tl.to(track, { x: () => -distance(), ease: "none" }, 0).to(bar, { scaleX: 1, ease: "none" }, 0);
    return () => steps.forEach((s) => s.classList.remove("is-active"));
  });
  gsap.from(steps, {
    y: 30, autoAlpha: 0, duration: 1, stagger: 0.1, ease,
    scrollTrigger: { trigger: ".process__track", start: "top 90%", once: true },
  });

  /* ---------- Benefits: image parallax, panel rises ---------- */
  gsap.fromTo(".benefits__media img", { yPercent: -6 }, {
    yPercent: 6, ease: "none",
    scrollTrigger: { trigger: ".benefits__card", start: "top bottom", end: "bottom top", scrub: true },
  });
  gsap.from(".benefits__card", {
    clipPath: "inset(12% 6% 0% 6% round 52px)", duration: 1.6, ease: "expo.out",
    scrollTrigger: { trigger: ".benefits__card", start: "top 85%", once: true },
  });
  gsap.from(".benefits__panel", {
    y: 80, autoAlpha: 0, duration: 1.3, ease, delay: 0.2,
    scrollTrigger: { trigger: ".benefits__card", start: "top 70%", once: true },
  });

  /* ---------- Projects: staggered reveal ---------- */
  gsap.utils.toArray(".work").forEach((w, i) => {
    gsap.from(w, {
      clipPath: "inset(100% 0% 0% 0% round 40px)", duration: 1.4, ease: "expo.inOut", delay: (i % 3) * 0.1,
      scrollTrigger: { trigger: w, start: "top 92%", once: true },
    });
    gsap.from(w.querySelector("img"), {
      scale: 1.3, duration: 1.8, ease: "expo.out", delay: (i % 3) * 0.1 + 0.25,
      scrollTrigger: { trigger: w, start: "top 92%", once: true },
    });
  });

  /* ---------- Reviews: cards rise in ---------- */
  gsap.from(".tsec .am-results-card", {
    y: 40, autoAlpha: 0, duration: 1.1, stagger: 0.08, ease,
    scrollTrigger: { trigger: ".tsec .am-results-grid", start: "top 85%", once: true },
  });

  /* ---------- FAQ rows ---------- */
  gsap.from(".qa", {
    y: 24, autoAlpha: 0, duration: 1, stagger: 0.06, ease,
    scrollTrigger: { trigger: ".faq__list", start: "top 85%", once: true },
  });

  /* ---------- Contact form rises ---------- */
  gsap.from(".form", {
    y: 80, autoAlpha: 0, duration: 1.3, ease,
    scrollTrigger: { trigger: ".contact", start: "top 75%", once: true },
  });
  gsap.from(".form__fields > *", {
    y: 16, autoAlpha: 0, duration: 0.9, stagger: 0.06, ease, delay: 0.25,
    scrollTrigger: { trigger: ".contact", start: "top 75%", once: true },
  });

  /* ---------- Footer: logo spins in and follows the pointer ---------- */
  const footO = document.querySelector("[data-footer-o]");
  if (footO) {
    gsap.from(footO, {
      rotate: -120, scale: 0.6, autoAlpha: 0, duration: 1.6, ease: "expo.out",
      scrollTrigger: { trigger: ".footer", start: "top 85%", once: true },
    });
    if (finePointer) {
      const rx = gsap.quickTo(footO, "rotationY", { duration: 1, ease: "power3.out" });
      const ry = gsap.quickTo(footO, "rotationX", { duration: 1, ease: "power3.out" });
      gsap.set(footO, { transformPerspective: 700 });
      document.querySelector(".footer").addEventListener("pointermove", (e) => {
        const r = footO.getBoundingClientRect();
        rx(gsap.utils.clamp(-25, 25, (e.clientX - (r.left + r.width / 2)) / 12));
        ry(gsap.utils.clamp(-25, 25, -(e.clientY - (r.top + r.height / 2)) / 12));
      });
      document.querySelector(".footer").addEventListener("pointerleave", () => { rx(0); ry(0); });
    }
  }
  gsap.from(".footer__col", {
    y: 24, autoAlpha: 0, duration: 1, stagger: 0.08, ease,
    scrollTrigger: { trigger: ".footer", start: "top 85%", once: true },
  });

  /* ---------- Service page CTA: photos pop in, then drift with the pointer ---------- */
  const cta = document.querySelector("[data-cta]");
  if (cta) {
    const floats = cta.querySelectorAll(".cta__float");
    gsap.from(floats, {
      scale: 0.6, autoAlpha: 0, duration: 1.2, stagger: 0.08, ease: "back.out(1.6)",
      scrollTrigger: { trigger: cta, start: "top 75%", once: true },
    });
    if (finePointer) {
      const movers = [...floats].map((f) => ({ d: +f.dataset.depth, x: gsap.quickTo(f, "x", { duration: 1.2, ease: "power3.out" }), y: gsap.quickTo(f, "y", { duration: 1.2, ease: "power3.out" }) }));
      cta.addEventListener("pointermove", (e) => {
        const r = cta.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
        movers.forEach((m) => { m.x(dx * 40 * m.d); m.y(dy * 30 * m.d); });
      });
      cta.addEventListener("pointerleave", () => movers.forEach((m) => { m.x(0); m.y(0); }));
    }
  }

  window.addEventListener("load", () => ScrollTrigger.refresh());
})();
