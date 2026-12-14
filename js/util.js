(function(){try{var d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';d.appendChild(document.createElement('div'));d.appendChild(document.createElement('div'));document.documentElement.appendChild(d);var ok=d.scrollHeight===1;d.parentNode.removeChild(d);if(!ok)document.documentElement.className+=' no-fgap'}catch(e){}})();
/* أدوات عامة */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function toast(msg, ms = 2800) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toArDigits = (s) => String(s).replace(/\d/g, d => AR_DIGITS[d]);
const ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const VERSION_NAMES = ['أ', 'ب', 'ج', 'د'];

function shuffle(a, rnd = Math.random) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
/* مولّد عشوائي ثابت البذرة: النموذج نفسه يخرج بالترتيب نفسه كل مرة */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/* توزيع عدد صحيح على أوزان بطريقة أكبر الباقي */
function apportion(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map(w => total * w / sum);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
  return out;
}
function hijriToday() {
  try {
    const f = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return f.format(new Date()).replace(/\s*هـ/, '') + 'هـ';
  } catch (e) { return ''; }
}
function hijriYear() {
  try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric' }).format(new Date()).replace(/\D/g, ''); } catch (e) { return ''; }
}
function download(name, content, mime = 'application/octet-stream') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function fileToDataURL(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}
function bytesToBase64(bytes) {
  let bin = ''; const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}
/* تخزين آمن */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('تعذّر الحفظ في المتصفح: المساحة ممتلئة'); return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
/* IndexedDB لحفظ ملف الحقيبة بين الزيارات */
const idb = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('idb timeout')), 4000);
      try {
        const r = indexedDB.open('qgen', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => { clearTimeout(t); this._db = r.result; res(r.result); };
        r.onerror = r.onblocked = () => { clearTimeout(t); rej(r.error || new Error('blocked')); };
      } catch (e) { clearTimeout(t); rej(e); }
    });
  },
  // الحفظ اختياري: إن امتلأت المساحة أو منعها المتصفح لا يتعطل الرفع
  _tx(fn) {
    return new Promise(res => {
      const t = setTimeout(() => res(false), 6000);
      this.open().then(db => {
        try {
          const tx = db.transaction('files', fn.mode || 'readonly'), rq = fn(tx.objectStore('files'));
          tx.oncomplete = () => { clearTimeout(t); res(fn.get ? rq.result : true); };
          tx.onerror = tx.onabort = () => { clearTimeout(t); res(fn.get ? null : false); };
        } catch (e) { clearTimeout(t); res(fn.get ? null : false); }
      }, () => { clearTimeout(t); res(fn.get ? null : false); });
    });
  },
  put(k, v) { const f = st => st.put(v, k); f.mode = 'readwrite'; return this._tx(f); },
  get(k) { const f = st => st.get(k); f.get = true; return this._tx(f); },
  del(k) { const f = st => st.delete(k); f.mode = 'readwrite'; return this._tx(f); }
};
/* تحليل JSON من رد النموذج حتى لو أحاطه بنص */
function parseJSONLoose(text) {
  if (!text) throw new Error('رد فارغ');
  let t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch (e) { }
  const s = Math.min(...['{', '['].map(c => { const i = t.indexOf(c); return i < 0 ? Infinity : i; }));
  const e = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (s < Infinity && e > s) return JSON.parse(t.slice(s, e + 1));
  throw new Error('تعذّر قراءة رد النموذج');
}
