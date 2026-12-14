/* التصدير: Word، Blackboard، Moodle، JSON */
/* ===== تصدير Word ‏(docx حقيقي) بتحويل الصفحات المرسومة ===== */
async function exportWord(which, v) {
  if (!window.docx) return toast('لم تُحمّل مكتبة Word. تحقق من الاتصال بالإنترنت.');
  const D = window.docx;
  const stage = document.createElement('div');
  stage.style.cssText = 'position:absolute;left:-12000px;top:0;width:210mm;visibility:visible;' + fmtVars();
  stage.innerHTML = renderDocs(which, v);
  document.body.appendChild(stage);
  await sleep(60);
  try {
    const CONTENT_TW = 11906 - 2 * 680; // عرض A4 ناقص الهوامش بالتوِب
    const children = [];
    const pages = $$('.page', stage);
    for (let pi = 0; pi < pages.length; pi++) {
      const pg = pages[pi];
      const cs = getComputedStyle(pg);
      const innerPx = pg.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const k = CONTENT_TW / innerPx;
      const blocks = convertBlocks(D, pg, k);
      if (pi > 0) children.push(new D.Paragraph({ pageBreakBefore: true, bidirectional: true, children: [] }));
      children.push(...blocks);
    }
    const doc = new D.Document({
      creator: 'مُعِدّ الاختبارات', title: ASSESS[S.cfg.assess].title,
      styles: { default: { document: { run: { font: (S.cfg.fmt || {}).font || 'Traditional Arabic', size: 26, sizeComplexScript: 26, rightToLeft: true }, paragraph: { bidirectional: true } } } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 620, bottom: 640, left: 680, right: 680 } } }, children }]
    });
    const blob = await D.Packer.toBlob(doc);
    const am = (S.cfg.ans || {}).mode;
    download(fileBase() + (which === 'key' ? ' - نموذج الإجابة' : (which === 'exam' && am === 'mark') ? ' - مع الإجابات' : (which === 'exam' && am === 'only') ? ' - الأسئلة والإجابات' : '') + '.docx', blob);
  } catch (e) { console.error(e); toast('تعذّر إنشاء ملف Word: ' + e.message, 6000); }
  stage.remove();
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'TABLE', 'UL', 'OL', 'LI', 'SECTION', 'HR']);
function isBlock(el) { return el.nodeType === 1 && (BLOCK_TAGS.has(el.tagName) || (el.tagName === 'IMG' && el.parentElement.children.length === 1)); }
function rgbHex(c) { const m = String(c).match(/\d+/g); if (!m) return undefined; const h = m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join(''); return h === '000000' ? undefined : h; }
function alignOf(D, el) {
  const a = getComputedStyle(el).textAlign;
  if (a === 'center') return D.AlignmentType.CENTER;
  if (a === 'left' || a === 'end') return D.AlignmentType.END;
  if (a === 'justify') return D.AlignmentType.BOTH;
  return D.AlignmentType.START;
}
function dataUrlBytes(u) { const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }

