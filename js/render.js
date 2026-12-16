/* رسم أوراق الاختبار بحجم A4 */
function fillVars(s) {
  const c = S.cfg, a = ASSESS[c.assess], h = S.header || {};
  const dt = h.examDate ? examDateParts(h.examDate, h.dateFmt) : null;
  return String(s ?? '').replace(/\{title\}/g, a.title).replace(/\{date\}/g, dt ? dt.date : hijriToday()).replace(/\{day\}/g, dt ? dt.day : '').replace(/\{time\}/g, c.time || '')
    .replace(/\{marks\}/g, c.totalMarks || '').replace(/\{year\}/g, hijriYear());
}
function metaVal(re) { const r = (S.header.meta || []).find(m => re.test(m[0])); return r ? fillVars(r[1]) : ''; }
const courseName = () => metaVal(/^(اسم )?المقرر$|^المادة$/);
const courseCode = () => metaVal(/رمز/);
const nl2br = s => esc(s).replace(/\n/g, '<br>');
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b><u>$1</u></b>').replace(/\n/g, '<br>');

function fmtVars() {
  const f = Object.assign(defaultFmt(), S.cfg.fmt || {});
  return `--pf:'${f.font.replace(/'/g, '')}','Noto Naskh Arabic','Traditional Arabic',serif;--qs:${+f.qSize || 12.5}pt;--os:${+f.oSize || 12}pt;--hs:${+f.hSize || 10.5}pt;--lh:${(+f.lineH >= 1 && +f.lineH <= 3) ? +f.lineH : 1.75}`;
}
function applyFmt(el) { if (el) el.setAttribute('style', (el.dataset.baseStyle || '') + ';' + fmtVars()); }
/* المعلمون: الأول من «اسم المعلم»، والبقية من «+ معلم آخر» */
function trainersList() { const h = S.header; return [h.trainer, ...(h.trainers2 || [])].map(x => String(x || '').trim()).filter(Boolean); }
function trainersText(sep = '، ', empty = '') { const l = trainersList(); return l.length ? l.map(esc).join(sep) : empty; }
/* العناوين ذات الخيارين مثل «مدرب / منسق المقرر»: يظهران معًا أو أحدهما بحسب اختيار المعلم */
function labelVariants(t) {
  const parts = String(t).split(/\s*[\/\\]\s*/).map(x => x.trim()).filter(Boolean);
  if (parts.length < 2) return [String(t)];
  const lastW = parts[parts.length - 1].split(/\s+/), suffix = lastW.slice(1).join(' ');
  return parts.map((p, i) => i < parts.length - 1 && suffix && p.split(/\s+/).length === 1 ? p + ' ' + suffix : p);
}
function lbl(t) {
  if (!t || !/[\/\\]/.test(t)) return t;
  const pick = ((S.header.labelPick || {})[t]);
  if (pick == null || pick === 'both') return String(t).replace(/\s*[\/\\]\s*/g, ' / ');
  return labelVariants(t)[+pick] || t;
}
function logoHTML(cls = '', firstOnly = false) {
  const h = S.header, a = (firstOnly ? [h.logo || h.logo2] : [h.logo, h.logo2]).filter(Boolean);
  if (!a.length) return '';
  if (a.length === 1) return `<img class="${cls}" src="${a[0]}" alt="الشعار">`;
  return `<span class="logos">${a.map((u, i) => `<img class="${cls}" src="${u}" alt="${i ? 'الشعار الثاني' : 'الشعار'}">`).join('')}</span>`;
}
/* أسطر الجهة لأغلفة الكلية: المملكة والمؤسسة يمينًا، والكلية والقسم يسارًا (كما في نماذج الكلية) */
function orgLines() {
  const r = (S.header.right || '').split('\n').map(x => x.trim()).filter(Boolean);
  const out = r.filter(x => !/الإدارة العامة|الادارة العامة|^تخصص/.test(x));
  if (!out.some(x => /المملكة/.test(x)) && out.some(x => /المؤسسة العامة للتدريب|وزارة/.test(x))) out.unshift('المملكة العربية السعودية');
  return out;
}
function orgSplit() {
  const l = orgLines(), right = l.filter(x => /المملكة|المؤسسة|وزارة|الهيئة/.test(x)), left = l.filter(x => !right.includes(x));
  return { right: right.length ? right : l.slice(0, 2), left: right.length ? left : l.slice(2) };
}
function enLines() { return String(S.header.enLines || '').split('\n').map(x => x.trim()).filter(Boolean); }

