/* استيراد أسئلة إلى البنك: Word وPDF وExcel وMoodle XML وBlackboard وGIFT/Aiken والنص
   الإجابة الصحيحة تُعرف من: سطر «الإجابة: ب»، أو مفتاح الإجابات آخر الملف، أو نجمة أو ✓ قبل الخيار أو بعده،
   أو (في Word) خيار بخط عريض أو تحته خط أو ملوّن أو مظلّل أو محاط بإطار أو دائرة، أو (في Excel) عمود الإجابة أو خلية ملوّنة. */

const IMP_BIDI = /[‎‏‪-‮⁦-⁩﻿]/g;
const EM_ON = '\u0001', EM_OFF = '\u0002';
const AR_LET = 'أبجدهوزح', LA_LET = 'abcdefgh';
const MARK_CH = '*✓✔√☑✅★⭐';
const MARK_RE = new RegExp(`^[\\s${MARK_CH}]*[${MARK_CH}]+\\s*|\\s*[${MARK_CH}]+[\\s${MARK_CH}]*$`);
const CIRCLED = 'ⓐⓑⓒⓓⓔⓕⓖⓗ', CIRCLED_U = 'ⒶⒷⒸⒹⒺⒻⒼⒽ';

function latinDigits(s) { return String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }
function plainOf(s) { return String(s).replace(/[\u0001\u0002\u0003]/g, ''); }
function emRatio(s) {
  let on = false, a = 0, b = 0;
  for (const ch of String(s)) { if (ch === EM_ON) on = true; else if (ch === EM_OFF) on = false; else if (ch.trim()) { b++; if (on) a++; } }
  return b ? a / b : 0;
}
function letterIdx(l) {
  l = String(l).trim().replace(/ـ/g, '');
  if (!l) return -1;
  let i = CIRCLED.indexOf(l); if (i >= 0) return i; i = CIRCLED_U.indexOf(l); if (i >= 0) return i;
  i = LA_LET.indexOf(l.toLowerCase()); if (i >= 0 && l.length === 1) return i;
  if (l === 'ا' || l === 'أ' || l === 'آ') return 0;
  if (l === 'ه' || l === 'هـ') return 4;
  i = AR_LET.indexOf(l); return l.length === 1 ? i : -1;
}
const TRUE_RE = /^(?:صح|صحيح|صحيحة|نعم|true|t|√|✓|✔|☑)$/i, FALSE_RE = /^(?:خطأ|خطا|خاطئ|خاطئة|لا|false|f|×|✗|✘|x)$/i;

/* إصلاح ما تفسده خطوط Word في ملفات PDF العربية (حروف الربط المعكوسة) — قواعد آمنة فقط */
function fixPdfArabic(s) {
  return s.replace(/ى(?=[ء-ي])/g, m => m)      // تُعالج أدناه
    .replace(/(^|\s)اإل/g, '$1الإ').replace(/(^|\s)األ/g, '$1الأ').replace(/(^|\s)اآل/g, '$1الآ')
    .replace(/(^|\s)اال/g, '$1الا').replace(/(^|\s)امل/g, '$1الم').replace(/(^|\s)(و|ف|ب|ك)امل/g, '$1$2الم')
    .replace(/ى([ء-ي])/g, '$1ى')                 // الألف المقصورة لا تأتي إلا آخر الكلمة
    .replace(/(^|\s)يف(?=\s|$)/g, '$1في').replace(/(^|\s)غري(?=\s|$)/g, '$1غير').replace(/(^|\s)(و|ف|ب)?ا(خ|ج|ح)ل/g, '$1$2ال$3').replace(/(^|\s)ال(?=\s)/g, '$1لا');
}
const PDF_GARBLE = /(^|\s)(عىل|إىل|يف|اإل|األ|امل)/g;