function runsOf(D, node, out = []) {
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/\s+/g, ' ');
      if (!t.trim() && !out.length) return;
      const st = getComputedStyle(n.parentElement);
      const px = parseFloat(st.fontSize) || 16, sz = Math.round(px * 0.75 * 2);
      const bold = parseInt(st.fontWeight) >= 600, und = /underline/.test(st.textDecorationLine);
      const fam = (st.fontFamily.split(',')[0] || '').replace(/["']/g, '').trim();
      // الخط العربي للنص العربي، وخط لاتيني مضمون للأرقام والحروف الإنجليزية
      const latinOk = /^(Traditional Arabic|Simplified Arabic|Arial|Times New Roman|Tahoma)$/.test(fam);
      const latin = latinOk ? fam : (/Cairo|Tajawal|Kufi/.test(fam) ? 'Arial' : 'Times New Roman');
      const mkEl = n.parentElement.closest('.mk');
      const extra = {};
      if (mkEl && mkEl.classList.contains('mk-circle')) extra.border = { style: D.BorderStyle.SINGLE, size: 10, color: 'C62828', space: 1 };
      if (mkEl && mkEl.classList.contains('mk-highlight')) extra.highlight = 'yellow';
      // قسّم النص إلى مقاطع عربية وغير عربية: لكل مقطع خطه واتجاهه
      const AR = /[\u0590-\u08FF\uFB50-\uFEFF]/;
      const chunks = t.match(/[\u0590-\u08FF\uFB50-\uFEFF][\u0590-\u08FF\uFB50-\uFEFF\s\u200F\u200E\u060C\u061B\u061F.,:؛()«»\-–]*|[^\u0590-\u08FF\uFB50-\uFEFF]+/g) || [t];
      chunks.forEach(ch => {
        const ar = AR.test(ch);
        const fnt = fam ? (ar ? { ascii: latin, hAnsi: latin, cs: fam, eastAsia: fam } : { ascii: latin, hAnsi: latin, cs: latin, eastAsia: latin }) : undefined;
        out.push(new D.TextRun(Object.assign({ text: ch, bold, boldComplexScript: bold, underline: und ? {} : undefined, size: sz, sizeComplexScript: sz, color: rgbHex(st.color), rightToLeft: ar, font: fnt }, extra)));
      });
    } else if (n.nodeType === 1) {
      if (n.tagName === 'BR') out.push(new D.TextRun({ break: 1 }));
      else if (n.tagName === 'IMG') { if (n.src.startsWith('data:')) out.push(new D.ImageRun({ data: dataUrlBytes(n.src), transformation: { width: Math.max(10, n.width || 80), height: Math.max(10, n.height || 80) } })); }
      else if (n.classList.contains('c')) { const L = n.textContent.trim(); const map = 'abcdefgh'.indexOf(L); out.push(new D.TextRun({ text: n.classList.contains('fill') ? ' ● ' : (map >= 0 ? ' ' + String.fromCharCode(0x24D0 + map) + ' ' : ' (' + L + ') '), size: 26, sizeComplexScript: 26 })); }
      else if (n.classList.contains('box')) out.push(new D.TextRun({ text: '☐ ', size: 24 }));
      else if (!isBlock(n)) runsOf(D, n, out);
    }
  });
  return out;
}
function para(D, el, runs, extra = {}) {
  const st = getComputedStyle(el);
  const o = { bidirectional: true, alignment: alignOf(D, el), children: runs, spacing: { before: Math.round((parseFloat(st.marginTop) || 0) * 15), after: Math.round((parseFloat(st.marginBottom) || 0) * 15), line: 300 } };
  if (el.classList.contains('pline')) { o.border = { bottom: { style: D.BorderStyle.DOTTED, size: 6, color: '555555' } }; o.spacing.before = 260; o.children = [new D.TextRun(' ')]; }
  if (el.classList.contains('sec-title') || (el.classList.contains('minimal-hdr'))) o.border = { bottom: { style: D.BorderStyle.SINGLE, size: 8, color: '000000' } };
  return new D.Paragraph(Object.assign(o, extra));
}
function convertBlocks(D, el, k) {
  const out = []; let inline = null;
  const flush = () => { if (inline && inline.runs.length) out.push(para(D, el, inline.runs)); inline = null; };
  el.childNodes.forEach(n => {
    if (n.nodeType === 1 && n.classList && n.classList.contains('pbreak')) { flush(); out.push(new D.Paragraph({ children: [new D.PageBreak()] })); }
    else if (n.nodeType === 1 && n.tagName === 'TABLE') { flush(); out.push(convertTable(D, n, k)); }
    else if (n.nodeType === 1 && isBlock(n)) {
      flush();
      const hasBlock = [...n.children].some(isBlock);
      if (n.tagName === 'IMG') out.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: runsOf(D, { childNodes: [n] }) }));
      else if (hasBlock) { const sub = convertBlocks(D, n, k); out.push(...(sub.length ? sub : [])); }
      else out.push(para(D, n, runsOf(D, n)));
    } else {
      if (n.nodeType === 3 && !n.textContent.trim()) return;
      inline = inline || { runs: [] };
      runsOf(D, { childNodes: [n] }, inline.runs);
    }
  });
  flush();
  return out;
}
function convertTable(D, t, k) {
  const tw = Math.round(t.offsetWidth * k);
  const bordered = el => { const s = getComputedStyle(el); return parseFloat(s.borderTopWidth) > 0 || parseFloat(s.borderRightWidth) > 0; };
  const rows = [...t.rows].map(tr => new D.TableRow({
    cantSplit: true,
    children: [...tr.cells].map(td => {
      const st = getComputedStyle(td);
      const kids = convertBlocks(D, td, k);
      const b = bordered(td) ? { style: D.BorderStyle.SINGLE, size: Math.max(4, Math.round(parseFloat(st.borderTopWidth) * 6)), color: '000000' } : { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
      const bg = rgbHex(st.backgroundColor);
      return new D.TableCell({
        children: kids.length ? kids : [new D.Paragraph({ bidirectional: true, children: [] })],
        columnSpan: td.colSpan > 1 ? td.colSpan : undefined, rowSpan: td.rowSpan > 1 ? td.rowSpan : undefined,
        width: { size: Math.round(td.offsetWidth * k), type: D.WidthType.DXA },
        verticalAlign: st.verticalAlign === 'top' ? D.VerticalAlign.TOP : D.VerticalAlign.CENTER,
        shading: bg && st.backgroundColor !== 'rgba(0, 0, 0, 0)' ? { fill: bg, type: D.ShadingType.CLEAR, color: 'auto' } : undefined,
        margins: { top: 30, bottom: 30, left: 80, right: 80 },
        borders: { top: b, bottom: b, left: b, right: b }
      });
    })
  }));
  const tb = bordered(t) ? { style: D.BorderStyle.SINGLE, size: 10, color: '000000' } : { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  // شبكة الأعمدة من الصف الأكثر خلايا
  const gridRow = [...t.rows].reduce((best, r) => { const n = [...r.cells].reduce((a, c) => a + c.colSpan, 0); return n > best.n ? { n, r } : best; }, { n: 0, r: null });
  let cols = gridRow.r ? [...gridRow.r.cells].flatMap(c => Array.from({ length: c.colSpan }, () => Math.round(c.offsetWidth * k / c.colSpan))) : [];
  const sumC = cols.reduce((a, b) => a + b, 0) || 1; cols = cols.map(c => Math.round(c * tw / sumC));
  return new D.Table({ rows, width: { size: tw, type: D.WidthType.DXA }, columnWidths: cols, layout: D.TableLayoutType.FIXED, visuallyRightToLeft: true, borders: { top: tb, bottom: tb, left: tb, right: tb, insideHorizontal: { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' } } });
}

function fileBase() {
  return (ASSESS[S.cfg.assess].title + ' ' + (courseName() || '')).trim().replace(/[\\/:*?"<>|#&']/g, ' ').replace(/\s+/g, ' ');
}
const clean1 = s => String(s ?? '').replace(/\*\*/g, '').replace(/[\t\r\n]+/g, ' ').trim();

function exportBlackboard() {
  const out = S.questions.map(q => {
    const st = clean1(q.stem);
    switch (q.type) {
      case 'mcq': return ['MC', st, ...q.options.flatMap((o, i) => [clean1(o), i === q.answer ? 'correct' : 'incorrect'])].join('\t');
      case 'tf': return ['TF', st, q.answer ? 'true' : 'false'].join('\t');
      case 'fill': {
        const A = q.answers || [];
        if (A.length <= 1) return ['FIB', st.replace(/_{3,}|\.{5,}/g, '____'), clean1(A[0] || '')].join('\t');
        let k = 0; const t = st.replace(/_{3,}|\.{5,}/g, () => `[b${++k}]`);
        return ['FIB_PLUS', t, ...A.flatMap((a, i) => [`b${i + 1}`, clean1(a), ''])].join('\t');
      }
      case 'match': return ['MAT', st || 'صِل كل عبارة بما يناسبها', ...q.pairs.flatMap(p => [clean1(p.a), clean1(p.b)])].join('\t');
      case 'order': return ['ORD', st || 'رتّب ما يأتي', ...q.items.map(clean1)].join('\t');
      case 'short': return ['SR', st, clean1(q.answerText)].join('\t');
      default: return ['ESS', st, clean1(q.answerText)].join('\t');
    }
  }).join('\r\n');
  download(fileBase() + ' - Blackboard.txt', '\ufeff' + out, 'text/plain;charset=utf-8');
}

// ملاحظة: في Moodle درجة سؤال الفراغات (Cloze) = مجموع أوزان فراغاته، وهي أعداد صحيحة؛ فتوزَّع درجة السؤال عليها
function exportMoodle() {
  const rtl = S.cfg.lang !== 'en';
  const wrapP = h => rtl ? `<p dir="rtl" style="text-align:right">${h}</p>` : `<p>${h}</p>`;
  const x = (s, para = true) => { const h = esc(String(s ?? '')).replace(/\*\*(.+?)\*\*/g, '<b><u>$1</u></b>').replace(/\n/g, '<br>'); return `<![CDATA[${(para ? wrapP(h) : h).replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`; };
  const items = S.questions.map((q, i) => {
    const name = `<name><text>${esc(courseName() || 'س')} ${i + 1}</text></name>`;
    const qt = t => `<questiontext format="html"><text>${x(t)}</text></questiontext>`;
    const fb = q.explanation ? `<generalfeedback format="html"><text>${x(q.explanation)}</text></generalfeedback>` : '';
    const mark = `<defaultgrade>${q.marks || 1}</defaultgrade>`;
    switch (q.type) {
      case 'mcq': return `<question type="multichoice">${name}${qt(q.stem)}${fb}${mark}<single>true</single><shuffleanswers>1</shuffleanswers><answernumbering>abc</answernumbering>
${q.options.map((o, k) => `<answer fraction="${k === q.answer ? 100 : 0}" format="html"><text>${x(o)}</text></answer>`).join('\n')}</question>`;
      case 'tf': return `<question type="truefalse">${name}${qt(q.stem)}${fb}${mark}<answer fraction="${q.answer ? 100 : 0}"><text>true</text></answer><answer fraction="${q.answer ? 0 : 100}"><text>false</text></answer></question>`;
      case 'fill': { let k = 0; const A = q.answers || []; const nB = Math.max(1, (clean1(q.stem).match(/_{3,}|\.{5,}/g) || []).length), mk = +q.marks || 1; const W = apportion(Math.max(nB, Math.round(mk)), Array(nB).fill(1)); const t = esc(clean1(q.stem)).replace(/_{3,}|\.{5,}/g, () => `{${W[k] || 1}:SHORTANSWER:~%100%${(A[k++] || '').replace(/[{}#~=\/%:]/g, ' ').trim()}}`); return `<question type="cloze">${name}<questiontext format="html"><text><![CDATA[${wrapP(t)}]]></text></questiontext>${fb}</question>`; }
      case 'match': return `<question type="matching">${name}${qt(q.stem || 'صِل كل عبارة بما يناسبها')}${fb}${mark}<shuffleanswers>true</shuffleanswers>
${q.pairs.map(p => `<subquestion format="html"><text>${x(p.a)}</text><answer><text>${esc(clean1(p.b))}</text></answer></subquestion>`).join('\n')}</question>`;
      case 'order': return `<question type="matching">${name}${qt((q.stem || 'رتّب ما يأتي') + ' (اختر رقم الترتيب لكل عنصر)')}${fb}${mark}<shuffleanswers>true</shuffleanswers>
${q.items.map((it, k) => `<subquestion format="html"><text>${x(it)}</text><answer><text>${k + 1}</text></answer></subquestion>`).join('\n')}</question>`;
      default: return `<question type="essay">${name}${qt(q.stem)}${fb}${mark}<responseformat>editor</responseformat><graderinfo format="html"><text>${x(q.answerText)}</text></graderinfo></question>`;
    }
  });
  download(fileBase() + ' - منصة تقني Moodle.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n${items.join('\n')}\n</quiz>`, 'application/xml');
}

function exportProject() {
  const p = { app: 'qgen', v: 1, saved: new Date().toISOString(), doc: S.doc ? { name: S.doc.name, kind: S.doc.kind, pageCount: S.doc.pageCount } : null, units: S.units, cfg: S.cfg, header: S.header, spec: S.spec, questions: S.questions };
  download(fileBase() + ' - مشروع.json', JSON.stringify(p, null, 1), 'application/json');
}
async function importProject(file) {
  const p = JSON.parse(await file.text());
  if (p.app !== 'qgen') throw new Error('ليس ملف مشروع من هذا التطبيق');
  S.units = p.units || []; S.cfg = Object.assign(defaultCfg(), p.cfg); S.header = Object.assign(defaultHeader(), p.header);
  S.spec = p.spec || []; S.questions = p.questions || [];
  if (p.doc && (!S.doc || S.doc.name !== p.doc.name)) S.doc = Object.assign({ pages: [] }, p.doc);
  saveState();
}
