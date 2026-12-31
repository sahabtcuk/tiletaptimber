// Vercel Serverless Function: Shared Live Booking, Quotation & Invoice Store
// Supports Private GitHub JSON Store (DATA_GH_TOKEN + DATA_GH_REPO — free, 5,000 req/hr)
// or Private Vercel Blob Store (BLOB_READ_WRITE_TOKEN) as fallback.
// Working hours: Every day 09:00 – 13:00 & 14:00 – 18:00 UK time (Europe/London), 1-hour gap 13:00 – 14:00
// Supports: Morning (09:00–13:00), Afternoon (14:00–18:00), Full Day (09:00–18:00), and Multi-Day (2–5 consecutive full days).

const SLOTS = ['09:00', '14:00'];
const normSlot = (s) => (s === '13:00' ? '14:00' : s);
const BLOB_PATH = 'bookings.json';
const API_VERSION = '12';
const CACHE_TTL_MS = 60 * 1000;
let memCache = { data: null, etag: null, at: 0 };

function getGhConfig() {
  const token = String(process.env.DATA_GH_TOKEN || '').trim();
  const repo = String(process.env.DATA_GH_REPO || '').trim();
  if (!token || !repo) return null;
  return {
    token,
    url: `https://api.github.com/repos/${repo}/contents/${BLOB_PATH}`,
  };
}

function getBlobConfig() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('Neither DATA_GH_TOKEN/DATA_GH_REPO nor BLOB_READ_WRITE_TOKEN is configured');
  const m = token.match(/^vercel_blob_rw_([a-zA-Z0-9]+)_/);
  if (!m) throw new Error('Invalid BLOB_READ_WRITE_TOKEN format');
  const storeId = m[1].toLowerCase();
  return {
    token,
    readUrl: `https://${storeId}.private.blob.vercel-storage.com/${BLOB_PATH}?cache=0`,
    writeUrl: `https://blob.vercel-storage.com/?pathname=${encodeURIComponent(BLOB_PATH)}`,
  };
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
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute,
  };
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