const JUNK_RE = /(المملكة العربية|المؤسسة العامة|الإدارة العامة|الادارة العامة|الكلية التقنية|المعهد|^قسم\s|^تخصص|اسم المتدرب|اسم الطالب|الرقم التدريبي|الرقم الأكاديمي|اسم المقرر|رمز المقرر|الفصل التدريبي|الفصل الدراسي|زمن الاختبار|يوم الاختبار|^التاريخ|^الدرجة|^الشعبة|^شعبة|^الصفحة|صفحة\s*\d+|^\d+\s*\/\s*\d+$|انتهت الأسئلة|مع (أطيب|أصدق|تمنياتي)|بالتوفيق|Page\s*\d|KINGDOM|Corporation|College of)/i;
const SECTION_RE = /^\s*(?:السؤال|سؤال|القسم|الجزء|المجموعة|Question|Part|Section)\s*(?:ال)?(?:أول|اول|ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|[0-9]+|[IVX]+)\b/i;
function ctxOf(t) {
  if (/صح\s*(?:أو|او|ام|أم|\/)\s*(?:ال)?خط|علامة\s*\(?\s*[√✓✔]|[✓√✔].{0,40}[×✗]|true\s*(?:or|\/)\s*false/i.test(t)) return 'tf';
  if (/اختر|اختيار|ضع دائرة|ظلل|choose|multiple choice/i.test(t)) return 'mcq';
  if (/صحيحة|خاطئة|خطأ/.test(t)) return 'tf';
  if (/أكمل|اكمل|املأ|املئ|الفراغ|fill/i.test(t)) return 'fill';
  if (/صِل|صل\s|اربط|زاوج|match/i.test(t)) return 'match';
  if (/رتب|رتّب|order/i.test(t)) return 'order';
  if (/مقالي|ناقش|اشرح|essay/i.test(t)) return 'essay';
  if (/عرّف|عرف|وضح|وضّح|علل|علّل|اذكر|قارن|أجب|اجب|short/i.test(t)) return 'short';
  return '';
}
const KEY_HEAD_RE = /(مفتاح|نموذج)\s*(ال)?(إجاب|اجاب|الحل)|الإجابات الصحيحة|الاجابات الصحيحة|answer\s*key/i;
const ANS_LINE_RE = /^\s*[\(\[]?\s*(?:ال)?(?:إجابة|اجابة|جواب|الحل|answer)(?:\s*(?:ال)?(?:صحيحة|صحيح|نموذجية|correct))?\s*[\)\]]?\s*[:：\-=]\s*(.+)$/i;
const Q_START_RE = /^\s*(?:س|سؤال|Q)?\s*[\(\[]?\s*([0-9]{1,3})\s*[\)\]\.\-ـ:]\s*(\S.*)$/i;
// علامة خيار: أ) أ- (أ) a) a. A- ⓐ ، ويسبقها بداية السطر أو مسافة
const OPT_RE = /(^|[\s\u0001\u0002\u0003])[\(\[]?\s*([a-hA-H]|[أاآبجدوزح]|هـ|ه|[ⓐ-ⓗⒶ-Ⓗ])\s*[\)\]\-\.ـ:](?=[\s\u0001\u0002]|$)|(^|[\s\u0001\u0002\u0003])\(?\s*([a-hA-H]|[أبجد])\s*\)(?=[\u0621-\u064A])|(^|[\s\u0001\u0002])([ⓐ-ⓗⒶ-Ⓗ])(?=[\s\u0001\u0002])/g;

function findOptMarkers(line) {
  const out = []; let m; OPT_RE.lastIndex = 0;
  while ((m = OPT_RE.exec(line))) {
    const lt = m[2] || m[4] || m[6], lead = (m[1] || m[3] || m[5] || '').length;
    const idx = letterIdx(lt); if (idx < 0) continue;
    out.push({ idx, circled: /[ⓐ-ⓗⒶ-Ⓗ]/.test(lt) || line[m.index + lead - 1] === '\u0003' || line[m.index] === '\u0003', start: m.index + lead, end: OPT_RE.lastIndex });
  }
  return out;
}
/* السطر سطر خيارات إن بدأ بعلامة خيار، أو حوى علامتين متتاليتين أو أكثر */
function splitOptions(line) {
  const t = line.replace(/^[\s\u0001\u0002]+/, '');
  const off = line.length - t.length;
  const mk = findOptMarkers(line);
  if (!mk.length) return null;
  const startsWith = mk[0].start - off <= 1 || plainOf(line.slice(0, mk[0].start)).trim() === '';
  // تحقق من التتابع (a ثم b ...) لتجنب الحروف العارضة في النص
  const seq = []; mk.forEach(x => { if (!seq.length || x.idx === seq[seq.length - 1].idx + 1 || (x.idx === 0 && !seq.length)) seq.push(x); });
  const use = seq.length >= 2 ? seq : (startsWith ? [mk[0]] : []);
  if (!use.length || (!startsWith && use.length < 2)) return null;
  const emOpen = pos => { const a = line.lastIndexOf(EM_ON, pos - 1), b = line.lastIndexOf(EM_OFF, pos - 1); return a > b; };
  let before = line.slice(0, use[0].start);
  const opts = use.map((x, i) => ({ idx: x.idx, circled: x.circled, raw: (emOpen(x.end) ? EM_ON : '') + line.slice(x.end, i + 1 < use.length ? use[i + 1].start : line.length) }));
  // علامة (✓ أو *) بين خيارين تتبع الأقرب إليها: «الإدارة   ✓ ج-» للخيار التالي
  const tail = new RegExp(`(\\s*)([${MARK_CH}]+)(\\s*)$`);
  const bm = plainOf(before).match(tail); if (bm) { before = plainOf(before).replace(tail, ''); opts[0].pre = true; }
  for (let i = 0; i + 1 < opts.length; i++) { const m = plainOf(opts[i].raw).match(tail); if (m && m[3].length <= m[1].length) { opts[i].raw = plainOf(opts[i].raw).replace(tail, ''); opts[i + 1].pre = true; } }
  return { before, opts };
}
function cleanOpt(raw, pre) {
  let s = raw, mark = !!pre, em = emRatio(raw);
  let p = plainOf(s).trim();
  if (MARK_RE.test(p)) { mark = true; p = p.replace(MARK_RE, '').trim(); }
  if (/\((?:صح|صحيح|✓|√|✔)\)\s*$/.test(p)) { mark = true; p = p.replace(/\((?:صح|صحيح|✓|√|✔)\)\s*$/, '').trim(); }
  p = p.replace(/[\s\.،,;؛]+$/, '').replace(/^\s*[\.\-ـ:]\s*/, '');
  return { text: p, mark, em };
}
function keyValue(v) { v = String(v).trim().replace(/[\(\)\[\]]/g, '').trim(); if (TRUE_RE.test(v)) return true; if (FALSE_RE.test(v)) return false; const i = letterIdx(v); return i >= 0 ? i : v; }

/* المحلّل العام لأسطر Word وPDF والنص */
function parseQuestionLines(lines, o = {}) {
  const qs = [], key = new Map(); let cur = null, ctx = '', last = 0, keyMode = false, pending = [], keyText = [];
  const close = () => { if (cur) { qs.push(cur); cur = null; } };
  const newQ = (num, stem) => { close(); cur = { num, ctx, stem: stem ? [stem] : [], opts: [], ansLine: null, oval: false }; pending = []; };
  for (const L of lines) {
    let line = (typeof L === 'string' ? L : L.s).replace(IMP_BIDI, '').replace(/[ⓐ-ⓗ]/g, c => '\u0003' + 'abcdefgh'[CIRCLED.indexOf(c)] + ') ').replace(/[Ⓐ-Ⓗ]/g, c => '\u0003' + 'abcdefgh'[CIRCLED_U.indexOf(c)] + ') ').normalize('NFKC');
    if (o.pdf) line = fixPdfArabic(line);
    line = latinDigits(line).replace(/[ \t]+/g, ' ');
    const plain = plainOf(line).trim();
    if (!plain) continue;
    if (KEY_HEAD_RE.test(plain) && plain.length < 60) { close(); keyMode = true; continue; }
    if (keyMode) { keyText.push(plain); continue; }
    const am = plain.match(ANS_LINE_RE);
    if (am && cur) { cur.ansLine = am[1].trim(); continue; }
    if (SECTION_RE.test(plain) || (!Q_START_RE.test(plain) && ctxOf(plain) && /[:：]\s*$/.test(plain) && plain.length < 160 && !splitOptions(line))) {
      close(); ctx = ctxOf(plain) || ctx; last = 0; continue;
    }
    const qm = plain.match(Q_START_RE);
    const so = splitOptions(line);
    if (qm && !(so && plainOf(so.before).trim() === '')) {
      const n = +qm[1];
      if (n === last + 1 || n === 1 || last === 0 || (n > last && n <= last + 3)) {
        last = n;
        // السؤال وخياراته في سطر واحد
        const rest = line.replace(/^[\s\u0001\u0002]*(?:س|سؤال|Q)?\s*[\(\[]?\s*[0-9]{1,3}\s*[\)\]\.\-ـ:]\s*/i, '');
        const so2 = splitOptions(rest);
        if (so2 && so2.opts.length >= 2 && plainOf(so2.before).trim()) { newQ(n, plainOf(so2.before).trim()); so2.opts.forEach(x => cur.opts.push(Object.assign(cleanOpt(x.raw, x.pre), { idx: x.idx, circled: x.circled }))); }
        else newQ(n, plainOf(qm[2]).trim());
        if (L.oval) cur.oval = true;
        continue;
      }
    }
    if (so) {
      // سؤال بلا ترقيم: خيارات تبدأ بـ (أ) بعد أسطر نصية
      if ((!cur || (cur.opts.length && so.opts[0].idx === 0)) && pending.length) { newQ(0, pending.slice(-3).join(' ')); }
      if (!cur) { pending = []; continue; }
      const pre = plainOf(so.before).trim(); if (pre && !cur.opts.length) cur.stem.push(pre);
      so.opts.forEach(x => cur.opts.push(Object.assign(cleanOpt(x.raw, x.pre), { idx: x.idx, circled: x.circled, oval: !!L.oval && so.opts.length === 1 })));
      continue;
    }
    if (JUNK_RE.test(plain)) { pending = []; continue; }
    if (cur && !cur.opts.length && cur.stem.join(' ').length < 600) { cur.stem.push(plain); if (L.oval) cur.oval = true; }
    else pending.push(plain);
  }
  close();
  // مفتاح الإجابات
  if (keyText.length) {
    const all = keyText.join(' ');
    const re = /([0-9]{1,3})\s*[\)\.\-ـ:=]?\s*\(?\s*([a-hA-H]|[أاآبجدهوزح]|هـ|صح|صحيحة|خطأ|خطا|خاطئة|true|false|√|✓|×|✗)(?=[\s\)\.,،]|$)/gi;
    let m; while ((m = re.exec(all))) if (!key.has(+m[1])) key.set(+m[1], keyValue(m[2]));
    if (key.size < 2) {   // جدول: صف أرقام ثم صف إجابات
      const nums = keyText.filter(t => /^[0-9\s]+$/.test(t)).join(' ').split(/\s+/).filter(Boolean), vals = keyText.filter(t => !/^[0-9\s]+$/.test(t)).join(' ').split(/\s+/).filter(Boolean);
      nums.forEach((n, i) => { if (vals[i] != null) key.set(+n, keyValue(vals[i])); });
    }
  }
  return qs.map(q => finishQ(q, key)).filter(Boolean);
}