function headerHTML(vLabel = '') {
  const h = S.header, c = S.cfg;
  if (h.mode === 'none') return '';
  // نقط الكتابة تمتد لتملأ المساحة المتاحة (تطول تلقائيًا إذا أُخفي المعلم)، وفي Word عددها بحسب المساحة
  const stCells = wide => (h.student || []).map(l => `<div class="stl"><span>${esc(lbl(l))}:</span><span class="lead">${'.'.repeat(wide ? 80 : 40)}</span></div>`).join('');
  const verRow = vLabel ? `<tr><td class="k">النموذج</td><td><b>${esc(vLabel)}</b></td></tr>` : '';
  const gradeBox = (c.assess !== 'review' && h.gradeLabel) ? `<table class="meta" style="width:24mm;margin-inline-start:auto"><tr><td class="k" style="text-align:center">${esc(lbl(h.gradeLabel))}</td></tr><tr><td style="height:12mm;text-align:center;vertical-align:bottom;font-size:9pt">${c.totalMarks ? '/ ' + c.totalMarks : ''}</td></tr></table>` : '';
  // الشعب: مربعات يعلّم عليها الطالب
  const secList = h._secN != null ? (h.sections || '').split('\n').slice(0, h._secN).map(s => s.trim() || '..........') : (h.sections || '').split(/[\n،,]+/).map(s => s.trim()).filter(Boolean);
  const secPos = h.sectionsPos || 'meta';
  const secBoxes = secList.map(s => `<span class="secitem">&#x200F;<span class="box"></span> ${esc(s)}&#x200F;</span>`).join(' &#x200F; ');
  const secLine = secList.length ? `<div class="secline"><b>${esc(lbl(h.sectionsLabel || 'الشعبة'))}:</b> ${secBoxes}</div>` : '';
  if (h.mode === 'image') {
    return `${h.image ? `<img class="hdr-img" src="${h.image}" alt="الترويسة">` : ''}
    <table class="hdr"><tr><td class="student">${stCells(true)}${secLine}${vLabel ? `<div>النموذج: <b>${esc(vLabel)}</b></div>` : ''}</td><td style="width:28mm">${gradeBox}</td></tr></table>`;
  }
  const perLine = secList.length > 4 ? 2 : 1;
  // كل شعبة: مربعها ملاصق لرقمها، وبين الشعب مسافة
  const secCells = `<div class="secgrid" style="grid-template-columns:repeat(${perLine},max-content)">${secList.map(x => `<div class="secitem2"><span class="box"></span><span>${esc(x)}</span></div>`).join('')}</div>`;
  const secRow = (secList.length && secPos === 'meta') ? `<tr><td class="k">${esc(lbl(h.sectionsLabel || 'الشعبة'))}</td><td class="secs">${secCells}</td></tr>` : '';
  const meta = (h.meta || []).filter(m => m[0]).map(m => `<tr><td class="k">${esc(lbl(m[0]))}</td><td>${esc(fillVars(m[1]))}</td></tr>`).join('') + secRow + verRow;
  if (h.layout === 'minimal') {
    return `<div class="minimal-hdr">${logoHTML()}<h1>${esc(ASSESS[c.assess].title)}${courseName() ? ' — ' + esc(courseName()) : ''}</h1>
      <div>${(h.meta || []).filter(m => m[0] && !/المقرر|المادة/.test(m[0])).map(m => `${esc(lbl(m[0]))}: ${esc(fillVars(m[1]))}`).join(' &nbsp;|&nbsp; ')}${vLabel ? ' &nbsp;|&nbsp; النموذج: ' + esc(vLabel) : ''}</div></div>
      <table class="hdr"><tr><td class="student">${stCells(true)}${secLine}</td><td style="width:28mm">${gradeBox}</td></tr></table>`;
  }
  const sections = secPos === 'below' ? secList : [];
  const trainerShown = !!(h.trainerLabel && h.showTrainer !== false);
  const trainerBlock = trainerShown ? `<div style="font-size:10.5pt"><b>${esc(lbl(h.trainerLabel))}</b><br>${trainersText('<br>', '........................')}</div>` : '';
  const secBlock = sections.length ? `<div class="sections">${sections.map(s => `<div class="secitem2"><span class="box"></span><span>${esc(s)}</span></div>`).join('')}</div>` : '';
  const leftCell = trainerBlock + (trainerBlock && secBlock ? '<div style="height:2mm"></div>' : '') + secBlock;
  const al = h.rightAlign === 'right' ? 'right' : 'center';
  let html = `<table class="hdr"><colgroup><col style="width:41%"><col style="width:17%"><col style="width:42%"></colgroup>
    <tr>${h.logo
      ? `<td class="h-right" style="text-align:${al}"><div class="hr-in">${nl2br(h.right)}</div></td><td class="h-logo">${logoHTML()}</td>`
      : `<td class="h-right" colspan="2" style="text-align:${al}"><div class="hr-in">${nl2br(h.right)}</div></td>`}<td class="h-meta"><table class="meta">${meta}</table></td></tr>`;
  if (h.layout === 'school') {
    html += `<tr class="row2"><td colspan="3" style="text-align:center;font-weight:700">${esc(fillVars(h.titleLine || ''))}</td></tr>
      <tr class="row2"><td colspan="3" style="padding:0"><table style="width:100%"><tr><td class="student">${stCells(true)}</td><td style="width:27mm;vertical-align:top">${gradeBox}</td></tr></table></td></tr></table>`;
  } else {
    // خانة المعلم تأخذ عرضها المعتاد، والشعب وحدها تأخذ عرضها فقط، فتمتد بيانات الطالب في الباقي
    const lcW = trainerShown ? 'width:41%' : 'width:1%;white-space:nowrap;padding-inline-end:5mm';
    html += `<tr class="row2"><td colspan="3" style="padding:0"><table style="width:100%"><tr>${leftCell ? `<td class="h-left" style="${lcW};vertical-align:top">${leftCell}</td>` : ''}<td class="student">${stCells(!trainerShown)}</td><td style="width:27mm;vertical-align:top">${gradeBox}</td></tr></table></td></tr></table>`;
  }
  return html;
}

/* أعمدة جدول توزيع الدرجات: يختار المعلم ما يظهر منها */
const GRADE_COLS = [['due', 'الدرجة المستحقة'], ['num', 'الدرجة رقمًا'], ['word', 'الدرجة كتابة'], ['corrector', 'المصحح'], ['reviewer', 'المراجع'], ['auditor', 'المدقق']];
const GRADE_COLS_DEFAULT = { due: true, num: true, word: true, corrector: true, reviewer: true, auditor: true };
function gradesTableHTML(groups) {
  const h = S.header;
  if (S.cfg.assess === 'review') return '';
  if (!(S.cfg.out.grades || h.gradeTable)) return '';
  const C = Object.assign({}, GRADE_COLS_DEFAULT, S.cfg.gradeCols || {}), cols = GRADE_COLS.filter(([k]) => C[k]);
  const cell = (k, g) => k === 'due' ? `<td>${g.marks}</td>` : '<td></td>';
  const rows = groups.map(g => `<tr><td>${esc(g.label)}</td>${cols.map(([k]) => cell(k, g)).join('')}</tr>`).join('');
  return `<table class="grades-tbl"><tr><th>السؤال</th>${cols.map(([, n]) => `<th>${n}</th>`).join('')}</tr>${rows}
    <tr><th>المجموع</th>${cols.map(([k]) => k === 'due' ? `<th>${S.cfg.totalMarks}</th>` : '<td></td>').join('')}</tr></table>`;
}