function mergeSettings(raw) {
  return { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
}

async function readStore(opts = {}) {
  if (opts.allowCache && memCache.data && (Date.now() - memCache.at) < CACHE_TTL_MS) {
    return { data: memCache.data, etag: memCache.etag };
  }

  const gh = getGhConfig();
  if (gh) {
    const res = await fetch(gh.url, {
      headers: {
        Authorization: `Bearer ${gh.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'TileTapTimber-API',
        'Cache-Control': 'no-cache',
      },
    });
    if (res.status === 404) {
      const empty = normalizeStore(null);
      memCache = { data: empty, etag: null, at: Date.now() };
      return { data: empty, etag: null };
    }
    if (!res.ok) {
      throw new Error(`GitHub store read failed (${res.status})`);
    }
    const payload = await res.json();
    const decoded = Buffer.from(String(payload.content || '').replace(/\n/g, ''), 'base64').toString('utf8');
    const data = normalizeStore(decoded ? JSON.parse(decoded) : null);
    const etag = payload.sha || null;
    memCache = { data, etag, at: Date.now() };
    return { data, etag };
  }

  const { token, readUrl } = getBlobConfig();
  const res = await fetch(readUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      'x-api-version': API_VERSION,
      'Cache-Control': 'no-cache',
    },
  });
  if (res.status === 404) {
    const empty = normalizeStore(null);
    memCache = { data: empty, etag: null, at: Date.now() };
    return { data: empty, etag: null };
  }
  if (!res.ok) {
    throw new Error(`Blob read failed (${res.status})`);
  }
  const rawEtag = res.headers.get('etag');
  const etag = rawEtag ? rawEtag.replace(/^W\//, '') : null;
  const data = normalizeStore(await res.json());
  memCache = { data, etag, at: Date.now() };
  return { data, etag };
}

async function writeStore(data, etag) {
  const gh = getGhConfig();
  if (gh) {
    const body = {
      message: 'Update TileTapTimber store',
      content: Buffer.from(JSON.stringify(data, null, 2), 'utf8').toString('base64'),
    };
    if (etag) body.sha = etag;
    const res = await fetch(gh.url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${gh.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'TileTapTimber-API',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (res.status === 409 || res.status === 422) {
      memCache = { data: null, etag: null, at: 0 };
      const err = new Error('CONCURRENT_MODIFICATION');
      err.code = 412;
      throw err;
    }
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`GitHub store write failed (${res.status}): ${txt}`);
    }
    const json = await res.json();
    const newSha = (json && json.content && json.content.sha) || null;
    memCache = { data: normalizeStore(data), etag: newSha, at: Date.now() };
    return json;
  }

  const { token, writeUrl } = getBlobConfig();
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
    memCache = { data: null, etag: null, at: 0 };
    const err = new Error('CONCURRENT_MODIFICATION');
    err.code = 412;
    throw err;
  }
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Blob write failed (${res.status}): ${txt}`);
  }
  const out = await res.json();
  memCache = { data: normalizeStore(data), etag: null, at: Date.now() };
  return out;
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

function checkAdmin(req) {
  const expected = String(process.env.ADMIN_PIN || '').trim();
  const provided = String(req.headers['x-admin-pin'] || '').trim();
  return expected.length > 0 && provided.length > 0 && provided === expected;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return {}; }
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

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const now = getLondonNow();
  const isAdminReq = req.query && (req.query.admin === '1' || req.query.admin === 'true');

  try {
    if (req.method === 'GET') {
      if (isAdminReq) {
        if (!checkAdmin(req)) {
          return res.status(401).json({ error: 'Invalid admin PIN' });
        }
        const { data } = await readStore({ allowCache: false });
        const sortedBookings = [...data.bookings].sort((a, b) =>
          `${a.date} ${a.slot}`.localeCompare(`${b.date} ${b.slot}`)
        );
        return res.status(200).json({
          ...toPublicAvailability(data, now),
          bookings: sortedBookings,
          quotes: sortQuotes(data.quotes),
          receipts: sortReceipts(data.receipts),
          settings: mergeSettings(data.settings),
        });
      }
      const { data } = await readStore({ allowCache: true });
      return res.status(200).json(toPublicAvailability(data, now));
    }

    if (req.method === 'POST') {
      const body = await readBody(req);

      if (isAdminReq) {
        if (!checkAdmin(req)) {
          return res.status(401).json({ error: 'Invalid admin PIN' });
        }
        const action = cleanStr(body.action, 40);
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, etag } = await readStore();
          if (action === 'toggle-day') {
            const date = cleanStr(body.date, 20);
            if (!isValidDateStr(date)) return res.status(400).json({ error: 'Invalid date' });
            const idx = data.blockedDays.indexOf(date);
            if (idx >= 0) data.blockedDays.splice(idx, 1);
            else data.blockedDays.push(date);
            data.blockedDays.sort();
          } else if (action === 'toggle-slot') {
            const date = cleanStr(body.date, 20);
            const slot = cleanStr(body.slot, 10);
            if (!isValidDateStr(date) || !SLOTS.includes(slot)) {
              return res.status(400).json({ error: 'Invalid date or slot' });
            }
            const idx = data.blockedSlots.findIndex((x) => x.date === date && normSlot(x.slot) === slot);
            if (idx >= 0) data.blockedSlots.splice(idx, 1);
            else data.blockedSlots.push({ date, slot });
          } else if (action === 'delete-booking') {
            const id = cleanStr(body.id, 80);
            if (!id) return res.status(400).json({ error: 'Missing booking id' });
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
              return res.status(400).json({ error: 'Customer name and at least one service item are required.' });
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
            const method = ['Bank Transfer', 'Cash', 'Card'].includes(r.paymentMethod) ? r.paymentMethod : 'Bank Transfer';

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
              paymentMethod: method,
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
                id: `rc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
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
            if (!id) return res.status(400).json({ error: 'Missing receipt id' });
            data.receipts = data.receipts.filter((x) => x.id !== id);
          } else if (action === 'update-quote-status') {
            const id = cleanStr(body.id, 80);
            const st = cleanStr(body.status, 20);
            if (!id || !['new', 'quoted', 'invoiced', 'cancelled', 'archived'].includes(st)) {
              return res.status(400).json({ error: 'Invalid quote status' });
            }
            const qObj = data.quotes.find((x) => x.id === id);
            if (qObj) qObj.status = st;
          } else if (action === 'delete-quote') {
            const id = cleanStr(body.id, 80);
            if (!id) return res.status(400).json({ error: 'Missing quote id' });
            data.quotes = data.quotes.filter((x) => x.id !== id);
          } else {
            return res.status(400).json({ error: 'Unknown admin action' });
          }

          try {
            await writeStore(data, etag);
            const sortedBookings = [...data.bookings].sort((a, b) =>
              `${a.date} ${a.slot}`.localeCompare(`${b.date} ${b.slot}`)
            );
            return res.status(200).json({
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

      // Public customer Free Quote submission (saved privately for Owner Admin Quotations tab)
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
          return res.status(400).json({ error: 'Please enter your name and contact details.' });
        }

        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, etag } = await readStore();
          const quote = {
            id: `qt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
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
            await writeStore(data, etag);
            return res.status(201).json({ ok: true, quote: { id: quote.id } });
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
        return res.status(400).json({ error: 'Please select a valid date.' });
      }
      if (![...SLOTS, 'full', 'multi'].includes(slot)) {
        return res.status(400).json({ error: 'Please select Morning, Afternoon, Full Day, or Multi-Day.' });
      }
      if (slot === 'multi' && (days < 2 || days > 5)) {
        return res.status(400).json({ error: 'Multi-day bookings can be between 2 and 5 consecutive days.' });
      }
      if (!name || !phone) {
        return res.status(400).json({ error: 'Please enter your name and phone number.' });
      }

      // Build list of all (date, slot) cells to reserve atomically
      const occupied = [];
      if (SLOTS.includes(slot)) {
        occupied.push({ date, slot });
      } else {
        for (let i = 0; i < days; i++) {
          const d = addDays(date, i);
          for (const s of SLOTS) occupied.push({ date: d, slot: s });
        }
      }

      // Validate date bounds & passed times
      for (const occ of occupied) {
        const diff = daysBetween(now.date, occ.date);
        if (diff < 0 || diff > 60) {
          return res.status(400).json({ error: 'Bookings are open from today up to 60 days ahead.' });
        }
        const slotHour = parseInt(occ.slot.slice(0, 2), 10);
        if (diff === 0 && slotHour <= now.hour) {
          return res.status(400).json({ error: 'That time slot has already passed today. Please pick a later slot or tomorrow.' });
        }
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, etag } = await readStore();
        const existingSet = new Set();
        for (const b of data.bookings) {
          for (const o of getOccupied(b)) existingSet.add(`${o.date}|${o.slot}`);
        }
        for (const blk of data.blockedSlots) {
          existingSet.add(`${blk.date}|${normSlot(blk.slot)}`);
        }

        for (const occ of occupied) {
          if (data.blockedDays.includes(occ.date)) {
            return res.status(409).json({
              error: `Sorry, ${occ.date} is marked Day Off. Please pick another date or fewer days.`,
              availability: toPublicAvailability(data, now),
            });
          }
          if (existingSet.has(`${occ.date}|${occ.slot}`)) {
            return res.status(409).json({
              error: slot === 'multi' || slot === 'full'
                ? `Sorry, part of your selected range (${occ.date}) is already booked. Please choose another date.`
                : 'That time slot is already booked. Please choose another available slot.',
              availability: toPublicAvailability(data, now),
            });
          }
        }

        const endDate = addDays(date, days - 1);
        const booking = {
          id: `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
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
          await writeStore(data, etag);
          return res.status(201).json({
            ok: true,
            booking: { id: booking.id, date: booking.date, endDate: booking.endDate, days: booking.days, slot: booking.slot, service: booking.service },
            availability: toPublicAvailability(data, now),
          });
        } catch (err) {
          if (err.code === 412 && attempt < 2) continue;
          throw err;
        }
      }
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/bookings]', err);
    return res.status(500).json({ error: 'Could not reach booking schedule right now. Please try again or call +44 7438 709790.' });
  }
};