function finishQ(q, key) {
  let stem = q.stem.join(' ').replace(/\s+/g, ' ').trim();
  const opts = q.opts.slice().sort((a, b) => a.idx - b.idx).filter((o, i, a) => !i || o.idx !== a[i - 1].idx);
  let type = q.ctx === 'essay' ? 'essay' : q.ctx === 'match' || q.ctx === 'order' ? 'short' : '', answer = null, src = '';
  let ans = q.ansLine != null ? keyValue(q.ansLine) : (q.num && key.has(q.num) ? key.get(q.num) : null);
  const ansSrc = q.ansLine != null ? 'سطر الإجابة' : 'مفتاح الإجابات';
  if (opts.length >= 2) {
    const tfOpts = opts.length === 2 && opts.every(o => TRUE_RE.test(o.text) || FALSE_RE.test(o.text));
    const pick = () => {
      if (typeof ans === 'number' && ans < opts.length) { src = ansSrc; return ans; }
      if (typeof ans === 'string') { const k = opts.findIndex(o => normStem(o.text) === normStem(ans)); if (k >= 0) { src = ansSrc; return k; } }
      let k = opts.filter(o => o.mark); if (k.length === 1) { src = 'علامة بجانب الخيار'; return opts.indexOf(k[0]); }
      k = opts.filter(o => o.circled); if (k.length === 1 && opts.length > 1) { src = 'دائرة حول الحرف'; return opts.indexOf(k[0]); }
      k = opts.filter(o => o.em >= 0.6); if (k.length === 1) { src = 'تنسيق الخيار (عريض/خط/لون/تظليل)'; return opts.indexOf(k[0]); }
      k = opts.filter(o => o.oval); if (k.length === 1) { src = 'دائرة مرسومة'; return opts.indexOf(k[0]); }
      return null;
    };
    const a = pick();
    if (tfOpts) { type = 'tf'; answer = a == null ? null : TRUE_RE.test(opts[a].text); }
    else { type = 'mcq'; answer = a; }
    return { type, stem, options: tfOpts ? undefined : opts.map(o => o.text), answer, src };
  }
  // بلا خيارات
  const tfMark = stem.match(/[\(\[]\s*(صح|صحيح|صحيحة|خطأ|خطا|خاطئة|√|✓|✔|×|✗|x|X)\s*[\)\]]\s*\.?\s*$|^\s*[\(\[]\s*(صح|صحيح|صحيحة|خطأ|خطا|خاطئة|√|✓|✔|×|✗|x|X)\s*[\)\]]/);
  const emptyBr = /[\(\[]\s*[\)\]]\s*\.?\s*$|^\s*[\(\[]\s*[\)\]]/.test(stem);
  if (q.ctx === 'tf' || tfMark || emptyBr || typeof ans === 'boolean') {
    if (tfMark && typeof ans !== 'boolean') { ans = TRUE_RE.test(tfMark[1] || tfMark[2]); src = 'علامة بين القوسين'; } else if (typeof ans === 'boolean') src = ansSrc;
    stem = stem.replace(/[\(\[]\s*(صح|صحيح|صحيحة|خطأ|خطا|خاطئة|√|✓|✔|×|✗|x|X)?\s*[\)\]]\s*\.?\s*$/, '').replace(/^\s*[\(\[]\s*(صح|صحيح|صحيحة|خطأ|خطا|خاطئة|√|✓|✔|×|✗|x|X)?\s*[\)\]]\s*/, '').trim();
    return { type: 'tf', stem, answer: typeof ans === 'boolean' ? ans : null, src };
  }
  if (q.ctx === 'fill' || /\.{4,}|_{3,}|…{2,}/.test(stem)) {
    const answers = typeof ans === 'string' ? ans.split(/\s*[،,|]\s*/).filter(Boolean) : [];
    return { type: 'fill', stem: stem.replace(/\.{4,}|…{2,}|_{4,}/g, '______'), answers, answer: answers.length ? true : null, src: answers.length ? ansSrc : '' };
  }
  if (!stem) return null;
  return { type: type || 'short', stem, answerText: typeof ans === 'string' ? ans : '', answer: true, src: typeof ans === 'string' ? ansSrc : '' };
}

