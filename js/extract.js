/* قراءة الحقيبة واستخراج النص والوحدات */
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const PSEUDO_PAGE = 2500; // أحرف الصفحة الافتراضية لملفات النص

function splitToPages(text) {
  const paras = text.replace(/\r/g, '').split(/\n+/).map(s => s.trim()).filter(Boolean);
  const pages = []; let cur = '';
  for (const p of paras) {
    if (cur.length + p.length > PSEUDO_PAGE && cur) { pages.push(cur); cur = ''; }
    cur += p + '\n';
  }
  if (cur) pages.push(cur);
  return pages.length ? pages : [''];
}

async function readDocument(file, onProgress = () => { }) {
  const name = file.name, ext = name.split('.').pop().toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (ext === 'pdf') {
    if (!window.pdfjsLib) throw new Error('لم تُحمّل مكتبة قراءة PDF. تحقق من الاتصال بالإنترنت.');
    const pdf = await pdfjsLib.getDocument({ data: buf.slice() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i);
      const tc = await pg.getTextContent();
      let line = '', out = [], lastY = null;
      for (const it of tc.items) {
        const y = it.transform ? Math.round(it.transform[5]) : 0;
        if (lastY !== null && Math.abs(y - lastY) > 4) { out.push(line); line = ''; }
        line += it.str + (it.hasEOL ? '' : ' ');
        lastY = y;
      }
      out.push(line);
      pages.push(out.join('\n').normalize('NFKC').replace(/[ \t]+/g, ' ').trim());
      if (i % 5 === 0) onProgress(i / pdf.numPages);
    }
    return { doc: { name, kind: 'pdf', pageCount: pdf.numPages, pages }, bytes: buf };
  }
  let text = '';
  if (ext === 'docx') {
    if (!window.mammoth) throw new Error('لم تُحمّل مكتبة قراءة Word.');
    text = (await mammoth.extractRawText({ arrayBuffer: buf.buffer })).value;
    const pages = splitToPages(text);
    return { doc: { name, kind: 'text', pageCount: pages.length, pages }, bytes: null };
  }
  if (ext === 'pptx') {
    if (!window.JSZip) throw new Error('لم تُحمّل مكتبة قراءة PowerPoint.');
    const zip = await JSZip.loadAsync(buf);
    const slides = Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
      .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
    const pages = [];
    for (const s of slides) {
      const xml = await zip.file(s).async('string');
      const paras = xml.split(/<\/a:p>/).map(p => (p.match(/<a:t>([^<]*)<\/a:t>/g) || []).map(t => t.replace(/<\/?a:t>/g, '')).join('')).filter(Boolean);
      pages.push(paras.join('\n').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
    }
    return { doc: { name, kind: 'text', pageCount: pages.length, pages, slides: true }, bytes: null };
  }
  text = new TextDecoder('utf-8').decode(buf);
  const pages = splitToPages(text);
  return { doc: { name, kind: 'text', pageCount: pages.length, pages }, bytes: null };
}

/* اكتشاف الوحدات من النص */
const UNIT_RE = /^\s*(?:ال)?(الوحدة|وحدة|الباب|الفصل|الجدارة|الوحده|Unit|UNIT|Chapter|CHAPTER|Module|MODULE)\s*[:\-–]?\s*((?:ال)?[؀-ۿ]+(?:\s+(?:عشر|عشرة))?|\d+|[IVX]+)?/;
/* توحيد الحروف العربية وإصلاح النص المعكوس (حروف متفرقة بترتيب بصري) */
function normAr(s) {
  return s.replace(/[\u0000\u0640\u064B-\u065F\u0670]/g, '').replace(/[یى]/g, 'ي').replace(/[ەۀ]/g, 'ة').replace(/ک/g, 'ك').replace(/[أإآٱ]/g, 'ا').replace(/ا?ٔ/g, 'ا').replace(/\s+/g, ' ').trim();
}
function fixLine(l) {
  const toks = l.split(/\s+/).filter(Boolean);
  const singles = toks.filter(t => t.length <= 2).length;
  if (toks.length >= 5 && singles / toks.length > 0.7) {
    // حروف متفرقة معكوسة: اعكسها، والمسافة المزدوجة الأصلية فاصل كلمات غير معروف، فنلصقها
    return normAr(l.replace(/\u0000/g, ' ').split(/\s+/).reverse().join('')).replace(/(ال)?(وحدة|فصل|باب)/, ' $1$2 ').replace(/\s+/g, ' ').trim();
  }
  return l.replace(/[\u0000\u0640]/g, '').replace(/\s+/g, ' ').trim(); // النص السليم يبقى بحروفه
}
const isUnitLine = l => UNIT_RE.test(l) || UNIT_RE.test(normAr(l));
function detectUnitsFromText(pages) {
  const hits = [];
  pages.forEach((txt, i) => {
    const lines = txt.split('\n').map(fixLine).filter(Boolean);
    const isToc = l => /\.{4,}|…{2,}/.test(l);
    const matches = lines.filter(l => isUnitLine(l) && l.length < 90);
    if (matches.length >= 3 || matches.filter(isToc).length >= 2 || /^(الفهرس|المحتويات|فهرس)/.test(lines[0] || '')) return; // صفحة فهرس
    const first = lines.slice(0, 6).find(l => isUnitLine(l) && l.length < 90 && !isToc(l));
    if (first) {
      const nextLine = lines[lines.indexOf(first) + 1] || '';
      const name = (first.length < 22 && nextLine && nextLine.length < 70) ? first + ': ' + nextLine : first;
      hits.push({ page: i + 1, name: name.replace(/\s+/g, ' ').slice(0, 90) });
    }
  });
  // دمج المتكررات المتتالية (عنوان الوحدة في رأس كل صفحة)
  const out = [];
  for (const h of hits) {
    const key = h.name.split(/[:\s]/).slice(0, 2).join(' ');
    if (out.length && out[out.length - 1].key === key) continue;
    out.push(Object.assign({ key }, h));
  }
  return out.map((h, i) => ({
    id: uid(), name: h.name, from: h.page, to: (out[i + 1] ? out[i + 1].page - 1 : pages.length), on: true, count: 0
  }));
}

/* استخراج صفحات من PDF في ملف جديد */
async function pdfSubset(bytes, ranges) {
  const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFLib.PDFDocument.create();
  const idx = [];
  ranges.forEach(([a, b]) => { for (let i = a; i <= b; i++) if (i >= 1 && i <= src.getPageCount()) idx.push(i - 1); });
  const pages = await out.copyPages(src, idx);
  pages.forEach(p => out.addPage(p));
  return await out.save();
}
