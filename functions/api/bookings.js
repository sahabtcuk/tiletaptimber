// Cloudflare Pages Function: Shared Live Booking, Quotation & Invoice Store
// 100% Free Commercial Hosting on Cloudflare Pages + Private GitHub JSON Store (DATA_GH_REPO + DATA_GH_TOKEN)
// Working hours: Every day 09:00 – 13:00 & 14:00 – 18:00 UK time (Europe/London), 1-hour gap 13:00 – 14:00
// Supports: Morning (09:00–13:00), Afternoon (14:00–18:00), Full Day (09:00–18:00), and Multi-Day (2–5 consecutive full days).

const SLOTS = ['09:00', '14:00'];
const normSlot = (s) => (s === '13:00' ? '14:00' : s);
const STORE_PATH = 'bookings.json';
const API_VERSION = '12';

const DEFAULT_SETTINGS = {
  businessName: 'TileTapTimber',
  address: '4 College Gardens, London N18 2XR',
  phone: '+44 7438 709790',
  email: 'sahab.tcuk@gmail.com',
  website: 'www.tiletaptimber.co.uk',
  companyNo: '',
  bankAccountName: '',
  sortCode: '',
  accountNumber: '',
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function shortId(prefix) {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function mergeSettings(raw) {
  return { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
}

function normalizeStore(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    bookings: Array.isArray(src.bookings) ? src.bookings : [],
    blockedDays: Array.isArray(src.blockedDays) ? src.blockedDays : [],
    blockedSlots: Array.isArray(src.blockedSlots) ? src.blockedSlots : [],
    quotes: Array.isArray(src.quotes) ? src.quotes : [],
    receipts: Array.isArray(src.receipts) ? src.receipts : [],
    receiptSeq: Number.isInteger(src.receiptSeq) ? src.receiptSeq : 0,
    settings: mergeSettings(src.settings),
  };
}

function getLondonNow() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? 0 : parseInt(map.hour, 10);
  const minute = parseInt(map.minute, 10);
  return { date: `${map.year}-${map.month}-${map.day}`, hour, minute };
}

function isValidDateStr(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function addDays(ymd, n) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(startYmd, endYmd) {
  const a = new Date(`${startYmd}T00:00:00Z`).getTime();
  const b = new Date(`${endYmd}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function getOccupied(booking) {
  if (Array.isArray(booking.occupied) && booking.occupied.length) {
    return booking.occupied.map((o) => ({ date: o.date, slot: normSlot(o.slot) }));
  }
  if (booking.slot === 'full') {
    return SLOTS.map((s) => ({ date: booking.date, slot: s }));
  }
  return [{ date: booking.date, slot: normSlot(booking.slot) }];
}

function getGhConfig(env) {
  const token = String((env && env.DATA_GH_TOKEN) || '').trim();
  const repo = String((env && env.DATA_GH_REPO) || '').trim();
  if (!token || !repo) return null;
  return {
    token,
    url: `https://api.github.com/repos/${repo}/contents/${STORE_PATH}`,
  };
}

function getBlobConfig(env) {
  const token = String((env && env.BLOB_READ_WRITE_TOKEN) || '').trim();
  if (!token) throw new Error('Neither DATA_GH_TOKEN/DATA_GH_REPO nor BLOB_READ_WRITE_TOKEN is configured');
  const m = token.match(/^vercel_blob_rw_([a-zA-Z0-9]+)_/);
  if (!m) throw new Error('Invalid BLOB_READ_WRITE_TOKEN format');
  const storeId = m[1].toLowerCase();
  return {
    token,
    readUrl: `https://${storeId}.private.blob.vercel-storage.com/${STORE_PATH}?cache=0`,
    writeUrl: `https://blob.vercel-storage.com/?pathname=${encodeURIComponent(STORE_PATH)}`,
  };
}

async function readStore(env) {
  const gh = getGhConfig(env);
  if (gh) {
    const res = await fetch(gh.url, {
      headers: {
        Authorization: `Bearer ${gh.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'TileTapTimber-CF-Pages',
        'Cache-Control': 'no-cache',
      },
    });
    if (res.status === 404) {
      return { data: normalizeStore(null), etag: null };
    }
    if (!res.ok) {
      throw new Error(`GitHub store read failed (${res.status})`);
    }
    const payload = await res.json();
    const decoded = payload.content ? base64ToUtf8(payload.content) : '';
    const data = normalizeStore(decoded ? JSON.parse(decoded) : null);
    return { data, etag: payload.sha || null };
  }

  const { token, readUrl } = getBlobConfig(env);
  const res = await fetch(readUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      'x-api-version': API_VERSION,
      'Cache-Control': 'no-cache',
    },
  });
  if (res.status === 404) {
    return { data: normalizeStore(null), etag: null };
  }
  if (!res.ok) {
    throw new Error(`Blob read failed (${res.status})`);
  }
  const rawEtag = res.headers.get('etag');
  const etag = rawEtag ? rawEtag.replace(/^W\//, '') : null;
  return { data: normalizeStore(await res.json()), etag };
}

async function writeStore(env, data, etag) {
  const gh = getGhConfig(env);
  if (gh) {
    const body = {
      message: 'Update TileTapTimber store',
      content: utf8ToBase64(JSON.stringify(data, null, 2)),
    };
    if (etag) body.sha = etag;
    const res = await fetch(gh.url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${gh.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'TileTapTimber-CF-Pages',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (res.status === 409 || res.status === 422) {
      const err = new Error('CONCURRENT_MODIFICATION');
      err.code = 412;
      throw err;
    }
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`GitHub store write failed (${res.status}): ${txt}`);
    }
    return res.json();
  }

  const { token, writeUrl } = getBlobConfig(env);
  const headers = {
    Authorization: `Bearer ${token}`,
    'x-api-version': API_VERSION,
    'x-add-random-suffix': '0',
    'x-allow-overwrite': '1',
    'x-vercel-blob-access': 'private',
    'x-content-type': 'application/json',
    'x-cache-control-max-age': '0',
  };
  if (etag) headers['x-if-match'] = etag;
  const res = await fetch(writeUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(data),
  });
  if (res.status === 412) {
    const err = new Error('CONCURRENT_MODIFICATION');
    err.code = 412;
    throw err;
  }
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Blob write failed (${res.status}): ${txt}`);
  }
  return res.json();
}

function toPublicAvailability(store, now) {
  const booked = {};
  for (const b of store.bookings) {
    if (!b) continue;
    for (const occ of getOccupied(b)) {
      if (!isValidDateStr(occ.date) || occ.date < now.date) continue;
      if (!booked[occ.date]) booked[occ.date] = [];
      if (!booked[occ.date].includes(occ.slot)) booked[occ.date].push(occ.slot);
    }
  }
  const blockedDays = [...new Set(store.blockedDays.filter((d) => isValidDateStr(d) && d >= now.date))].sort();
  const blockedSlots = {};
  for (const item of store.blockedSlots) {
    if (!item || !isValidDateStr(item.date) || item.date < now.date) continue;
    const ns = normSlot(item.slot);
    if (!blockedSlots[item.date]) blockedSlots[item.date] = [];
    if (!blockedSlots[item.date].includes(ns)) blockedSlots[item.date].push(ns);
  }
  return {
    slots: SLOTS,
    booked,
    blockedDays,
    blockedSlots,
    serverDate: now.date,
    serverHour: now.hour,
    serverMinute: now.minute,
    timezone: 'Europe/London',
  };
}

// Constant-time secret PIN verification using Web Crypto SHA-256 digests
async function checkAdmin(request, env) {
  const expected = String((env && env.ADMIN_PIN) || '').trim();
  const provided = String(request.headers.get('x-admin-pin') || '').trim();
  if (!expected || !provided) return false;
  const enc = new TextEncoder();
  const [aBuf, bBuf] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
  ]);
  const a = new Uint8Array(aBuf);
  const b = new Uint8Array(bBuf);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function cleanStr(v, max = 200) {
  return String(v || '').trim().slice(0, max);
}

function cleanMoney(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function sortReceipts(list) {
  return [...(list || [])].sort((a, b) =>
    `${b.date || ''} ${b.createdAt || ''}`.localeCompare(`${a.date || ''} ${a.createdAt || ''}`)
  );
}

function sortQuotes(list) {
  return [...(list || [])].sort((a, b) =>
    `${b.createdAt || ''} ${b.date || ''}`.localeCompare(`${a.createdAt || ''} ${a.date || ''}`)
  );
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }

  const url = new URL(request.url);
  const adminParam = url.searchParams.get('admin');
  const isAdminReq = adminParam === '1' || adminParam === 'true';
  const now = getLondonNow();

  try {
    if (method === 'GET') {
      if (isAdminReq) {
        if (!(await checkAdmin(request, env))) {
          return jsonResponse({ error: 'Invalid admin PIN' }, 401);
        }
        const { data } = await readStore(env);
        const sortedBookings = [...data.bookings].sort((a, b) =>
          `${a.date} ${a.slot}`.localeCompare(`${b.date} ${b.slot}`)
        );
        return jsonResponse({
          ...toPublicAvailability(data, now),
          bookings: sortedBookings,
          quotes: sortQuotes(data.quotes),
          receipts: sortReceipts(data.receipts),
          settings: mergeSettings(data.settings),
        });
      }
      const { data } = await readStore(env);
      return jsonResponse(toPublicAvailability(data, now));
    }

    if (method === 'POST') {
      let body = {};
      try {
        body = await request.json();
        if (!body || typeof body !== 'object') body = {};
      } catch {
        body = {};
      }

      if (isAdminReq) {
        if (!(await checkAdmin(request, env))) {
          return jsonResponse({ error: 'Invalid admin PIN' }, 401);
        }
        const action = cleanStr(body.action, 40);
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, etag } = await readStore(env);
          if (action === 'toggle-day') {
            const date = cleanStr(body.date, 20);
            if (!isValidDateStr(date)) return jsonResponse({ error: 'Invalid date' }, 400);
            const idx = data.blockedDays.indexOf(date);
            if (idx >= 0) data.blockedDays.splice(idx, 1);
            else data.blockedDays.push(date);
            data.blockedDays.sort();
          } else if (action === 'toggle-slot') {
            const date = cleanStr(body.date, 20);
            const slot = cleanStr(body.slot, 10);
            if (!isValidDateStr(date) || !SLOTS.includes(slot)) {
              return jsonResponse({ error: 'Invalid date or slot' }, 400);
            }
            const idx = data.blockedSlots.findIndex((x) => x.date === date && normSlot(x.slot) === slot);
            if (idx >= 0) data.blockedSlots.splice(idx, 1);
            else data.blockedSlots.push({ date, slot });
          } else if (action === 'delete-booking') {
            const id = cleanStr(body.id, 80);
            if (!id) return jsonResponse({ error: 'Missing booking id' }, 400);
            data.bookings = data.bookings.filter((b) => b.id !== id);
          } else if (action === 'save-settings') {
            const s = body.settings && typeof body.settings === 'object' ? body.settings : {};
            data.settings = {
              businessName: cleanStr(s.businessName, 120) || DEFAULT_SETTINGS.businessName,
              address: cleanStr(s.address, 200) || DEFAULT_SETTINGS.address,
              phone: cleanStr(s.phone, 40) || DEFAULT_SETTINGS.phone,
              email: cleanStr(s.email, 120) || DEFAULT_SETTINGS.email,
              website: cleanStr(s.website, 120) || DEFAULT_SETTINGS.website,
              companyNo: cleanStr(s.companyNo, 40),
              bankAccountName: cleanStr(s.bankAccountName, 120),
              sortCode: cleanStr(s.sortCode, 30),
              accountNumber: cleanStr(s.accountNumber, 30),
            };
          } else if (action === 'save-receipt') {
            const r = body.receipt && typeof body.receipt === 'object' ? body.receipt : {};
            const customerName = cleanStr(r.customerName, 120);
            const rawItems = Array.isArray(r.items) ? r.items : [];
            const items = rawItems
              .map((it) => {
                const desc = cleanStr(it && it.description, 220);
                const qtyNum = Number(it && it.qty);
                const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.round(qtyNum * 100) / 100 : 1;
                const unitPrice = cleanMoney(it && it.unitPrice);
                const cost = Math.round(qty * unitPrice * 100) / 100;
                const category = it && it.category === 'parts' ? 'parts' : 'labour';
                return desc ? { description: desc, qty, unitPrice, cost, category } : null;
              })
              .filter(Boolean)
              .slice(0, 20);

            const service = cleanStr(r.service, 140) || (items[0] ? items[0].description : '');
            if (!customerName || (!service && !items.length)) {
              return jsonResponse({ error: 'Customer name and at least one service item are required.' }, 400);
            }

            let labour = 0;
            let parts = 0;
            if (items.length) {
              for (const it of items) {
                if (it.category === 'parts') parts += it.cost;
                else labour += it.cost;
              }
              labour = Math.round(labour * 100) / 100;
              parts = Math.round(parts * 100) / 100;
            } else {
              labour = cleanMoney(r.labour);
              parts = cleanMoney(r.parts);
            }

            const total = Math.round((labour + parts) * 100) / 100;
            const rDate = isValidDateStr(cleanStr(r.date, 20)) ? cleanStr(r.date, 20) : now.date;
            const dueDate = isValidDateStr(cleanStr(r.dueDate, 20)) ? cleanStr(r.dueDate, 20) : rDate;
            const methodPay = ['Bank Transfer', 'Cash', 'Card'].includes(r.paymentMethod) ? r.paymentMethod : 'Bank Transfer';

            let paidAmount;
            if (r.paidAmount !== undefined && r.paidAmount !== null && r.paidAmount !== '') {
              paidAmount = Math.min(total, cleanMoney(r.paidAmount));
            } else {
              paidAmount = r.status === 'unpaid' ? 0 : total;
            }
            const balance = Math.max(0, Math.round((total - paidAmount) * 100) / 100);
            const status = balance <= 0 && total > 0 ? 'paid' : paidAmount > 0 ? 'part' : 'unpaid';

            const existingId = cleanStr(r.id, 80);
            const existingIdx = existingId ? data.receipts.findIndex((x) => x.id === existingId) : -1;
            const nowIso = new Date().toISOString();

            const recordFields = {
              bookingId: cleanStr(r.bookingId, 80),
              quoteId: cleanStr(r.quoteId, 80),
              date: rDate,
              dueDate,
              customerName,
              email: cleanStr(r.email, 120),
              phone: cleanStr(r.phone, 40),
              address: cleanStr(r.address, 240),
              siteAddress: cleanStr(r.siteAddress, 240),
              service,
              description: cleanStr(r.description, 240),
              items,
              labour,
              parts,
              partsDesc: cleanStr(r.partsDesc, 160),
              total,
              paidAmount,
              balance,
              paymentMethod: methodPay,
              status,
              notes: cleanStr(r.notes, 300),
              updatedAt: nowIso,
            };

            if (existingIdx >= 0) {
              const prev = data.receipts[existingIdx];
              data.receipts[existingIdx] = {
                ...prev,
                ...recordFields,
                bookingId: recordFields.bookingId || prev.bookingId || '',
                quoteId: recordFields.quoteId || prev.quoteId || '',
              };
            } else {
              const nextSeq = Math.max(data.receiptSeq || 0, data.receipts.length) + 1;
              data.receiptSeq = nextSeq;
              const yr = rDate.slice(0, 4);
              const receiptNo = `TTT-${yr}-${String(nextSeq).padStart(4, '0')}`;
              data.receipts.push({
                id: shortId('rc'),
                receiptNo,
                ...recordFields,
                createdAt: nowIso,
              });
            }
            if (recordFields.quoteId) {
              const qObj = data.quotes.find((x) => x.id === recordFields.quoteId);
              if (qObj) qObj.status = 'invoiced';
            }
          } else if (action === 'delete-receipt') {
            const id = cleanStr(body.id, 80);
            if (!id) return jsonResponse({ error: 'Missing receipt id' }, 400);
            data.receipts = data.receipts.filter((x) => x.id !== id);
          } else if (action === 'update-quote-status') {
            const id = cleanStr(body.id, 80);
            const st = cleanStr(body.status, 20);
            if (!id || !['new', 'quoted', 'invoiced', 'cancelled', 'archived'].includes(st)) {
              return jsonResponse({ error: 'Invalid quote status' }, 400);
            }
            const qObj = data.quotes.find((x) => x.id === id);
            if (qObj) qObj.status = st;
          } else if (action === 'delete-quote') {
            const id = cleanStr(body.id, 80);
            if (!id) return jsonResponse({ error: 'Missing quote id' }, 400);
            data.quotes = data.quotes.filter((x) => x.id !== id);
          } else {
            return jsonResponse({ error: 'Unknown admin action' }, 400);
          }

          try {
            await writeStore(env, data, etag);
            const sortedBookings = [...data.bookings].sort((a, b) =>
              `${a.date} ${a.slot}`.localeCompare(`${b.date} ${b.slot}`)
            );
            return jsonResponse({
              ok: true,
              ...toPublicAvailability(data, now),
              bookings: sortedBookings,
              quotes: sortQuotes(data.quotes),
              receipts: sortReceipts(data.receipts),
              settings: mergeSettings(data.settings),
            });
          } catch (err) {
            if (err.code === 412 && attempt < 2) continue;
            throw err;
          }
        }
      }

      // Public customer Free Quote submission
      if (cleanStr(body.type, 20) === 'quote') {
        const name = cleanStr(body.name, 100);
        const phone = cleanStr(body.phone, 40);
        const email = cleanStr(body.email, 120);
        const postcode = cleanStr(body.postcode, 40);
        const address = cleanStr(body.address, 240);
        const service = cleanStr(body.service, 140) || 'Free Quote Request';
        const jobType = cleanStr(body.jobType, 120);
        const message = cleanStr(body.message, 1000);
        const page = cleanStr(body.page, 120) || '/';

        if (!name || (!phone && !email)) {
          return jsonResponse({ error: 'Please enter your name and contact details.' }, 400);
        }

        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, etag } = await readStore(env);
          const quote = {
            id: shortId('qt'),
            createdAt: new Date().toISOString(),
            date: now.date,
            status: 'new',
            service,
            jobType,
            name,
            phone,
            email,
            postcode,
            address,
            message,
            page,
          };
          data.quotes.push(quote);
          try {
            await writeStore(env, data, etag);
            return jsonResponse({ ok: true, quote: { id: quote.id } }, 201);
          } catch (err) {
            if (err.code === 412 && attempt < 2) continue;
            throw err;
          }
        }
      }

      // Public customer booking (Morning, Afternoon, Full Day, or Multi-Day 2–5 days)
      const date = cleanStr(body.date, 20);
      const slot = cleanStr(body.slot, 10);
      const daysRaw = parseInt(body.days, 10);
      const days = slot === 'multi' ? (Number.isInteger(daysRaw) ? daysRaw : 2) : 1;
      const name = cleanStr(body.name, 100);
      const phone = cleanStr(body.phone, 40);
      const email = cleanStr(body.email, 120);
      const postcode = cleanStr(body.postcode, 30);
      const address = cleanStr(body.address, 240);
      const service = cleanStr(body.service, 120) || 'General Inquiry';
      const message = cleanStr(body.message, 800);
      const page = cleanStr(body.page, 120) || '/';

      if (!isValidDateStr(date)) {
        return jsonResponse({ error: 'Please select a valid date.' }, 400);
      }
      if (![...SLOTS, 'full', 'multi'].includes(slot)) {
        return jsonResponse({ error: 'Please select Morning, Afternoon, Full Day, or Multi-Day.' }, 400);
      }
      if (slot === 'multi' && (days < 2 || days > 5)) {
        return jsonResponse({ error: 'Multi-day bookings can be between 2 and 5 consecutive days.' }, 400);
      }
      if (!name || !phone) {
        return jsonResponse({ error: 'Please enter your name and phone number.' }, 400);
      }

      const occupied = [];
      if (SLOTS.includes(slot)) {
        occupied.push({ date, slot });
      } else {
        for (let i = 0; i < days; i++) {
          const d = addDays(date, i);
          for (const s of SLOTS) occupied.push({ date: d, slot: s });
        }
      }

      for (const occ of occupied) {
        const diff = daysBetween(now.date, occ.date);
        if (diff < 0 || diff > 60) {
          return jsonResponse({ error: 'Bookings are open from today up to 60 days ahead.' }, 400);
        }
        const slotHour = parseInt(occ.slot.slice(0, 2), 10);
        if (diff === 0 && slotHour <= now.hour) {
          return jsonResponse({ error: 'That time slot has already passed today. Please pick a later slot or tomorrow.' }, 400);
        }
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, etag } = await readStore(env);
        const existingSet = new Set();
        for (const b of data.bookings) {
          for (const o of getOccupied(b)) existingSet.add(`${o.date}|${o.slot}`);
        }
        for (const blk of data.blockedSlots) {
          existingSet.add(`${blk.date}|${normSlot(blk.slot)}`);
        }

        for (const occ of occupied) {
          if (data.blockedDays.includes(occ.date)) {
            return jsonResponse({
              error: `Sorry, ${occ.date} is marked Day Off. Please pick another date or fewer days.`,
              availability: toPublicAvailability(data, now),
            }, 409);
          }
          if (existingSet.has(`${occ.date}|${occ.slot}`)) {
            return jsonResponse({
              error: slot === 'multi' || slot === 'full'
                ? `Sorry, part of your selected range (${occ.date}) is already booked. Please choose another date.`
                : 'That time slot is already booked. Please choose another available slot.',
              availability: toPublicAvailability(data, now),
            }, 409);
          }
        }

        const endDate = addDays(date, days - 1);
        const booking = {
          id: shortId('bk'),
          createdAt: new Date().toISOString(),
          date,
          endDate,
          days,
          slot,
          occupied,
          service,
          name,
          phone,
          email,
          postcode,
          address,
          message,
          page,
        };
        data.bookings.push(booking);

        try {
          await writeStore(env, data, etag);
          return jsonResponse({
            ok: true,
            booking: { id: booking.id, date: booking.date, endDate: booking.endDate, days: booking.days, slot: booking.slot, service: booking.service },
            availability: toPublicAvailability(data, now),
          }, 201);
        } catch (err) {
          if (err.code === 412 && attempt < 2) continue;
          throw err;
        }
      }
    }

    return jsonResponse({ error: 'Method not allowed' }, 405);
  } catch (err) {
    console.error(JSON.stringify({ fn: 'api/bookings', error: String(err && err.message ? err.message : err) }));
    return jsonResponse({ error: 'Could not reach booking schedule right now. Please try again or call +44 7438 709790.' }, 500);
  }
}