/* ===== قراءة Word مع التنسيق: عريض، تحته خط، لون، تظليل، إطار، ودوائر مرسومة، والترقيم التلقائي ===== */
async function docxLines(buf) {
  const zip = await JSZip.loadAsync(buf);
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const dom = new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'), 'application/xml');
  // صيغ الترقيم: رقم للسؤال، وحرف للخيار
  const fmt = {};
  const nf = zip.file('word/numbering.xml');
  if (nf) {
    const nd = new DOMParser().parseFromString(await nf.async('string'), 'application/xml'), abs = {};
    [...nd.getElementsByTagNameNS(W, 'abstractNum')].forEach(a => { abs[a.getAttributeNS(W, 'abstractNumId')] = [...a.getElementsByTagNameNS(W, 'lvl')].map(l => (l.getElementsByTagNameNS(W, 'numFmt')[0] || { getAttributeNS: () => 'decimal' }).getAttributeNS(W, 'val')); });
    [...nd.getElementsByTagNameNS(W, 'num')].forEach(n => { const a = n.getElementsByTagNameNS(W, 'abstractNumId')[0]; if (a) fmt[n.getAttributeNS(W, 'numId')] = abs[a.getAttributeNS(W, 'val')] || []; });
  }
  // الترقيم المعرّف في نمط الفقرة (مثل «List Number»)
  const styleNum = {};
  const sf = zip.file('word/styles.xml');
  if (sf) {
    const sd = new DOMParser().parseFromString(await sf.async('string'), 'application/xml');
    [...sd.getElementsByTagNameNS(W, 'style')].forEach(st => { const np = st.getElementsByTagNameNS(W, 'numPr')[0]; if (np) { const id = np.getElementsByTagNameNS(W, 'numId')[0], lv = np.getElementsByTagNameNS(W, 'ilvl')[0]; styleNum[st.getAttributeNS(W, 'styleId')] = { id: id ? id.getAttributeNS(W, 'val') : '', lv: lv ? +lv.getAttributeNS(W, 'val') : 0 }; } });
  }
  const on = (rPr, tag) => { const e = rPr && rPr.getElementsByTagNameNS(W, tag)[0]; if (!e) return false; const v = e.getAttributeNS(W, 'val'); return v == null || !/^(0|false|none|off)$/i.test(v); };
  const emOf = rPr => {
    if (!rPr) return false;
    if (on(rPr, 'b') || on(rPr, 'u') || on(rPr, 'highlight') || rPr.getElementsByTagNameNS(W, 'bdr').length) return true;
    const c = rPr.getElementsByTagNameNS(W, 'color')[0]; if (c) { const v = (c.getAttributeNS(W, 'val') || '').toLowerCase(); if (v && v !== 'auto' && v !== '000000' && !/^(0{6}|1{6}|2{6}|3{6}|40404\d)$/.test(v)) return true; }
    const sh = rPr.getElementsByTagNameNS(W, 'shd')[0]; if (sh) { const f = (sh.getAttributeNS(W, 'fill') || '').toLowerCase(); if (f && f !== 'auto' && f !== 'ffffff') return true; }
    return false;
  };
  const cnt = {}, letterKeys = new Set(); let lines = [], qNumId = null;
  const body = dom.getElementsByTagNameNS(W, 'body')[0];
  const ps = [...body.getElementsByTagNameNS(W, 'p')];
  for (const p of ps) {
    if (p.parentNode && p.parentNode.localName === 'txbxContent') continue;   // نص داخل مربع نص يُقرأ مع فقرته
    let s = '';
    for (const r of p.getElementsByTagNameNS(W, 'r')) {
      let par = r.parentNode; while (par && par.localName !== 'p') par = par.parentNode;
      if (par !== p) continue;
      let t = '';
      for (const ch of r.childNodes) { if (ch.localName === 't') t += ch.textContent; else if (ch.localName === 'tab' || ch.localName === 'br') t += ' '; else if (ch.localName === 'sym') t += '✓'; }
      if (!t) continue;
      const rPr = r.getElementsByTagNameNS(W, 'rPr')[0];
      s += emOf(rPr) && t.trim() ? EM_ON + t + EM_OFF : t;
    }
    const xml = p.getElementsByTagName('*'); let oval = false;
    for (const e of xml) { if ((e.localName === 'prstGeom' && /ellipse|oval|flowChartConnector/i.test(e.getAttribute('prst') || '')) || e.localName === 'oval') { oval = true; break; } }
    // الترقيم التلقائي
    const numPr = p.getElementsByTagNameNS(W, 'numPr')[0];
    const ps0 = p.getElementsByTagNameNS(W, 'pStyle')[0], sn = ps0 && styleNum[ps0.getAttributeNS(W, 'val')];
    if (!numPr && !sn && plainOf(s).trim()) qNumId = null;   // فقرة عادية (عنوان قسم) تبدأ قائمة جديدة
    if (numPr || sn) {
      const idE = numPr && numPr.getElementsByTagNameNS(W, 'numId')[0], lvE = numPr && numPr.getElementsByTagNameNS(W, 'ilvl')[0];
      const id = idE ? idE.getAttributeNS(W, 'val') : sn.id;
      const lv = lvE ? +lvE.getAttributeNS(W, 'val') : (sn ? sn.lv : 0);
      if (id === '0') { lines.push({ s, oval }); continue; }
      let f = (fmt[id] || [])[lv] || (lv ? 'lowerLetter' : 'decimal');
      // قائمة مرقمة ثانية تحت السؤال (أو مستوى أعمق) هي خياراته
      if (!/letter|alpha|abjad|bullet/i.test(f)) { if (lv > 0 || (qNumId != null && id !== qNumId)) f = 'lowerLetter'; else qNumId = id; }
      if (/letter|alpha|abjad|hindi|arabicAlpha|arabicAbjad/i.test(f)) { const k = id + ':' + lv; letterKeys.add(k); cnt[k] = (cnt[k] || 0) + 1; s = 'abcdefgh'[(cnt[k] - 1) % 8] + ') ' + s; }
      else if (/decimal|number|arabic/i.test(f) && f !== 'bullet') { const k = id + ':' + lv; cnt[k] = (cnt[k] || 0) + 1; Object.keys(cnt).forEach(x => { if (x.startsWith(id + ':') && +x.split(':')[1] > lv) delete cnt[x]; }); s = cnt[k] + '. ' + s; }
    }
    // سؤال جديد (مرقّم آليًا أو يدويًا): تبدأ حروف خياراته من (أ)
    if (Q_START_RE.test(plainOf(s))) letterKeys.forEach(x => delete cnt[x]);
    lines.push({ s, oval });
  }
  return lines;
}