function optsTable(texts, q) {
  // الطول الحقيقي بلا وسوم، والسطر يتسع لنحو 84 حرفًا بحسب مقاس خط الخيارات
  const plain = texts.map(t => String(t).replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').trim());
  const maxLen = Math.max(...plain.map(t => t.length)), cap = Math.round(84 * 12 / (parseFloat((S.cfg.fmt || {}).oSize) || 12));
  const fits1 = plain.reduce((a, t) => a + t.length + 4, 0) <= cap, fits2 = maxLen + 4 <= cap / 2;
  const pr = (q && q.optLayout) || (S.cfg.fmt || {}).perRow;
  if (!pr || pr === 'auto') {
    const per = fits1 ? texts.length : (fits2 && texts.length > 2 ? 2 : 1);
    let rows = ''; for (let i = 0; i < texts.length; i += per) rows += '<tr>' + texts.slice(i, i + per).map(t => `<td style="width:${Math.floor(100 / per)}%">${t}</td>`).join('') + '</tr>';
    return `<table class="popts">${rows}</table>`;
  }
  const per = pr === 'one' ? texts.length : pr === 'two' ? Math.ceil(texts.length / 2) : (pr && pr !== 'auto') ? Math.min(+pr, texts.length) : ((texts.length <= 4 && maxLen <= 20) ? texts.length : (maxLen <= 48 ? 2 : 1));
  let rows = '';
  for (let i = 0; i < texts.length; i += per) {
    rows += '<tr>' + texts.slice(i, i + per).map(t => `<td style="width:${Math.floor(100 / per)}%">${t}</td>`).join('') + '</tr>';
  }
  return `<table class="popts">${rows}</table>`;
}
function lines(n) { return Array.from({ length: n }, () => '<div class="pline"></div>').join(''); }

const MARK_STYLES = { color: 'تلوين الإجابة بالأخضر', circle: 'دائرة حول الإجابة', underline: 'خط تحت الإجابة', highlight: 'تظليل أصفر', check: 'علامة ✓ بجانبها' };
function mk(html) { const st = (S.cfg.ans || {}).style || 'color'; return `<span class="mk mk-${st}">${html}</span>${st === 'check' ? ' <b class="mk-tick">✓</b>' : ''}`; }

/* opt: false/'none' نسخة الطالب | true/'key' نموذج الإجابة | 'mark' تمييز الصحيح | 'only' السؤال والإجابة فقط */
function questionHTML(item, n, opt = false) {
  const mode = opt === true ? 'key' : (opt || 'none');
  const show = mode !== 'none';
  const explain = mode === 'key' || (show && (S.cfg.ans || {}).explain);
  const q = item.q, c = S.cfg;
  const num = `<span class="n">${n}.</span>`;
  let body = '', ansLine = '';
  const A = (t) => `<div class="ansline">الإجابة: ${mode === 'key' ? `<span class="ans">${t}</span>` : mk(t)}</div>`;
  switch (q.type) {
    case 'mcq': {
      const correctTxt = `${md(q.options[q.answer])}`;
      if (mode === 'only') ansLine = A(correctTxt);
      else {
        body = optsTable(item.order.map((oi, k) => { const t = `${letter(k)}) ${md(q.options[oi])}`; return (mode === 'mark' && k === item.correct) ? mk(t) : t; }), q);
        if (mode === 'key') ansLine = A(`${letter(item.correct)}) ${correctTxt}`);
      }
      break;
    }
    case 'tf': {
      const word = q.answer ? 'صح' : 'خطأ';
      if (mode === 'only') ansLine = A(word);
      else if (c.tfStyle === 'ab') {
        body = optsTable([`${letter(0)}) صح.`, `${letter(1)}) خطأ.`].map((t, k) => (mode === 'mark' && k === (q.answer ? 0 : 1)) ? mk(t) : t), q);
        if (mode === 'key') ansLine = A(word);
      }
      break;
    }
    case 'match': {
      if (mode === 'only') {
        body = `<table class="match-tbl"><tr><th>العمود (أ)</th><th>ما يقابله</th></tr>${q.pairs.map(p => `<tr><td>${md(p.a)}</td><td>${mk(md(p.b))}</td></tr>`).join('')}</table>`;
      } else {
        const rows = q.pairs.map((p, i) => {
          const pi = item.bOrder[i];
          const cell = show ? (mode === 'key' ? `<span class="ans">${pi + 1}</span>` : mk(String(pi + 1))) : '';
          return `<tr><td style="width:6mm">${i + 1}</td><td>${md(p.a)}</td><td class="blank">${cell}</td><td>${md(q.pairs[pi].b)}</td></tr>`;
        });
        body = `<table class="match-tbl"><tr><th>#</th><th>العمود (أ)</th><th>الرقم</th><th>العمود (ب)</th></tr>${rows.join('')}</table>`;
      }
      break;
    }
    case 'order':
      if (mode === 'only') body = q.items.map((t, i) => `<div>${mk(String(i + 1))} ${md(t)}</div>`).join('');
      else body = item.iOrder.map(ii => `<div>(${show ? (mode === 'key' ? `<span class="ans">${ii + 1}</span>` : mk(String(ii + 1))) : '&nbsp;&nbsp;&nbsp;&nbsp;'}) ${md(q.items[ii])}</div>`).join('');
      break;
    case 'short': {
      const L = SHORT_LEN[(S.cfg.types.short || {}).len] || SHORT_LEN.word;
      if (show) ansLine = A(md(q.answerText)); else body = L[1] === 1 ? '' : lines(L[1]);
      break;
    }
    case 'calc': if (show) ansLine = A(md(q.answerText)); else body = lines(6); break;
    case 'essay': if (show) ansLine = A(md(q.answerText)); else body = lines(Math.max(3, Math.min(8, Math.round((q.marks || 2) * 1.5)))); break;
  }
  let stem = md(q.stem);
  if (q.type === 'fill') {
    let k = 0; const AA = q.answers || [];
    stem = stem.replace(/_{3,}|\.{5,}/g, () => show ? (mode === 'key' ? `<span class="ans"> ${esc(AA[k++] || '')} </span>` : ' ' + mk(esc(AA[k++] || '')) + ' ') : '..............................');
  }
  if (q.type === 'short' && !show && (SHORT_LEN[(S.cfg.types.short || {}).len] || SHORT_LEN.word)[1] === 1) stem += ` <span style="font-weight:400">${(S.cfg.types.short || {}).len === 'phrase' ? '..........................................................' : '.................................'}</span>`;
  if (q.type === 'tf' && c.tfStyle === 'marks' && mode !== 'only') stem += ` <span class="tfm">( ${show ? (mode === 'key' ? `<span class="ans">${q.answer ? '✓' : '✗'}</span>` : mk(q.answer ? '✓' : '✗')) : '&nbsp;&nbsp;&nbsp;'} )</span>`;
  const expl = explain && q.explanation ? `<div class="expl">${md(q.explanation)}</div>` : '';
  return `<div class="pq"><div class="ps">${num}${stem}</div>${body}${ansLine}${expl}</div>`;
}

function groupItems(items) {
  if (S.cfg.grouping !== 'sections') return [{ type: null, items, label: 'الأسئلة', marks: sumMarks(items) }];
  const order = Object.keys(QTYPES), g = [];
  order.forEach(t => { const it = items.filter(x => x.q.type === t); if (it.length) g.push({ type: t, items: it, marks: sumMarks(it) }); });
  g.forEach((x, i) => x.label = 'السؤال ' + ORDINALS[i]);
  return g;
}
function sumMarks(items) { return Math.round(items.reduce((a, x) => a + (+x.q.marks || 0), 0) * 2) / 2; }
function marksWord(m) { if (!m) return ''; return m === 1 ? 'درجة واحدة' : m === 2 ? 'درجتان' : (m <= 10 && Number.isInteger(m) ? `${m} درجات` : `${m} درجة`); }

function runHeaderHTML(page, total, vLabel, first = false) {
  const f = S.cfg.fmt || {};
  const cells = [`<td><b>${esc(courseName() || ASSESS[S.cfg.assess].title)}</b></td>`, `<td>${esc(ASSESS[S.cfg.assess].title)}${vLabel ? ' — النموذج ' + esc(vLabel) : ''}</td>`];
  const student = (S.cfg.ans || {}).mode && S.cfg.ans.mode !== 'none' ? false : true;
  if (student) cells.push(`<td style="width:${first ? 34 : 45}%">${esc((S.header.student || ['الاسم'])[0])}: ..............................</td>`);
  if (first && student && (S.header.student || [])[1]) cells.push(`<td style="width:22%">${esc(S.header.student[1])}: ................</td>`);
  if (first && student && S.cfg.totalMarks) cells.push(`<td style="width:12%;text-align:center">${esc(S.header.gradeLabel || 'الدرجة')}: ..../${S.cfg.totalMarks}</td>`);
  if (f.pageNo && total) cells.push(`<td style="width:16%;text-align:center">صفحة ${page} من ${total}</td>`);
  return `<table class="runhdr"><tr>${cells.join('')}</tr></table>`;
}

function examPage(v) {
  const showAns = (S.cfg.ans || {}).mode || 'none';
  const items = buildVersion(v);
  const vLabel = S.cfg.versions > 1 ? VERSION_NAMES[v] : '';
  const groups = groupItems(items);
  const f = Object.assign(defaultFmt(), S.cfg.fmt || {});
  // تسلسل مسطح: عناوين الأقسام والأسئلة
  const seq = []; let n = 0;
  if (S.cfg.grouping === 'sections') {
    groups.forEach(g => {
      seq.push({ t: 'title', html: `<div class="sec-title"><span>${g.label}: ${esc(QTYPES[g.type].title)}</span><small>${marksWord(g.marks)}</small></div>` });
      g.items.forEach(it => seq.push({ t: 'q', html: questionHTML(it, ++n, showAns) }));
    });
  } else {
    seq.push({ t: 'title', html: `<div class="instr">${esc(S.header.instruction || '')}</div>` });
    items.forEach(it => seq.push({ t: 'q', html: questionHTML(it, ++n, showAns) }));
  }
  // تقسيم الصفحات
  const N = n, fp = f.firstPage | 0, pp = f.perPage | 0;
  const first = fp || pp, rest = pp;
  let total = 0;
  if (first) total = (first >= N) ? 1 : (rest ? 1 + Math.ceil((N - first) / rest) : 0);
  let out = [], page = 1, inPage = 0, limit = first;
  seq.forEach(x => {
    if (x.t === 'q') {
      if (limit && inPage >= limit) {
        let carry = [];
        if (out.length && out[out.length - 1].t === 'title') carry.push(out.pop());
        if (f.pageNo && total) out.push({ html: `<div class="pnum">صفحة ${page} من ${total}</div>` });
        out.push({ html: '<div class="pbreak"></div>' });
        page++; inPage = 0; limit = rest || 0;
        if (f.runHeader) out.push({ html: runHeaderHTML(page, total, vLabel) });
        out.push(...carry);
      }
      inPage++;
    }
    out.push(x);
  });
  const body = out.map(x => x.html).join('');
  const reviewTitle = (showAns !== 'none') ? `<div class="endnote" style="margin:0 0 3mm">${S.cfg.assess === 'review' ? 'أسئلة مراجعة' : 'الأسئلة'} مع الإجابات${courseName() ? ' — ' + esc(courseName()) : ''}</div>` : '';
  const fh = f.firstHeader || 'full';
  const firstHdr = fh === 'none' ? '' : fh === 'mini' ? runHeaderHTML(1, total, vLabel, true) : headerHTML(vLabel);
  return `<div class="page flow">${firstHdr}${reviewTitle}${gradesTableHTML(groups)}${body}
    <div class="endnote">${esc(S.header.endnote || '')}</div>
    ${S.header.trainerLabel && S.header.showTrainer !== false && S.cfg.assess !== 'review' ? `<table class="sign-line"><tr><td></td><td style="text-align:left">${esc(lbl(S.header.trainerLabel))}: ${trainersText('، ', '........................')}</td></tr></table>` : ''}
    ${f.pageNo && total > 1 ? `<div class="pnum">صفحة ${total} من ${total}</div>` : ''}
  </div>`;
}

function objectiveList(v) {
  const items = buildVersion(v); let n = 0;
  const list = [];
  const ordered = S.cfg.grouping === 'sections' ? groupItems(items).flatMap(g => g.items) : items;
  ordered.forEach(it => { n++; if (it.q.type === 'mcq') list.push({ n, k: it.q.options.length, c: it.correct }); else if (it.q.type === 'tf' && S.cfg.tfStyle === 'ab') list.push({ n, k: 2, c: it.q.answer ? 0 : 1 }); });
  return list;
}

function bubblePage(v, filled = false) {
  const list = objectiveList(v);
  if (!list.length) return '';
  const vLabel = S.cfg.versions > 1 ? ` — النموذج (${VERSION_NAMES[v]})` : '';
  const maxK = Math.max(...list.map(x => x.k));
  const perCol = 25, cols = [];
  for (let i = 0; i < list.length; i += perCol) cols.push(list.slice(i, i + perCol));
  const tables = cols.map(col => `<table class="bubble"><tr><th>م</th>${Array.from({ length: maxK }, (_, i) => `<th>${letter(i)}</th>`).join('')}</tr>
    ${col.map(x => `<tr><td><b>${x.n}</b></td>${Array.from({ length: maxK }, (_, i) => `<td>${i < x.k ? `<span class="c${filled && i === x.c ? ' fill' : ''}">${letter(i)}</span>` : ''}</td>`).join('')}</tr>`).join('')}</table>`).join('');
  return `<div class="page">
    <div class="minimal-hdr"><h1>${filled ? 'مفتاح التصحيح (نموذج التظليل)' : 'نموذج تظليل الإجابة'}${vLabel}</h1><div>${esc(courseName())}${courseCode() ? ' — ' + esc(courseCode()) : ''} | ${esc(ASSESS[S.cfg.assess].title)}</div></div>
    <table class="student-strip"><tr>${(S.header.student || []).map(l => `<td><b>${esc(lbl(l))}:</b></td><td style="width:35%"></td>`).join('')}</tr></table>
    ${filled ? '' : '<p style="margin:0 0 3mm">ظلّل دائرة الإجابة الصحيحة تظليلًا كاملًا، ولا تظلّل أكثر من دائرة للسؤال الواحد.</p>'}
    <div class="bubble-wrap">${tables}</div></div>`;
}

function keyPage(v) {
  const items = buildVersion(v);
  const vLabel = S.cfg.versions > 1 ? ` — النموذج (${VERSION_NAMES[v]})` : '';
  const obj = objectiveList(v);
  let grid = '';
  if (obj.length) {
    const per = 10; let rows = '';
    for (let i = 0; i < obj.length; i += per) {
      const sl = obj.slice(i, i + per);
      rows += `<tr><th>السؤال</th>${sl.map(x => `<th>${x.n}</th>`).join('')}</tr><tr><th>الإجابة</th>${sl.map(x => `<td class="ans">${letter(x.c)}</td>`).join('')}</tr>`;
    }
    grid = `<table class="key-tbl">${rows}</table>`;
  }
  const groups = groupItems(items); let n = 0, full = '';
  const tableOnly = (S.cfg.out.keyMode || 'full') === 'table', other = [];
  groups.forEach(g => {
    if (g.type && !tableOnly) full += `<div class="sec-title"><span>${g.label}: ${esc(QTYPES[g.type].name)}</span><small>${marksWord(g.marks)}</small></div>`;
    g.items.forEach(it => { ++n; if (!tableOnly) full += questionHTML(it, n, true); else if (!(it.q.type === 'mcq' || (it.q.type === 'tf' && S.cfg.tfStyle === 'ab'))) other.push([n, it.q]); });
  });
  if (tableOnly && other.length) {
    // جدول فقط: إجابات الأسئلة غير الموضوعية في جدول (رقم السؤال والإجابة)
    const ansOf = q => q.type === 'tf' ? (q.answer ? 'صح' : 'خطأ') : q.type === 'fill' ? (q.answers || []).join('، ') : q.type === 'match' ? (q.pairs || []).map((p, i) => `${i + 1} ← ${p.b}`).join('، ') : q.type === 'order' ? (q.items || []).join(' ← ') : (q.answerText || '');
    full = `<table class="key-tbl key-text"><tr><th style="width:14mm">السؤال</th><th>الإجابة</th></tr>${other.map(([k, q]) => `<tr><th>${k}</th><td style="text-align:right">${esc(ansOf(q))}</td></tr>`).join('')}</table>`;
  }
  return `<div class="page flow"><div class="minimal-hdr"><h1>نموذج الإجابة${vLabel}</h1><div>${esc(courseName())}${courseCode() ? ' — ' + esc(courseCode()) : ''} | ${esc(ASSESS[S.cfg.assess].title)} | الدرجة الكلية: ${S.cfg.totalMarks}</div></div>
    ${grid}<div class="key-full">${full}</div>
    <table class="sign-line"><tr><td>${esc(lbl(S.header.trainerLabel || 'المعلم'))}: ${trainersText('، ', '....................')}</td><td style="text-align:left">التوقيع: ....................</td></tr></table></div>`;
}

function coverPage(v) {
  const h = S.header, c = S.cfg;
  const year = hijriYear();
  const sem = metaVal(/الفصل/) || '............';
  const rightTop = (h.right || '').split('\n').filter(Boolean);
  const vLabel = c.versions > 1 ? ` — النموذج (${VERSION_NAMES[v]})` : '';
  const pw = h.personWord || 'الطالب';
  return `<div class="page"><div class="cover">
    ${(() => { const o = orgSplit(); return `<table class="ctop-t"><tr><td style="width:38%"><div class="orglines">${o.right.map(x => `<div>${esc(x)}</div>`).join('')}</div></td><td style="text-align:center;vertical-align:middle">${logoHTML()}</td><td style="width:38%;text-align:left"><div class="orglines">${o.left.map(x => `<div>${esc(x)}</div>`).join('')}</div></td></tr></table>`; })()}
    <h1>${esc(ASSESS[c.assess].title)} للفصل ${/التدريبي|الدراسي/.test(sem) ? '' : (h.personWord === 'الطالب' ? 'الدراسي ' : 'التدريبي ')}${esc(sem)} لعام ${toArDigits(year)}هـ${vLabel}</h1>
    <table><tr><td class="k">اسم المقرر</td><td>${esc(courseName())}</td><td class="k" style="width:16%">رمز المقرر</td><td style="width:16%">${esc(courseCode())}</td></tr></table>
    <div style="height:5mm"></div>
    <table>
      <tr><td class="k">اسم ${esc(pw)}</td><td></td></tr>
      <tr><td class="k">${esc((h.student || [])[1] || 'الرقم')}</td><td class="boxes">${'<span></span>'.repeat(10)}</td></tr>
      <tr><td class="k">اليوم</td><td>${esc(metaVal(/اليوم|يوم/))}</td></tr>
      <tr><td class="k">التاريخ</td><td style="text-align:center">${esc(metaVal(/التاريخ/)) || ' /  / ' + year + 'هـ'}</td></tr>
      <tr><td class="k">زمن الاختبار</td><td>${esc(c.time || '')}</td></tr>
      <tr><td class="k">الرقم المرجعي</td><td>${esc((() => { const sc = (h.sections || '').split('\n').map(x => x.trim()).filter(Boolean); return sc.length === 1 ? sc[0] : (h.ref || ''); })())}</td></tr>
      <tr><td class="k">${esc(lbl(h.trainerLabel || 'المعلم'))}</td><td>${trainersText('، ')}</td></tr>
    </table>
    <div class="gwrap"><span class="gline"></span><div class="gcircle"><span>${esc(lbl(h.gradeLabel || 'الدرجة'))}</span><hr><span>${toArDigits(c.totalMarks || '')}</span></div><span class="gpad"></span></div>
    <div class="wish">مع أصدق الدعاء للجميع بالتوفيق والنجاح</div>
  </div></div>`;
}

/* غلاف الظرف: عام لجميع الشعب، أو ظرف لكل شعبة أو فصل */
/* تاريخ الاختبار من التقويم: هجري (أم القرى) أو ميلادي أو كلاهما، مع اسم اليوم. مصدر واحد للترويسة والأظرف */
function examDateParts(iso, fmt) {
  const t = envDateText(iso, fmt), i = t.indexOf(' ');
  return i > 0 ? { day: t.slice(0, i), date: t.slice(i + 1) } : { day: '', date: t };
}
function envDateText(iso, fmt) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00'); if (isNaN(d)) return iso;
  const f = (loc, o) => { try { return new Intl.DateTimeFormat(loc, o).format(d).replace(/[\u200e\u200f]/g, ''); } catch (e) { return ''; } };
  const day = f('ar-SA-u-nu-latn', { weekday: 'long' });
  const hij = f('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).replace(/\s*هـ\s*$/, '') + 'هـ';
  const gre = f('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).replace(/\s*م\s*$/, '') + 'م';
  return [day, fmt === 'g' ? gre : fmt === 'both' ? hij + ' — ' + gre : hij].join(' ');
}
function envDayOf(row) {
  const h = S.header;
  if (row && row.date) return envDateText(row.date, h.dateFmt);
  if (row && row.day) return row.day;
  if (h.examDate) return envDateText(h.examDate, h.dateFmt);
  return [metaVal(/اليوم|يوم/), metaVal(/التاريخ/)].filter(Boolean).join(' — ');
}
function envPeriodOf(row) { return (row && row.period) || S.header.period || ''; }
/* الرقم المرجعي هو رقم الشعبة: في ظرف الشعبة رقمها، وفي الظرف العام أرقام الشعب كلها */
function envRefOf(row, all) {
  if (row) return row.name || S.header.ref || '';
  const names = (all && all.length ? all.map(x => x.name) : (S.header.sections || '').split('\n')).map(x => String(x || '').trim()).filter(Boolean);
  return names.length ? names.join('، ') : (S.header.ref || '');
}
/* أوراق الظرف: أوراق الاختبار (افتراضًا بعدد الطلاب) والإضافية والمجموع */
function envPapers(row, all) {
  const n = v => { const x = parseInt(latinDigits(String(v == null ? '' : v))); return isNaN(x) ? null : x; };
  const one = r => { const sh = n(r.sheets) != null ? n(r.sheets) : n(r.count), ex = n(r.extra); return { sh, ex }; };
  let sh = null, ex = null;
  if (row) ({ sh, ex } = one(row));
  else if (all && all.length) all.forEach(r => { const o = one(r); if (o.sh != null) sh = (sh || 0) + o.sh; if (o.ex != null) ex = (ex || 0) + o.ex; });
  else { const h = S.header; sh = n(h.sheets); ex = n(h.extra); }
  const total = sh == null && ex == null ? '' : (sh || 0) + (ex || 0);
  return { sheets: sh == null ? '' : sh, extra: ex == null ? '' : ex, total };
}
function envRowsOf() { return ((S.header.env || {}).rows || []).filter(r => Object.values(r).some(v => String(v || '').trim())); }
function envelopePages() {
  const mode = (S.header.env || {}).mode || 'one', rows = envRowsOf();
  if (mode === 'one' || !rows.length) return envelopePage(null, []);
  const pages = rows.map(r => envelopePage(r));
  if (mode === 'both') pages.push(envelopePage(null, rows));
  return pages.join('');
}
function envelopePage(row = null, all = []) {
  const h = S.header;
  const r = (h.right || '').split('\n').filter(Boolean);
  const dept = r.find(x => /قسم/.test(x)) || '';
  const spec = r.find(x => /تخصص/.test(x)) || '';
  const P = envPeriodOf(row);
  const day = envDayOf(row);
  const room = (row && row.room) || h.room || '';
  const label = esc(lbl(h.sectionsLabel || 'الشعبة'));
  const total = all.reduce((a, x) => a + (parseInt(x.count) || 0), 0);
  const secRow = row ? `<tr><th style="width:38%">${label} / الفصل</th><td colspan="3" style="font-size:16pt;font-weight:800">${esc(row.name || '')}</td></tr>` : '';
  const listTbl = !row && all.length ? `<table class="env-list"><tr><th>${label} / الفصل</th><th>القاعة</th><th>اليوم والتاريخ</th><th>الفترة</th><th>عدد الطلاب</th></tr>
      ${all.map(x => `<tr><td><b>${esc(x.name || '')}</b></td><td>${esc(x.room || h.room || '')}</td><td>${esc(envDayOf(x))}</td><td>${esc(envPeriodOf(x))}</td><td>${esc(x.count || '')}</td></tr>`).join('')}
      <tr><th colspan="4">المجموع</th><td><b>${total || ''}</b></td></tr></table>` : '';
  return `<div class="page env">
    <table class="ctop-t etop-t"><tr><td style="width:40%"><div class="orglines">${orgLines().slice(0, 5).map(x => `<div>${esc(x)}</div>`).join('')}</div></td><td style="text-align:center;vertical-align:middle">${logoHTML('', true)}</td><td style="width:40%;text-align:left">${enLines().length ? `<div class="orglines en" dir="ltr">${enLines().map(x => `<div>${esc(x)}</div>`).join('')}</div>` : ''}</td></tr></table>
    <h1>بيانات لجنة ${esc(ASSESS[S.cfg.assess].title)}${row ? '' : all.length ? ' — الظرف العام' : ''}</h1>
    <table class="env-t1"><tr><th>القسم</th><th>التخصص</th><th>اليوم</th><th>التاريخ</th></tr>
      <tr><td rowspan="3" class="dept">${esc(dept.replace(/^قسم\s*/, ''))}</td><td>${esc(spec.replace(/^تخصص\s*/, ''))}</td>${(() => { const i = day.indexOf(' '), dn = i > 0 && /^[\u0621-\u064A]+$/.test(day.slice(0, i)) ? day.slice(0, i) : '', dd = dn ? day.slice(i + 1) : day; return `<td>${esc(dn)}</td><td>${esc(dd)}</td>`; })()}</tr>
      <tr><th>الفصل التدريبي</th><th>اسم المقرر</th><th>رمز المقرر</th></tr>
      <tr><td>${esc(metaVal(/الفصل/))}</td><td>${esc(courseName())}</td><td>${esc(courseCode())}</td></tr></table>
    ${listTbl}
    <table class="env-t2"><colgroup><col style="width:45%"><col style="width:18.33%"><col style="width:18.33%"><col style="width:18.34%"></colgroup>
      ${secRow}
      <tr><th style="width:38%">رقم المبنى</th><td colspan="3">${esc(h.building || '')}</td></tr>
      ${row || !all.length ? `<tr><th>رقم القاعة</th><td colspan="3">${esc(room)}</td></tr>` : ''}
      <tr><th>الرقم المرجعي</th><td colspan="3">${esc(envRefOf(row, all))}</td></tr>
      ${row || !all.length ? `<tr><th rowspan="2">الفترة</th><th>الأولى</th><th>الثانية</th><th>الثالثة</th></tr>
      <tr><td>${P === 'الأولى' ? '✓' : ''}</td><td>${P === 'الثانية' ? '✓' : ''}</td><td>${P === 'الثالثة' ? '✓' : ''}</td></tr>` : ''}
      ${row ? `<tr><th>عدد الطلاب</th><td colspan="3">${esc(row.count || '')}</td></tr>` : ''}
      ${(() => { const p = envPapers(row, all); return `<tr><th>عدد أوراق الاختبار</th><td colspan="3">${p.sheets}</td></tr>
      <tr><th>عدد الأوراق الإضافية</th><td colspan="3">${p.extra}</td></tr>
      <tr><th>المجموع</th><td colspan="3"><b>${p.total}</b></td></tr>`; })()}</table>
    ${S.header.showTrainerEnv === false ? '' : `<table>${(() => { const l = row && row.trainer ? [row.trainer] : trainersList(); const lab = esc(lbl(h.trainerLabel || 'المعلم')); return (l.length ? l : ['']).map((t, i) => `<tr><th style="width:38%">${lab}${l.length > 1 ? ' ' + (i + 1) : ''}</th><td>${esc(t)}</td></tr>`).join(''); })()}</table>`}
  </div>`;
}

function specPage() {
  const qs = S.questions.length ? S.questions : S.spec;
  const us = S.units.filter(u => qs.some(q => q.unit === u.id));
  const cnt = (f) => qs.filter(f).length;
  const mk = (f) => Math.round(qs.filter(f).reduce((a, q) => a + (+q.marks || 0), 0) * 2) / 2;
  const head = `<tr><th>الوحدة</th>${BLOOM.map(b => `<th>${b.n}</th>`).join('')}<th>المجموع</th><th>الدرجة</th><th>النسبة</th></tr>`;
  const rows = us.map(u => `<tr><td style="text-align:right">${esc(u.name)}</td>${BLOOM.map(b => `<td>${cnt(q => q.unit === u.id && q.bloom === b.k) || ''}</td>`).join('')}<td><b>${cnt(q => q.unit === u.id)}</b></td><td>${mk(q => q.unit === u.id)}</td><td>${Math.round(cnt(q => q.unit === u.id) / qs.length * 100)}%</td></tr>`).join('');
  const tot = `<tr><th>المجموع</th>${BLOOM.map(b => `<th>${cnt(q => q.bloom === b.k) || ''}</th>`).join('')}<th>${qs.length}</th><th>${mk(() => true)}</th><th>100%</th></tr>`;
  const types = Object.keys(QTYPES).filter(t => cnt(q => q.type === t)).map(t => `<tr><td style="text-align:right">${QTYPES[t].name}</td><td>${cnt(q => q.type === t)}</td><td>${mk(q => q.type === t)}</td></tr>`).join('');
  const diffs = DIFF.map(d => `<tr><td style="text-align:right">${d.n}</td><td>${cnt(q => q.diff === d.k)}</td><td>${Math.round(cnt(q => q.diff === d.k) / qs.length * 100)}%</td></tr>`).join('');
  return `<div class="page flow"><div class="minimal-hdr"><h1>جدول مواصفات ${esc(ASSESS[S.cfg.assess].title)}</h1><div>${esc(courseName())}${courseCode() ? ' — ' + esc(courseCode()) : ''}</div></div>
    <table class="key-tbl">${head}${rows}${tot}</table>
    <div style="display:flex;gap:6mm"><table class="key-tbl"><tr><th>نوع السؤال</th><th>العدد</th><th>الدرجة</th></tr>${types}</table>
    <table class="key-tbl"><tr><th>الصعوبة</th><th>العدد</th><th>النسبة</th></tr>${diffs}</table></div>
    <table class="sign-line"><tr><td>${esc(lbl(S.header.trainerLabel || 'المعلم'))}: ${trainersText('، ', '....................')}</td><td style="text-align:left">رئيس القسم: ....................</td></tr></table></div>`;
}

function convertDigits(html) {
  const d = (S.cfg.fmt || {}).digits || 'latin';
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const conv = d === 'arabic' ? (t => t.replace(/[0-9]/g, x => AR[x])) : (t => t.replace(/[٠-٩]/g, x => AR.indexOf(x)));
  // النصوص بين الوسوم فقط، لا الخصائص ولا الأنماط
  return html.replace(/>([^<]+)</g, (m, t) => '>' + conv(t) + '<');
}
function renderDocs(which, v) { return convertDigits(renderDocsRaw(which, v)); }
function renderDocsRaw(which, v) {
  const o = S.cfg.out;
  if (!S.questions.length && which !== 'envelope' && which !== 'cover') return '<div class="page"><p style="text-align:center;margin-top:40mm">لا توجد أسئلة بعد. ولّد الأسئلة من خطوة «المواصفات».</p></div>';
  const isReview = S.cfg.assess === 'review';
  const vs = v === 'all' ? Array.from({ length: S.cfg.versions }, (_, i) => i) : [v];
  const parts = [];
  if (which === 'all') {
    if (o.envelope && !isReview) parts.push(envelopePages());
    vs.forEach(x => {
      if (o.cover && !isReview) parts.push(coverPage(x));
      parts.push(examPage(x));
      if (o.bubble && !isReview) parts.push(bubblePage(x));
    });
    if (o.key && !isReview) vs.forEach(x => { parts.push(keyPage(x)); });
  } else if (which === 'exam') vs.forEach(x => parts.push(examPage(x)));
  else if (which === 'key') vs.forEach(x => { parts.push(keyPage(x)); parts.push(bubblePage(x, true)); });
  else if (which === 'bubble') vs.forEach(x => parts.push(bubblePage(x)));
  else if (which === 'cover') vs.forEach(x => parts.push(coverPage(x)));
  else if (which === 'envelope') parts.push(envelopePages());
  else if (which === 'spec') parts.push(specPage());
  return parts.filter(Boolean).join('');
}