/* ===== Excel: عمود الإجابة، أو خلية خيار ملوّنة، أو نجمة ===== */
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل مكتبة Excel من الإنترنت. جرّب شبكة أخرى ثم أعد المحاولة.')); document.head.appendChild(s); }); }
async function ensureXLSX() { if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); return window.XLSX; }
const COL = {
  type: /^(نوع|النوع|نوع السؤال|type)$/i, stem: /(السؤال|نص السؤال|العبارة|question|stem)/i,
  answer: /(الإجابة|الاجابة|الجواب|الصحيح|answer|correct|key)/i, diff: /(الصعوبة|difficulty)/i, unit: /(الوحدة|الفصل|unit|chapter)/i,
  explanation: /(الشرح|التعليل|التوضيح|explanation|feedback)/i, marks: /(الدرجة|marks|points|grade)/i, bloom: /(بلوم|المستوى|bloom|level)/i,
  opt: /^(?:ال)?(?:خيار|اختيار|بديل|option|choice)?\s*[\(\-]?\s*([أابجدهوزa-hA-H]|هـ|[1-8])\s*[\)]?$|^(?:ال)?(?:خيار|اختيار|بديل|option|choice)\s*[0-9]+$/i
};
const TYPE_WORDS = [[/اختيار|متعدد|mcq|multiple|mc/i, 'mcq'], [/صح|خطأ|tf|true/i, 'tf'], [/أكمل|اكمل|فراغ|fill|fib/i, 'fill'], [/قصير|short|sr/i, 'short'], [/مقال|essay|ess/i, 'essay'], [/مسأل|حساب|calc/i, 'calc']];
async function xlsxQuestions(buf) {
  const X = await ensureXLSX();
  const wb = X.read(buf, { type: 'array', cellStyles: true });
  const out = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name]; if (!ws['!ref']) continue;
    const R = X.utils.decode_range(ws['!ref']);
    const cell = (r, c) => ws[X.utils.encode_cell({ r, c })];
    const val = (r, c) => { const x = cell(r, c); return x ? latinDigits(String(x.w != null ? x.w : x.v)).trim() : ''; };
    const filled = (r, c) => { const x = cell(r, c); const f = x && x.s && (x.s.fgColor || (x.s.fill && x.s.fill.fgColor)); const rgb = f && (f.rgb || f.theme != null && 'theme'); return !!rgb && !/^(FF)?FFFFFF$/i.test(String(rgb)) && String(rgb) !== '0'; };
    // صف العناوين
    let hr = -1, map = {};
    for (let r = R.s.r; r <= Math.min(R.e.r, R.s.r + 10); r++) {
      const m = {}; for (let c = R.s.c; c <= R.e.c; c++) { const v = val(r, c); if (!v) continue; for (const k of Object.keys(COL)) if (k !== 'opt' && COL[k].test(v) && m[k] == null) { m[k] = c; break; } if (COL.opt.test(v)) (m.opts = m.opts || []).push(c); }
      if (m.stem != null) { hr = r; map = m; break; }
    }
    if (hr < 0) { // بلا عناوين: السؤال أول عمود، والإجابة آخره، والخيارات بينهما
      map = { stem: R.s.c, answer: R.e.c, opts: [] }; for (let c = R.s.c + 1; c < R.e.c; c++) map.opts.push(c);
    } else if (!map.opts) { map.opts = []; for (let c = R.s.c; c <= R.e.c; c++) if (![map.stem, map.answer, map.type, map.diff, map.unit, map.explanation, map.marks, map.bloom].includes(c)) map.opts.push(c); }
    for (let r = hr + 1; r <= R.e.r; r++) {
      const stem = val(r, map.stem); if (!stem) continue;
      let opts = map.opts.map(c => ({ c, raw: val(r, c) })).filter(o => o.raw);
      const marks = opts.map(o => MARK_RE.test(o.raw));
      opts = opts.map(o => ({ c: o.c, text: o.raw.replace(MARK_RE, '').trim() }));
      const tword = map.type != null ? val(r, map.type) : '';
      let type = (TYPE_WORDS.find(([re]) => re.test(tword)) || [])[1] || '';
      const aRaw = map.answer != null ? val(r, map.answer) : '';
      if (!type) type = opts.length >= 2 ? (opts.length === 2 && opts.every(o => TRUE_RE.test(o.text) || FALSE_RE.test(o.text)) ? 'tf' : 'mcq') : (TRUE_RE.test(aRaw) || FALSE_RE.test(aRaw)) ? 'tf' : /\.{4,}|_{3,}/.test(stem) ? 'fill' : 'short';
      const q = { type, stem, src: '' };
      if (type === 'mcq') {
        q.options = opts.map(o => o.text);
        let a = aRaw ? keyValue(aRaw) : null;
        if (typeof a === 'string') { const k = q.options.findIndex(o => normStem(o) === normStem(a)); a = k >= 0 ? k : (/^[1-8]$/.test(a) ? +a - 1 : null); }
        if (a != null && typeof a === 'number') q.src = 'عمود الإجابة';
        if (a == null) { const k = marks.map((m, i) => m ? i : -1).filter(i => i >= 0); if (k.length === 1) { a = k[0]; q.src = 'علامة بجانب الخيار'; } }
        if (a == null) { const k = opts.map((o, i) => filled(r, o.c) ? i : -1).filter(i => i >= 0); if (k.length === 1) { a = k[0]; q.src = 'خلية ملوّنة'; } }
        q.answer = typeof a === 'number' && a < q.options.length ? a : null;
      } else if (type === 'tf') { const a = aRaw ? keyValue(aRaw) : (opts.length === 2 ? (marks[0] ? TRUE_RE.test(opts[0].text) : marks[1] ? TRUE_RE.test(opts[1].text) : null) : null); q.answer = typeof a === 'boolean' ? a : null; if (q.answer != null) q.src = 'عمود الإجابة'; }
      else if (type === 'fill') { q.answers = aRaw ? aRaw.split(/\s*[،,|]\s*/) : []; q.answer = q.answers.length ? true : null; q.stem = /\.{4,}|_{3,}/.test(stem) ? stem.replace(/\.{4,}|_{4,}/g, '______') : stem + ' ______'; }
      else { q.answerText = aRaw; q.answer = true; }
      if (map.diff != null) { const d = val(r, map.diff); q.diff = /سهل|easy/i.test(d) ? 'easy' : /صعب|hard/i.test(d) ? 'hard' : 'medium'; }
      if (map.explanation != null) q.explanation = val(r, map.explanation);
      if (map.marks != null) { const m = parseFloat(val(r, map.marks)); if (m > 0) q.marks = m; }
      if (map.unit != null) q.unitName = val(r, map.unit);
      out.push(q);
    }
  }
  return out;
}
async function downloadXlsxTemplate() {
  const X = await ensureXLSX();
  const rows = [['النوع', 'السؤال', 'الخيار أ', 'الخيار ب', 'الخيار ج', 'الخيار د', 'الإجابة الصحيحة', 'الصعوبة', 'الشرح'],
    ['اختيار من متعدد', 'تُعد المواد المباشرة من عناصر:', 'التكاليف الإدارية', 'تكاليف الإنتاج', 'تكاليف البيع', 'التكاليف المالية', 'ب', 'سهل', 'لأنها تدخل في صنع المنتج مباشرة'],
    ['صح وخطأ', 'تتغير التكاليف الثابتة بتغير حجم الإنتاج.', '', '', '', '', 'خطأ', 'متوسط', ''],
    ['أكمل', 'يسمى الإيراد الذي يساوي التكاليف ______', '', '', '', '', 'نقطة التعادل', 'متوسط', ''],
    ['قصير', 'عرّف محاسبة التكاليف.', '', '', '', '', 'فرع من المحاسبة يهتم بقياس تكلفة المنتج...', 'صعب', '']];
  const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = [{ wch: 16 }, { wch: 46 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 18 }, { wch: 10 }, { wch: 30 }];
  const wb = X.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; X.utils.book_append_sheet(wb, ws, 'الأسئلة');
  X.writeFile(wb, 'نموذج استيراد الأسئلة.xlsx');
}

/* ===== Moodle XML ===== */
function htmlText(h) { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<br\s*\/?>/gi, ' '); return d.textContent.replace(/\s+/g, ' ').trim(); }
function moodleQuestions(xml) {
  const dom = new DOMParser().parseFromString(xml, 'application/xml'); const out = []; let cat = '';
  const tx = (el, sel) => { const e = el.querySelector(sel); return e ? htmlText(e.textContent) : ''; };
  for (const q of dom.querySelectorAll('question')) {
    const t = q.getAttribute('type');
    if (t === 'category') { cat = tx(q, 'category > text').split('/').pop().replace(/^\$\w+\$/, '').trim(); continue; }
    const stem = tx(q, ':scope > questiontext > text'), exp = tx(q, ':scope > generalfeedback > text'), mk = parseFloat((q.querySelector(':scope > defaultgrade') || {}).textContent) || undefined;
    const answers = [...q.querySelectorAll(':scope > answer')].map(a => ({ f: parseFloat(a.getAttribute('fraction')) || 0, t: htmlText((a.querySelector('text') || {}).textContent) }));
    const base = { stem, explanation: exp, marks: mk, category: cat, src: 'ملف Moodle' };
    if (t === 'multichoice' && answers.length >= 2) { const best = answers.reduce((b, a, i) => a.f > answers[b].f ? i : b, 0); out.push(Object.assign(base, { type: 'mcq', options: answers.map(a => a.t), answer: answers[best].f > 0 ? best : null })); }
    else if (t === 'truefalse') { const tr = answers.find(a => /^true$/i.test(a.t)); out.push(Object.assign(base, { type: 'tf', answer: tr ? tr.f > 0 : null })); }
    else if (t === 'shortanswer' || t === 'numerical') { const ok = answers.filter(a => a.f >= 100).map(a => a.t); if (/_{3,}|\.{4,}/.test(stem)) out.push(Object.assign(base, { type: 'fill', answers: ok, answer: ok.length ? true : null })); else out.push(Object.assign(base, { type: 'short', answerText: ok.join(' / '), answer: true })); }
    else if (t === 'matching') { const pairs = [...q.querySelectorAll(':scope > subquestion')].map(s => ({ a: htmlText((s.querySelector(':scope > text') || {}).textContent), b: htmlText((s.querySelector('answer text') || {}).textContent) })).filter(p => p.a && p.b); out.push(Object.assign(base, { type: 'match', pairs, answer: pairs.length ? true : null })); }
    else if (t === 'essay') out.push(Object.assign(base, { type: 'essay', answerText: tx(q, ':scope > graderinfo > text'), answer: true }));
    else if (t === 'cloze' || t === 'multianswer') {
      const raw = htmlText((q.querySelector(':scope > questiontext > text') || {}).textContent), A = [];
      const st = raw.replace(/\{\d*:?[A-Z_]+:([^}]*)\}/g, (_, body) => { const ok = body.split('~').map(x => x.replace(/^=/, '%100%')).find(x => /^%100%/.test(x)); A.push(ok ? ok.replace(/^%100%/, '').replace(/#.*$/, '').trim() : ''); return '______'; });
      out.push(Object.assign(base, { type: 'fill', stem: st, answers: A, answer: A.some(Boolean) ? true : null }));
    }
  }
  return out;
}

/* ===== Blackboard: ملف نصي مفصول بعلامات Tab، أو حزمة ZIP (QTI) ===== */
function bbTextQuestions(txt) {
  const out = [];
  txt.replace(/^﻿/, '').split(/\r?\n/).forEach(l => {
    const c = l.split('\t'); const k = (c[0] || '').trim().toUpperCase(), stem = (c[1] || '').trim(); if (!stem) return;
    const b = { stem, src: 'ملف Blackboard' };
    if (k === 'MC' || k === 'MA') { const o = [], ok = []; for (let i = 2; i + 1 < c.length + 1; i += 2) if (c[i] != null && c[i] !== '') { o.push(c[i].trim()); ok.push(/^correct$/i.test((c[i + 1] || '').trim())); } const a = ok.indexOf(true); out.push(Object.assign(b, { type: 'mcq', options: o, answer: a >= 0 ? a : null })); }
    else if (k === 'TF') out.push(Object.assign(b, { type: 'tf', answer: /true/i.test(c[2] || '') ? true : /false/i.test(c[2] || '') ? false : null }));
    else if (k === 'FIB') out.push(Object.assign(b, { type: 'fill', stem: /_{3,}/.test(stem) ? stem : stem + ' ______', answers: c.slice(2).filter(Boolean), answer: c[2] ? true : null }));
    else if (k === 'FIB_PLUS') { const A = []; for (let i = 2; i < c.length; i += 3) if (c[i]) A.push((c[i + 1] || '').trim()); out.push(Object.assign(b, { type: 'fill', stem: stem.replace(/\[[^\]]+\]/g, '______'), answers: A, answer: A.length ? true : null })); }
    else if (k === 'MAT') { const p = []; for (let i = 2; i + 1 < c.length; i += 2) if (c[i]) p.push({ a: c[i].trim(), b: (c[i + 1] || '').trim() }); out.push(Object.assign(b, { type: 'match', pairs: p, answer: true })); }
    else if (k === 'ORD') out.push(Object.assign(b, { type: 'order', items: c.slice(2).filter(Boolean), answer: true }));
    else if (k === 'SR' || k === 'ESS') out.push(Object.assign(b, { type: k === 'ESS' ? 'essay' : 'short', answerText: (c[2] || '').trim(), answer: true }));
  });
  return out;
}
async function bbZipQuestions(buf) {
  const zip = await JSZip.loadAsync(buf), out = [];
  for (const f of Object.keys(zip.files).filter(f => /\.(dat|xml)$/i.test(f))) {
    const xml = await zip.file(f).async('string'); if (!/<questestinterop/i.test(xml)) continue;
    const dom = new DOMParser().parseFromString(xml, 'application/xml');
    for (const it of dom.getElementsByTagName('item')) {
      const qt = ((it.getElementsByTagName('bbmd_questiontype')[0] || {}).textContent || '').trim();
      const txt = el => htmlText(((el && (el.getElementsByTagName('mat_formattedtext')[0] || el.getElementsByTagName('mattext')[0])) || {}).textContent);
      const flows = [...it.getElementsByTagName('flow')];
      const qb = flows.find(f => f.getAttribute('class') === 'QUESTION_BLOCK'), stem = txt(qb);
      const labels = [...it.getElementsByTagName('response_label')].map(l => ({ id: l.getAttribute('ident'), t: txt(l) }));
      const correct = [...it.getElementsByTagName('respcondition')].filter(r => /correct/i.test(r.getAttribute('title') || '') || +((r.getElementsByTagName('setvar')[0] || {}).textContent || 0) > 0).flatMap(r => [...r.getElementsByTagName('varequal')].map(v => v.textContent.trim()));
      const b = { stem, src: 'حزمة Blackboard' };
      if (/True\/False/i.test(qt)) out.push(Object.assign(b, { type: 'tf', answer: correct.length ? /true/i.test(correct[0]) : null }));
      else if (/Multiple Choice|Multiple Answer|Either/i.test(qt) && labels.length >= 2) { const a = labels.findIndex(l => correct.includes(l.id)); out.push(Object.assign(b, { type: 'mcq', options: labels.map(l => l.t), answer: a >= 0 ? a : null })); }
      else if (/Fill in/i.test(qt)) out.push(Object.assign(b, { type: 'fill', stem: /_{3,}/.test(stem) ? stem : stem + ' ______', answers: correct, answer: correct.length ? true : null }));
      else if (stem) out.push(Object.assign(b, { type: /Essay/i.test(qt) ? 'essay' : 'short', answerText: '', answer: true }));
    }
  }
  return out;
}

/* ===== GIFT و Aiken ===== */
function giftQuestions(txt) {
  const out = [];
  txt.replace(/^\s*\/\/.*$/gm, '').split(/\n\s*\n/).forEach(block => {
    const m = block.match(/^\s*(?:::[^:]*::)?([\s\S]*?)\{([\s\S]*)\}([\s\S]*)$/); if (!m) return;
    const stem = (m[1] + (m[3].trim() ? ' ______ ' + m[3] : '')).replace(/\[[a-z]+\]/g, '').replace(/\\([=~#{}:])/g, '$1').trim(), body = m[2].trim();
    const b = { stem, src: 'ملف GIFT' };
    if (/^(T|F|TRUE|FALSE)$/i.test(body)) return out.push(Object.assign(b, { type: 'tf', answer: /^T/i.test(body) }));
    const parts = body.split(/(?=[=~])/).map(x => x.trim()).filter(Boolean);
    if (parts.some(p => p[0] === '~')) { const o = parts.map(p => p.slice(1).replace(/#.*$/, '').replace(/^%-?\d+%/, '').trim()); const a = parts.findIndex(p => p[0] === '='); out.push(Object.assign(b, { type: 'mcq', options: o, answer: a >= 0 ? a : null })); }
    else { const A = parts.map(p => p.slice(1).replace(/#.*$/, '').trim()); out.push(Object.assign(b, m[3].trim() ? { type: 'fill', answers: A, answer: true } : { type: 'short', answerText: A.join(' / '), answer: true })); }
  });
  return out;
}
function aikenQuestions(txt) {
  const out = [];
  txt.split(/\n\s*\n|(?<=ANSWER:\s*[A-H])\s*\n/i).forEach(b => {
    const L = b.split(/\r?\n/).map(x => x.trim()).filter(Boolean); if (L.length < 3) return;
    const ai = L.findIndex(x => /^ANSWER:\s*[A-H]/i.test(x)); if (ai < 0) return;
    const opts = L.slice(1, ai).map(x => x.replace(/^[A-H]\s*[\.\)]\s*/, ''));
    out.push({ type: 'mcq', stem: L[0], options: opts, answer: 'ABCDEFGH'.indexOf(L[ai].match(/ANSWER:\s*([A-H])/i)[1].toUpperCase()), src: 'ملف Aiken' });
  });
  return out;
}

/* ===== الموزّع حسب الصيغة ===== */
async function importQuestionsFromFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer()), notes = [];
  let qs = [];
  if (ext === 'docx') {
    if (!window.JSZip) throw new Error('لم تُحمّل مكتبة قراءة Word. جرّب شبكة أخرى ثم حدّث الصفحة.');
    qs = parseQuestionLines(await docxLines(buf));
  } else if (ext === 'doc') throw new Error('صيغة Word القديمة (.doc) غير مدعومة. افتح الملف في Word واحفظه بصيغة .docx ثم استورده.');
  else if (ext === 'pdf') {
    const r = await readDocument(file);
    const text = r.doc.pages.join('\n');
    const garbled = (text.match(PDF_GARBLE) || []).length > 5;
    qs = parseQuestionLines(text.split('\n'), { pdf: true });
    if (garbled) notes.push('نص هذا الـPDF فيه حروف معكوسة من خطوط Word، وأصلحتُ أغلبها تلقائيًا. راجع صياغة الأسئلة قبل الإضافة، والأفضل استيراد ملف Word الأصلي إن كان عندك.');
    notes.push('في ملفات PDF تُعرف الإجابة من النجمة أو ✓ أو سطر «الإجابة:» أو مفتاح الإجابات. أما اللون والخط والدائرة فلا تُقرأ من PDF؛ استورد ملف Word لذلك.');
  } else if (['xlsx', 'xls', 'csv', 'ods'].includes(ext)) qs = await xlsxQuestions(buf);
  else if (ext === 'xml') qs = moodleQuestions(new TextDecoder().decode(buf));
  else if (ext === 'zip') { qs = await bbZipQuestions(buf); if (!qs.length) throw new Error('لم أجد أسئلة في هذه الحزمة. صدّر مخزن الأسئلة من Blackboard ثم استورد الملف المضغوط كما هو.'); }
  else if (ext === 'html' || ext === 'htm') {
    const d = bankDataFromHtml(new TextDecoder().decode(buf));
    if (!d) throw new Error('هذا الملف ليس صفحة طلاب أنشأها التطبيق.');
    qs = studyDataToQs(d); if (d.course) qs.forEach(q => q.category = d.course);
  }
  else if (['txt', 'gift', 'md'].includes(ext)) {
    const t = new TextDecoder().decode(buf).replace(/^﻿/, '');
    if (/^(MC|TF|MA|FIB|FIB_PLUS|MAT|ORD|SR|ESS)\t/m.test(t)) qs = bbTextQuestions(t);
    else if (/\{[^}]*[=~][^}]*\}|\{\s*(T|F|TRUE|FALSE)\s*\}/.test(t)) qs = giftQuestions(t);
    else if (/^ANSWER:\s*[A-H]\s*$/mi.test(t)) qs = aikenQuestions(t);
    else qs = parseQuestionLines(t.split(/\r?\n/));
  } else throw new Error(`صيغة «.${ext}» غير مدعومة للاستيراد. المقبول: Word وPDF وExcel وMoodle XML وBlackboard والنص.`);
  qs = qs.filter(q => q && q.stem && QTYPES[q.type]);
  if (!qs.length) throw new Error('لم أتعرف على أسئلة في الملف. تأكد أن الأسئلة مرقمة (1. 2. ...) والخيارات بحروف (أ) ب) أو a) b))، أو استعمل نموذج Excel.');
  return { qs, notes };
}

/* اقتراح الإجابات الناقصة بالمساعد (يراجعها المعلم قبل الإضافة) */
async function aiSuggestAnswers(qs) {
  const items = qs.map((q, i) => ({ i, q })).filter(x => impNeed(x.q));
  if (!items.length) return 0;
  const lines = items.map(({ i, q }) => q.type === 'mcq' ? `${i + 1}) [اختيار] ${q.stem}\n` + q.options.map((o, k) => `   ${'abcdefgh'[k]}) ${o}`).join('\n')
    : q.type === 'tf' ? `${i + 1}) [صح أو خطأ] ${q.stem}` : `${i + 1}) [أكمل] ${q.stem}`).join('\n');
  const prompt = `أنت خبير في المادة. حدد الإجابة الصحيحة لكل سؤال من الأسئلة الآتية بدقة، اعتمادًا على المعرفة العلمية المعتمدة في المادة.
${lines}

أعد JSON فقط بهذه الصيغة: {"answers":[{"n":1,"a":"b"}]}
- في [اختيار] اكتب حرف الخيار الصحيح (a أو b أو c ...).
- في [صح أو خطأ] اكتب true أو false.
- في [أكمل] اكتب الكلمة أو العبارة التي تملأ الفراغ.
- إن لم تتأكد من سؤال فلا تذكره.`;
  const raw = await callModel({ system: 'تجيب بدقة وتعيد JSON صالحًا فقط.', prompt, maxTokens: 4000 + items.length * 60 });
  const j = parseJSONLoose(raw); let n = 0;
  (j.answers || []).forEach(a => {
    const q = qs[(+a.n | 0) - 1]; if (!q || !impNeed(q)) return; const v = String(a.a == null ? '' : a.a).trim();
    if (q.type === 'mcq') { const k = letterIdx(v); if (k >= 0 && k < q.options.length) { q.answer = k; n++; } }
    else if (q.type === 'tf') { if (/^(true|صح)/i.test(v)) q.answer = true; else if (/^(false|خطأ|خطا)/i.test(v)) q.answer = false; else return; n++; }
    else if (q.type === 'fill' && v) { q.answers = [v]; n++; }
    else return;
    q.inc = true; q.src = 'اقتراح المساعد — راجعه'; q.ai = true;
  });
  return n;
}

/* ===== من صفحة الطلاب: رابطها (مباشر #d= أو ثابت ?b= أو صفحة مرفوعة) أو ملف index.html ===== */
async function inflateB64(b64) {
  if (!window.DecompressionStream) throw new Error('متصفحك قديم لا يفك الرابط المضغوط. افتحه في Chrome أو Edge حديث.');
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/')), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}
function bankDataFromHtml(html) {
  const m = String(html).match(/<script[^>]*id=["']bank-data["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  return JSON.parse(m[1].replace(/\\u003c/g, '<'));
}
async function studyDataFromUrl(url) {
  url = String(url || '').trim(); if (!url) throw new Error('الصق رابط صفحة الطلاب.');
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const d = (url.match(/[#&]d=([^&]+)/) || [])[1];
  if (d) return await inflateB64(d);
  const b = (url.match(/[?&]b=([A-Za-z0-9]{6,16})/) || [])[1];
  if (b) { const svc = bankSvc(); const r = await fetch(svc + '/b/' + b, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status === 404 ? 'هذا الرابط الثابت محذوف أو غير موجود.' : 'تعذّر جلب البنك من الرابط.'); return await r.json(); }
  let res;
  try { res = await fetch(url, { cache: 'no-cache' }); } catch (e) { throw new Error('تعذّر فتح الرابط من هنا. نزّل الصفحة (Ctrl+S) ثم استورد ملف index.html نفسه.'); }
  if (!res.ok) throw new Error(`تعذّر فتح الرابط (${res.status}). تأكد أنه يفتح في المتصفح.`);
  const data = bankDataFromHtml(await res.text());
  if (!data) throw new Error('لم أجد أسئلة في هذه الصفحة. تأكد أنه رابط صفحة الطلاب التي أنشأها التطبيق.');
  return data;
}
function studyDataToQs(d) {
  if (!d || !Array.isArray(d.q)) throw new Error('بيانات صفحة الطلاب غير مفهومة.');
  const units = d.units || {};
  return d.q.map(o => {
    const q = { type: o.t, stem: o.s, src: 'صفحة الطلاب', unitName: units[o.u] || undefined, explanation: o.e || '', detail: o.d || undefined };
    if (o.t === 'mcq') { q.options = o.o || []; q.answer = typeof o.a === 'number' ? o.a : null; }
    else if (o.t === 'tf') q.answer = typeof o.a === 'boolean' ? o.a : null;
    else if (o.t === 'fill') { q.answers = o.as || []; q.answer = q.answers.length ? true : null; }
    else if (o.t === 'match') { q.pairs = o.p || []; q.answer = true; }
    else if (o.t === 'order') { q.items = o.i || []; q.answer = true; }
    else { q.answerText = o.x || ''; q.answer = true; }
    return q;
  }).filter(q => q.stem && QTYPES[q.type]);
}
