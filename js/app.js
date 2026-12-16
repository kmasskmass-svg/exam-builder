/* واجهة التطبيق */
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(saveState, 400); };

/* ================= التنقل ================= */
function goStep(s) {
  s = String(s);
  S.step = s;
  $$('.panel').forEach(p => p.hidden = p.id !== 'step-' + s);
  $$('[data-step]').forEach(b => b.classList.toggle('active', b.dataset.step === s));
  const n = parseInt(s) || 0;
  $$('#steps button').forEach(b => b.classList.toggle('done', parseInt(b.dataset.step) < n));
  if (s === '2') renderCfg();
  if (s === '3') { if (!S.spec.length || specStale()) { S.spec = buildSpec(); save(); } renderSpec(); }
  if (s === '4') renderHeaderForm();
  if (s === '5') renderReview();
  if (s === '6') renderOutput();
  if (s === 'bank') renderBank();
  if (s === 'settings') renderSettings();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function specStale() {
  const sel = selectedUnits().map(u => u.id);
  return S.spec.some(x => !sel.includes(x.unit)) || S.spec.length !== effectiveTotal();
}

/* ================= ١ الحقيبة ================= */
async function handleFile(file) {
  if (!file) return;
  $('#fileInfo').textContent = 'جارٍ قراءة الملف...';
  try {
    const { doc, bytes } = await readDocument(file, p => $('#fileInfo').textContent = `جارٍ قراءة الملف... ${Math.round(p * 100)}%`);
    S.doc = doc; S.docBytes = bytes;
    if (bytes) await idb.put(docKey(PID), { name: doc.name, bytes }); else await idb.del(docKey(PID));
    S.units = detectUnitsFromText(doc.pages);
    if (!S.units.length) S.units = [{ id: uid(), name: 'كامل المنهج', from: 1, to: doc.pageCount, on: true, count: 0 }];
    S.spec = []; save(); renderDoc();
    const weak = doc.kind === 'pdf' && doc.pages.join('').replace(/\s/g, '').length < doc.pageCount * 80;
    toast(weak ? 'الملف مصوّر أو نصه قليل: استخدم Claude أو Gemini ليقرأ الصفحات بصورها، واضبط الوحدات يدويًا أو بالذكاء الاصطناعي.' : `قُرئ الملف: ${doc.pageCount} ${doc.slides ? 'شريحة' : 'صفحة'}، واكتُشفت ${S.units.length} وحدة.`, 5000);
  } catch (e) { console.error(e); $('#fileInfo').innerHTML = '<span class="danger">تعذّرت القراءة: ' + esc(e.message) + '</span>'; toast('تعذّرت القراءة: ' + e.message, 9000); }
  finally { $('#fileInput').value = ''; }
}

function renderDoc() {
  const d = S.doc;
  $('#unitsCard').hidden = !d;
  if (!d) { $('#fileInfo').textContent = 'لم يُرفع ملف بعد'; return; }
  const lost = d.kind === 'pdf' && !S.docBytes;
  $('#fileInfo').innerHTML = `<b>${esc(d.name)}</b> — ${d.pageCount} ${d.slides ? 'شريحة' : 'صفحة'}${lost ? ' <span class="danger">(أعد رفع الملف لإرسال صفحاته للتوليد)</span>' : ''}`;
  renderUnits();
}
function renderUnits() {
  const tb = $('#unitsTable tbody'), manual = S.cfg.distMode === 'manual', max = S.doc ? S.doc.pageCount : 1;
  tb.innerHTML = S.units.map(u => `<tr data-id="${u.id}">
    <td><input type="checkbox" data-f="on" ${u.on ? 'checked' : ''}></td>
    <td><input data-f="name" value="${esc(u.name)}"></td>
    <td><input type="number" data-f="from" min="1" max="${max}" value="${u.from}"></td>
    <td><input type="number" data-f="to" min="1" max="${max}" value="${u.to}"></td>
    <td><input type="number" data-f="count" min="0" value="${u.count || 0}" ${manual ? '' : 'disabled title="فعّل «أحدد عدد الأسئلة لكل وحدة» في خطوة الإعداد"'}></td>
    <td><button class="link danger" data-del>حذف</button></td></tr>`).join('');
  const sel = selectedUnits(), pages = sel.reduce((a, u) => a + u.to - u.from + 1, 0);
  $('#pagesSummary').textContent = `المختار: ${sel.length} وحدة، ${pages} صفحة`;
}
function bindStep1() {
  const drop = $('#drop');
  $('#fileInput').onchange = e => handleFile(e.target.files[0]);
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => handleFile(e.dataTransfer.files[0]));
  $('#unitsTable').addEventListener('input', e => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const u = S.units.find(x => x.id === tr.dataset.id), f = e.target.dataset.f;
    if (f === 'on') u.on = e.target.checked; else if (f === 'name') u.name = e.target.value; else u[f] = parseInt(e.target.value) || 0;
    if (f !== 'name') { const sel = selectedUnits(), pages = sel.reduce((a, x) => a + x.to - x.from + 1, 0); $('#pagesSummary').textContent = `المختار: ${sel.length} وحدة، ${pages} صفحة`; }
    save();
  });
  $('#unitsTable').addEventListener('click', e => {
    if (!e.target.hasAttribute('data-del')) return;
    const id = e.target.closest('tr').dataset.id; S.units = S.units.filter(u => u.id !== id); save(); renderUnits();
  });
  $('#addUnit').onclick = () => { const last = S.units[S.units.length - 1]; S.units.push({ id: uid(), name: 'وحدة ' + (S.units.length + 1), from: last ? Math.min(last.to + 1, S.doc.pageCount) : 1, to: S.doc.pageCount, on: true, count: 0 }); save(); renderUnits(); };
  $('#selAll').onclick = () => { S.units.forEach(u => u.on = true); save(); renderUnits(); };
  $('#selNone').onclick = () => { S.units.forEach(u => u.on = false); save(); renderUnits(); };
  $('#detectRegex').onclick = () => { const u = detectUnitsFromText(S.doc.pages); if (!u.length) return toast('لم أجد عناوين وحدات في النص. جرّب الاكتشاف بالذكاء الاصطناعي أو أضفها يدويًا.'); S.units = u; save(); renderUnits(); toast(`اكتُشفت ${u.length} وحدة`); };
  $('#detectAI').onclick = async (e) => {
    if (S.ai.provider === 'mock') return toast('الاكتشاف بالذكاء الاصطناعي غير متاح في الوضع التجريبي. اختر «نسخ ولصق» أو أضف مفتاحًا من الإعدادات.');
    const b = e.target; b.disabled = true; b.textContent = 'جارٍ التحليل...';
    try { const u = await aiDetectUnits(); if (u.length) { S.units = u; save(); renderUnits(); toast(`اكتُشفت ${u.length} وحدة، راجع أرقام الصفحات.`); } else toast('لم يُرجع النموذج وحدات.'); }
    catch (err) { toast(err.message, 6000); }
    b.disabled = false; b.textContent = 'اكتشاف بالذكاء الاصطناعي';
  };
}

/* ================= ٢ الإعداد ================= */
function renderCfg() {
  const c = S.cfg;
  $('#assessType').innerHTML = Object.entries(ASSESS).map(([k, a]) => `<button data-k="${k}" class="${c.assess === k ? 'on' : ''}">${a.n}</button>`).join('');
  $('#totalMarks').value = c.totalMarks; $('#examTime').value = c.time; $('#versions').value = c.versions; $('#lang').value = c.lang;
  $$('input[name=distMode]').forEach(r => r.checked = r.value === c.distMode);
  $('#totalQ').value = c.totalQ; $('#totalQ').disabled = c.distMode === 'manual';
  ['letters', 'tfStyle', 'grouping'].forEach(k => $('#' + k).value = c[k]);
  $('#extraPrompt').value = c.extraPrompt; $('#avoidBank').checked = c.avoidBank; $('#withExplain').checked = c.withExplain; $('#strongDistractors').checked = c.strongDistractors !== false; $('#noNumbers').checked = !!c.noNumbers;
  renderTypes(); renderSliders(); updateDistHint();
}
function updateDistHint() {
  const N = effectiveTotal(), sel = selectedUnits();
  $('#distHint').textContent = sel.length ? (S.cfg.distMode === 'manual' ? `مجموع أسئلة الوحدات: ${N}` : `التوزيع: ` + sel.map((u, i) => `${u.name.slice(0, 28)} (${unitCounts()[i]})`).join('، ')) : 'لم تُختر وحدات بعد (الخطوة ١).';
  const sum = Object.values(S.cfg.types).filter(t => t.on).reduce((a, t) => a + (t.count | 0), 0);
  const el = $('#typesSum'); el.textContent = `مجموع الأنواع ${sum} من ${N}`; el.className = sum === N ? 'muted' : 'danger';
}
function renderTypes() {
  const T = S.cfg.types;
  $('#typesBox').innerHTML = Object.entries(QTYPES).map(([k, q]) => {
    const t = T[k];
    let sub = '';
    if (k === 'mcq') sub = `<div class="sub">عدد الخيارات <select data-sub="options">${[2, 3, 4, 5, 6].map(n => `<option ${t.options == n ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="sub">طول الخيارات <select data-sub="optLen">${Object.entries(OPT_LEN).map(([v, x]) => `<option value="${v}" ${(t.optLen || 'free') === v ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></div>`;
    if (k === 'match') sub = `<div class="sub">عدد الأزواج <select data-sub="pairs">${[3, 4, 5, 6, 7, 8].map(n => `<option ${t.pairs == n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    if (k === 'short') sub = `<div class="sub">طول الإجابة <select data-sub="len">${Object.entries(SHORT_LEN).map(([v, x]) => `<option value="${v}" ${(t.len || 'word') === v ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></div>`;
    if (k === 'order') sub = `<div class="sub">عدد العناصر <select data-sub="items">${[3, 4, 5, 6, 7].map(n => `<option ${t.items == n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    return `<div class="type ${t.on ? 'on' : ''}" data-k="${k}"><div class="type-top"><label><input type="checkbox" data-on ${t.on ? 'checked' : ''}> ${q.name}</label><input type="number" min="0" data-count value="${t.count | 0}" ${t.on ? '' : 'disabled'}></div>${sub}</div>`;
  }).join('');
}
function autoTypes() {
  const N = effectiveTotal(), on = Object.keys(S.cfg.types).filter(k => S.cfg.types[k].on);
  if (!on.length) { S.cfg.types.mcq.on = true; on.push('mcq'); }
  const w = on.map(k => ({ mcq: 6, tf: 3, fill: 2, match: 1, order: 1, short: 2, calc: 2, essay: 1 }[k]));
  apportion(N, w).forEach((c, i) => S.cfg.types[on[i]].count = c);
  // نوع الربط والترتيب سؤال واحد يضم عدة عناصر: لا يقل عن ١
  on.forEach(k => { if (S.cfg.types[k].count === 0 && N >= on.length) S.cfg.types[k].count = 1; });
  let diff = N - on.reduce((a, k) => a + S.cfg.types[k].count, 0);
  const big = on.slice().sort((a, b) => S.cfg.types[b].count - S.cfg.types[a].count)[0];
  S.cfg.types[big].count += diff;
  save(); renderTypes(); updateDistHint();
}
function renderSliders() {
  const mk = (box, labels, arr, key, presets, presetBox) => {
    $(presetBox).innerHTML = Object.keys(presets).map(p => `<button data-p="${p}">${p}</button>`).join('');
    $(box).innerHTML = labels.map((l, i) => `<div class="sl"><span>${l}</span><input type="range" min="0" max="100" step="5" value="${arr[i]}" data-i="${i}"><span class="val">${arr[i]}%</span></div>`).join('') + `<div class="tot"></div>`;
    const tot = () => { const s = S.cfg[key].reduce((a, b) => a + b, 0); const t = $(box + ' .tot'); t.textContent = `المجموع ${s}%` + (s !== 100 ? ' — يُعاد التناسب تلقائيًا' : ''); t.classList.toggle('bad', s !== 100); };
    tot();
    $(box).oninput = e => { const i = +e.target.dataset.i; if (isNaN(i)) return; S.cfg[key][i] = +e.target.value; e.target.nextElementSibling.textContent = e.target.value + '%'; tot(); save(); };
    $(presetBox).onclick = e => { const p = e.target.dataset.p; if (!p) return; S.cfg[key] = (presets[p] || ASSESS[S.cfg.assess][key]).slice(); save(); renderSliders(); };
  };
  mk('#diffSliders', DIFF.map(d => d.n), S.cfg.diff, 'diff', DIFF_PRESETS, '#diffPreset');
  mk('#bloomSliders', BLOOM.map(b => b.n + ` <small class="muted">(${b.verbs.split('،')[0]})</small>`), S.cfg.bloom, 'bloom', BLOOM_PRESETS, '#bloomPreset');
}
function bindStep2() {
  $('#assessType').onclick = e => {
    const k = e.target.dataset.k; if (!k) return;
    const a = ASSESS[k]; Object.assign(S.cfg, { assess: k, totalMarks: a.marks, time: a.time, bloom: a.bloom.slice(), diff: a.diff.slice() });
    assignMarks(S.spec); if (S.questions.length) assignMarks(S.questions);
    S.cfg.ans = Object.assign(S.cfg.ans || {}, k === 'review' ? { mode: 'mark', explain: true } : { mode: 'none', explain: false });
    if (k === 'review') { S.cfg.versions = 1; S.cfg.withExplain = true; }
    save(); renderCfg();
  };
  const bind = (id, key, fn = v => v) => $('#' + id).addEventListener('input', e => {
    S.cfg[key] = fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value); save();
    if (key === 'totalQ') updateDistHint();
    if (key === 'totalMarks') { assignMarks(S.spec); if (S.questions.length) assignMarks(S.questions); }
  });
  bind('totalMarks', 'totalMarks', v => +v || 0); bind('examTime', 'time'); bind('versions', 'versions', v => +v); bind('lang', 'lang');
  bind('totalQ', 'totalQ', v => clamp(parseInt(v) || 1, 1, 200));
  ['letters', 'tfStyle', 'grouping', 'extraPrompt', 'avoidBank', 'withExplain', 'strongDistractors', 'noNumbers'].forEach(k => bind(k, k));
  $$('input[name=distMode]').forEach(r => r.onchange = () => { S.cfg.distMode = r.value; save(); $('#totalQ').disabled = r.value === 'manual'; renderUnits(); updateDistHint(); if (r.value === 'manual') toast('حدّد عدد أسئلة كل وحدة في جدول الوحدات (الخطوة ١).'); });
  $('#typesBox').addEventListener('input', e => {
    const k = e.target.closest('.type').dataset.k, t = S.cfg.types[k];
    if (e.target.hasAttribute('data-on')) { t.on = e.target.checked; if (!t.on) t.count = 0; save(); renderTypes(); }
    else if (e.target.hasAttribute('data-count')) t.count = Math.max(0, parseInt(e.target.value) || 0);
    else if (e.target.dataset.sub) t[e.target.dataset.sub] = ['len', 'optLen'].includes(e.target.dataset.sub) ? e.target.value : +e.target.value;
    save(); updateDistHint();
  });
  $('#autoTypes').onclick = autoTypes;
}

/* ================= ٣ المواصفات والتوليد ================= */
function renderSpec() {
  const us = S.units;
  const sel = (opts, v, f) => `<select data-f="${f}">${opts.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const uOpts = selectedUnits().map(u => [u.id, u.name.slice(0, 40)]), tOpts = Object.entries(QTYPES).map(([k, q]) => [k, q.name]);
  const dOpts = DIFF.map(d => [d.k, d.n]), bOpts = BLOOM.map(b => [b.k, b.n]);
  $('#specTable tbody').innerHTML = S.spec.map((s, i) => `<tr data-i="${i}"><td>${i + 1}</td><td>${sel(uOpts, s.unit, 'unit')}</td><td>${sel(tOpts, s.type, 'type')}</td><td>${sel(dOpts, s.diff, 'diff')}</td><td>${sel(bOpts, s.bloom, 'bloom')}</td><td><input type="number" step="0.5" min="0" data-f="marks" value="${s.marks}" style="width:4.5rem"></td></tr>`).join('') || '<tr><td colspan="6" class="muted">اختر وحدات وحدد عدد الأسئلة أولًا.</td></tr>';
  renderSpecSummary();
  const pdfMode = S.doc && S.doc.kind === 'pdf' && S.docBytes && MAX_PDF_PAGES[S.ai.provider] > 0;
  $('#genHint').innerHTML = S.ai.provider === 'mock' ? 'الوضع التجريبي مفعّل: ستُنشأ أسئلة شكلية لتجربة الواجهة. أضف مفتاح API من الإعدادات للتوليد الحقيقي.'
    : S.ai.provider === 'paste' ? `${S.spec.length} سؤالًا بالنسخ واللصق: ستظهر نافذة فيها ملف ${pdfMode ? 'صفحات الوحدات المختارة' : 'المحتوى'} وطلب جاهز تنسخه إلى أي مساعد ذكاء اصطناعي، ثم تلصق رده. لا يحتاج مفتاحًا.`
    : `${S.spec.length} سؤالًا عبر ${PROVIDER_NAMES[S.ai.provider]}، ${pdfMode ? 'بإرسال صفحات الوحدات المختارة من الملف' : 'بإرسال النص المستخرج'}. تُرسل كل وحدة في طلب مستقل.`;
}
function bars(title, entries, total) {
  return `<h4>${title}</h4>` + entries.map(([n, v]) => `<div class="b"><span>${esc(n)}</span><span class="track"><i style="width:${total ? v / total * 100 : 0}%"></i></span><b>${v}</b></div>`).join('');
}
function renderSpecSummary() {
  const sp = S.spec, N = sp.length, cnt = f => sp.filter(f).length;
  $('#specSummary').innerHTML = `<div class="bars">
    <p class="muted">${N} سؤالًا، مجموع الدرجات ${Math.round(sp.reduce((a, s) => a + (+s.marks || 0), 0) * 2) / 2} من ${S.cfg.totalMarks}</p>
    ${bars('الوحدات', selectedUnits().map(u => [u.name.slice(0, 30), cnt(s => s.unit === u.id)]), N)}
    ${bars('الأنواع', Object.keys(QTYPES).filter(t => cnt(s => s.type === t)).map(t => [QTYPES[t].name, cnt(s => s.type === t)]), N)}
    ${bars('بلوم', BLOOM.map(b => [b.n, cnt(s => s.bloom === b.k)]), N)}
    ${bars('الصعوبة', DIFF.map(d => [d.n, cnt(s => s.diff === d.k)]), N)}</div>`;
}
function bindStep3() {
  $('#specTable').addEventListener('input', e => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const s = S.spec[+tr.dataset.i], f = e.target.dataset.f;
    s[f] = f === 'marks' ? (+e.target.value || 0) : e.target.value;
    save(); renderSpecSummary();
  });
  $('#rebuildSpec').onclick = () => { S.spec = buildSpec(); save(); renderSpec(); toast('أُعيد بناء جدول المواصفات'); };
  $('#generateBtn').onclick = () => generateAll();
}

/* العدد المطلوب للاختبار: ما اعتمده المعلم، وإلا عدد خانات جدول المواصفات */
function examTarget() { return S.cfg.target != null ? +S.cfg.target : (S.spec.length || 0); }
async function generateAll(onlyMissing = false) {
  if (!S.doc) return toast('ارفع المنهج أولًا.');
  if (!S.spec.length) return toast('جدول المواصفات فارغ.');
  if (S.doc.kind === 'pdf' && !S.docBytes && !S.doc.pages.some(p => p.trim())) return toast('أعد رفع ملف المنهج.');
  const keepLocked = $('#keepLocked').checked;
  const kept = S.questions.filter(q => onlyMissing ? S.spec.some(s => s.id === q.slot) : (keepLocked && q.locked));
  const covered = new Set(kept.map(q => q.slot));
  const todo = S.spec.filter(s => !covered.has(s.id));
  if (!todo.length) return toast('كل الخانات لها أسئلة. ألغِ تثبيت ما تريد إعادة توليده.');
  if (!onlyMissing) S.cfg.target = null;
  const btn = $('#generateBtn'); btn.disabled = true;
  const prog = $('#genProgress'); prog.hidden = false;
  const setP = (r, t) => { $('span', prog).style.width = Math.round(r * 100) + '%'; $('p', prog).textContent = t; };
  const bank = S.cfg.avoidBank ? (store.get('qgen.bank', {})[courseKey()] || []).map(q => q.stem) : [];
  const avoid = bank.concat(kept.map(q => q.stem));
  const batches = [];
  if (S.ai.provider === 'paste') {
    // طلب واحد لكل الوحدات حتى لا يتكرر النسخ واللصق
    const us = selectedUnits().filter(u => todo.some(s => s.unit === u.id));
    batches.push({ u: { name: us.length > 1 ? 'الوحدات المختارة' : us[0].name }, units: us, slots: todo });
  } else selectedUnits().forEach(u => { const sl = todo.filter(s => s.unit === u.id); for (let i = 0; i < sl.length; i += 12) batches.push({ u, units: [u], slots: sl.slice(i, i + 12) }); });
  const result = kept.slice(), errors = [], notes = new Set();
  for (let bi = 0; bi < batches.length; bi++) {
    const { u, units, slots } = batches[bi];
    setP(bi / batches.length, S.ai.provider === 'paste' ? `في انتظار لصق رد المساعد (${slots.length} سؤالًا)...` : `جارٍ توليد ${slots.length} سؤالًا من «${u.name}» (${bi + 1} من ${batches.length})...`);
    try {
      let raws;
      if (S.ai.provider === 'mock') { await sleep(350); raws = mockQuestions(units, slots); }
      else { const r = await aiGenerateBatch(u.name, units, slots, avoid); raws = r.questions; if (r.note) notes.add(r.note); }
      slots.forEach((sl, k) => {
        const raw = raws.find(r => r.slot === sl.id) || raws[k];
        if (!raw) return;
        const q = normalizeQuestion(raw, sl); result.push(q); avoid.push(q.stem);
      });
    } catch (e) { console.error(e); errors.push(`${u.name}: ${e.message}`); if (/المفتاح|API|أُلغيت/.test(e.message)) break; }
  }
  const order = new Map(S.spec.map((s, i) => [s.id, i]));
  result.sort((a, b) => (order.get(a.slot) ?? 1e9) - (order.get(b.slot) ?? 1e9));
  S.questions = result; save();
  setP(1, `تم: ${result.length} سؤالًا من ${S.spec.length}.` + (errors.length ? ' تعذّر بعضها.' : ''));
  btn.disabled = false;
  if (errors.length) {
    $('p', prog).innerHTML = esc(`تم توليد ${result.length} من ${S.spec.length}. أخطاء: `) + errors.map(esc).join('<br>') + ' <button class="link" id="retryMissing">أكمل الناقص</button>';
    $('#retryMissing').onclick = () => generateAll(true);
  } else if (result.length < S.spec.length) {
    $('p', prog).innerHTML = esc(`تم توليد ${result.length} من ${S.spec.length}: تجاهل المساعد بعض الخانات. `) + (notes.size ? `<span class="danger">${esc([...notes].join(' '))}</span> ` : '') + '<button class="link" id="retryMissing">أكمل الناقص</button>';
    $('#retryMissing').onclick = () => generateAll(true);
  } else if (notes.size) {
    $('p', prog).innerHTML = `تم: ${result.length} سؤالًا. <span class="danger">ملاحظات المساعد: ${esc([...notes].join(' '))}</span><br><span class="muted">إن ذكر أن محتوى وحدة غير موجود فراجع صفحات الوحدات في الخطوة ١.</span> <button class="link" onclick="goStep(5)">إلى المراجعة</button>`;
  } else setTimeout(() => goStep(4), 700);
}

/* ================= ٤ الترويسة ================= */
function renderHeaderForm() {
  const h = S.header;
  const modes = Object.entries(HEADER_PRESETS).map(([k, p]) => [k, p.n]).concat([['image', 'صورة ترويسة مرفوعة'], ['none', 'بلا ترويسة']]);
  const cur = h.mode === 'preset' ? h.preset : h.mode;
  $('#headerMode').innerHTML = modes.map(([k, n]) => `<button data-k="${k}" class="${cur === k ? 'on' : ''}">${n}</button>`).join('');
  $('#headerFields').style.display = h.mode === 'none' ? 'none' : '';
  $('#headerImgLine').hidden = h.mode !== 'image';
  if (h.enLines == null && /المؤسسة العامة للتدريب/.test(h.right || '')) h.enLines = 'KINGDOM OF SAUDI ARABIA\nTechnical and Vocational Training Corporation' + (/أبها|بأبها/.test(h.right) ? '\nAbha College of Technology' : '') + (/تقنية الأعمال|تقنية الاعمال/.test(h.right) ? '\nBusiness Technology' : '');
  $('#logoPreview').src = h.logo || ''; $('#headerImgPreview').src = h.image || ''; $('#logo2Preview').src = h.logo2 || '';
  const metaRows = (h.meta || []).map((m, i) => { const linked = /\{(day|date|title|time|marks|year)\}/.test(m[1] || ''), shown = linked ? convertDigits(fillVars(m[1])) : '';
    return `<div class="kv${linked ? ' linked' : ''}" data-i="${i}"><input data-m="0" value="${esc(m[0])}" placeholder="الحقل"><input data-m="1" value="${esc(m[1])}" placeholder="القيمة"><button class="link danger" data-mdel>×</button>${linked ? `<div class="kv-res">🔗 ${shown ? 'يظهر: <b>' + esc(shown) + '</b>' : 'يظهر بعد اختيار التاريخ في «موعد الاختبار»'} <span class="muted">(${/\{(day|date)\}/.test(m[1]) ? 'من موعد الاختبار' : 'تلقائي'})</span></div>` : ''}</div>`; }).join('');
  $('#hdrForm').innerHTML = `
    ${h.mode !== 'image' && h.layout !== 'minimal' ? `<label class="span2">أسطر الجهة (يمين الترويسة)<textarea data-h="right" rows="5" style="text-align:${h.rightAlign === 'right' ? 'right' : 'center'}">${esc(h.right)}</textarea></label>
    <label>محاذاة أسطر الجهة<select data-h="rightAlign"><option value="center" ${h.rightAlign !== 'right' ? 'selected' : ''}>توسيط (الأسطر في المنتصف تحت بعضها)</option><option value="right" ${h.rightAlign === 'right' ? 'selected' : ''}>محاذاة لليمين</option></select></label>` : ''}
    ${h.mode !== 'image' ? `<div class="span2"><label>حقول الجدول (يسار الترويسة) — يمكن استعمال {title} {date} {day} {time} {marks} {year} — واليوم والتاريخ يُختاران من «موعد الاختبار»</label>${metaRows}<button class="link" id="metaAdd">+ حقل</button></div>` : ''}
    ${h.layout === 'school' && h.mode !== 'image' ? `<label class="span2">سطر عنوان الاختبار<input data-h="titleLine" value="${esc(h.titleLine || '')}"></label>` : ''}
    <label>حقول بيانات ${esc(h.personWord || 'المتدرب')} (افصل بفاصلة)<input data-h="student" value="${esc((h.student || []).join('، '))}"></label>
    <label>عنوان خانة الدرجة<input data-h="gradeLabel" value="${esc(h.gradeLabel || '')}"></label>
    <label class="check span2"><input type="checkbox" data-h="showTrainer" ${h.showTrainer !== false ? 'checked' : ''}> إظهار المعلم في الترويسة وتوقيع آخر الورقة (إن أخفيته امتدت بيانات الطالب إلى بداية السطر). ولإظهاره في الأظرف خيار مستقل تحت «غلاف الظرف».</label>
    <label>صفة المعلم<input data-h="trainerLabel" value="${esc(h.trainerLabel || '')}"></label>
    <label>اسم ${esc(h.trainerLabel || 'المعلم')}<input data-h="trainer" value="${esc(h.trainer || '')}"></label>
    <div class="span2 trainers-x">${(h.trainers2 || []).map((t, i) => `<div class="kv"><span class="muted" style="align-self:center">${esc(h.trainerLabel || 'المعلم')} ${i + 2}</span><input data-t2="${i}" value="${esc(t)}" placeholder="الاسم"><button class="link danger" data-t2del="${i}" type="button">×</button></div>`).join('')}<button class="link" id="t2Add" type="button">+ ${esc(h.trainerLabel || 'معلم')} آخر للمادة</button></div>
    <label class="span2">عبارة الختام<input data-h="endnote" value="${esc(h.endnote || '')}"></label>
    ${(() => { const labs = [...new Set([h.trainerLabel, h.gradeLabel, h.sectionsLabel, ...(h.student || []), ...(h.meta || []).map(m => m[0])].filter(t => t && /[\/\\]/.test(t)))];
      if (!labs.length) return '';
      return `<div class="span2 lbl-picks"><b>العناوين ذات الخيارين</b> <span class="muted">(اختر ما يظهر في الورقة والأغلفة)</span>${labs.map(t => { const v = labelVariants(t), cur = (h.labelPick || {})[t] ?? 'both';
        return `<label class="lbl-pick">${esc(t)}<select data-lp="${esc(t)}"><option value="both" ${cur === 'both' ? 'selected' : ''}>الاثنان معًا: ${esc(String(t).replace(/\s*[\/\\]\s*/g, ' / '))}</option>${v.map((x, i) => `<option value="${i}" ${String(cur) === String(i) ? 'selected' : ''}>${esc(x)} فقط</option>`).join('')}</select></label>`; }).join('')}</div>`; })()}
    <label class="span2">أسطر الجهة بالإنجليزية (تظهر في غلاف الظرف مقابل الأسطر العربية، كل سطر في سطر)<textarea data-h="enLines" dir="ltr" rows="4" placeholder="KINGDOM OF SAUDI ARABIA">${esc(h.enLines || '')}</textarea></label>`;
  renderSecInputs(); $('#h_instruction').value = h.instruction || '';
  $('#h_sectionsPos').value = h.sectionsPos || 'meta'; $('#h_sectionsLabel').value = h.sectionsLabel || 'الشعبة';
  ['building', 'room', 'ref', 'period', 'sheets', 'extra'].forEach(k => $('#h_' + k).value = h[k] || '');
  $('#h_showTrainerEnv').checked = h.showTrainerEnv !== false;
  renderEnv();
  ['cover', 'envelope', 'bubble', 'key', 'grades'].forEach(k => $('#o_' + k).checked = !!S.cfg.out[k]); $('#o_keyMode').value = S.cfg.out.keyMode || 'full'; $('#o_keyMode').closest('label').hidden = !S.cfg.out.key; renderGradeCols();
  const tpls = store.get('qgen.hdrTpls', {});
  $('#hdrTplList').innerHTML = '<option value="">— القوالب المحفوظة —</option>' + Object.keys(tpls).map(n => `<option>${esc(n)}</option>`).join('');
  renderHdrPreview();
}
function setSections(arr) { S.header.sections = arr.join('\n'); S.header._secN = arr.length; }
/* أسطر الأظرف تتبع الشعب المكتوبة في الترويسة (والعكس): السطر i هو الشعبة i */
function envAlign() {
  const e = envObj(), secs = secArr();
  if (!secs.length && e.rows.some(r => (r.name || '').trim())) { setSections(e.rows.map(r => (r.name || '').trim())); return; }
  while (e.rows.length < secs.length) e.rows.push({ name: '', room: '', date: '', period: '', count: '' });
  if (secs.length) e.rows.length = secs.length;
  e.rows.forEach((r, i) => { r.name = secs[i] || ''; });
}
function envObj() { const h = S.header; if (!h.env) h.env = { mode: 'one', rows: [] }; if (!h.env.rows) h.env.rows = []; return h.env; }
function envSyncRows(keep) {   // الشعب المكتوبة في الترويسة تصير أسطر الأظرف
  const e = envObj(), old = e.rows, names = secArr().filter(Boolean);
  if (!names.length) { if (!old.length) e.rows = [{ name: '', room: '', day: '', period: '', count: '' }]; if (keep) toast('لا شعب في الترويسة. اكتبها في «عدد الشعب» أعلاه، أو أضف الأسطر هنا.'); return; }
  e.rows = names.map(n => Object.assign({ name: n, room: '', day: '', period: '', count: '' }, old.find(r => r.name === n) || {}));
}
/* موعد الاختبار: حقل واحد يظهر في الترويسة وفي الأظرف معًا */
function examWhenRender() {
  const h = S.header, env = h.env || {};
  if (!h.examDate && env.date) { h.examDate = env.date; h.dateFmt = env.dateFmt; delete env.date; delete env.dateFmt; }
  if (!h.period && env.period) { h.period = env.period; delete env.period; }
  [['#hDate', '#envDate', h.examDate || ''], ['#hDateFmt', '#envDateFmt', h.dateFmt || 'h'], ['#hPeriod', '#envPeriod', h.period || '']].forEach(([a, b, v]) => { $(a).value = v; $(b).value = v; });
  if ($('#h_period')) $('#h_period').value = h.period || '';
  const txt = h.examDate ? 'يُطبع: ' + convertDigits(envDateText(h.examDate, h.dateFmt)) + (h.period ? ' — الفترة ' + h.period : '') + ' (في الترويسة والأظرف معًا)' : 'اختر التاريخ من التقويم، فيُكتب اليوم والتاريخ في الترويسة والأظرف معًا.';
  $('#hDatePreview').textContent = txt; $('#envDatePreview').textContent = txt;
}
function examWhenSet(date, fmt, period) {
  const h = S.header; h.examDate = date; h.dateFmt = fmt; h.period = period;
  if (date) {
    (h.env && h.env.rows || []).forEach(r => delete r.day);
    // حقول اليوم والتاريخ في جدول الترويسة تأخذ الموعد تلقائيًا
    (h.meta || []).forEach(m => {
      if (/^(ال)?يوم/.test(m[0])) m[1] = '{day}';
      if (/التاريخ/.test(m[0]) && !/\{date\}/.test(m[1] || '')) m[1] = '{date}';
    });
  }
  const per = (h.meta || []).find(m => /الفترة/.test(m[0])); if (per) per[1] = period;
  save(); renderHeaderForm(); renderHdrPreview();
}
/* ما يُطبع في كل ظرف من بيانات الترويسة: يتغير تلقائيًا إن غيّرتها هناك */
function envLinkedInfo() {
  const h = S.header, items = [['المقرر', courseName()], ['الرمز', courseCode()], ['الفصل التدريبي', metaVal(/الفصل/)], ['الموعد', h.examDate ? envDateText(h.examDate, h.dateFmt) : ''], ['الفترة', h.period], ['المبنى', h.building], ...(h.showTrainerEnv === false ? [] : [[lbl(h.trainerLabel || 'المعلم'), trainersList().join('، ')]]), ['الرقم المرجعي', secArr().filter(Boolean).length ? 'رقم الشعبة نفسه' : h.ref]];
  const el = $('#envLinked'); if (!el) return;
  el.innerHTML = '🔗 يُطبع في كل ظرف من بيانات الترويسة (يتغير تلقائيًا إذا غيّرتها): ' + items.map(([k, v]) => `${esc(k)}: <b>${v ? esc(convertDigits(v)) : '<span class="muted">—</span>'}</b>`).join(' · ');
}
function renderEnv() {
  envAlign();
  const e = envObj(); $$('input[name=envMode]').forEach(r => r.checked = r.value === (e.mode || 'one'));
  examWhenRender(); envLinkedInfo();
  $('#envOpts').hidden = !S.cfg.out.envelope; $('#envRowsBox').hidden = (e.mode || 'one') === 'one';
  $('#envCommonBox').hidden = !S.cfg.out.envelope; $('#h_roomL').hidden = (e.mode || 'one') !== 'one'; $('#h_sheetsL').hidden = $('#h_extraL').hidden = (e.mode || 'one') !== 'one'; $('#h_refL').hidden = secArr().some(Boolean);
  const per = ['', 'الأولى', 'الثانية', 'الثالثة'];
  $('#envRows').innerHTML = e.rows.map((r, i) => `<tr data-i="${i}"><td><input data-k="name" value="${esc(r.name || '')}" placeholder="مثل: 52881 أو 3/أ"></td><td><input data-k="room" value="${esc(r.room || '')}"></td><td><input data-k="date" type="date" class="${r.date ? '' : 'inherit'}" value="${esc(r.date || S.header.examDate || '')}" title="${esc(convertDigits(envDayOf(r)))}"></td><td><select data-k="period" class="${r.period ? '' : 'inherit'}">${per.map(p => `<option ${(r.period || '') === p ? 'selected' : ''} value="${p}">${p ? p : (S.header.period ? S.header.period + ' (العام)' : '—')}</option>`).join('')}</select></td><td><input data-k="count" type="number" min="0" value="${esc(r.count || '')}" style="width:5.5em"></td><td><input data-k="sheets" type="number" min="0" value="${esc(r.sheets || '')}" placeholder="${esc(r.count || '')}" title="يساوي عدد الطلاب ما لم تكتب غيره" style="width:5.5em"></td><td><input data-k="extra" type="number" min="0" value="${esc(r.extra || '')}" style="width:5.5em"></td><td>${trainersList().length > 1 ? `<select data-k="trainer"><option value="">الكل</option>${trainersList().map(t => `<option ${r.trainer === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : `<span class="muted">${esc(trainersList()[0] || '—')}</span>`}</td><td><button class="link danger" data-del="${i}" type="button" title="حذف">✕</button></td></tr>`).join('');
}
function renderGradeCols() {
  const C = Object.assign({}, GRADE_COLS_DEFAULT, S.cfg.gradeCols || {});
  $('#gradeColsBox').hidden = !S.cfg.out.grades;
  $('#gradeCols').innerHTML = GRADE_COLS.map(([k, n]) => `<label class="check" style="display:inline-flex;margin-inline-end:.8rem"><input type="checkbox" data-gc="${k}" ${C[k] ? 'checked' : ''}> ${n}</label>`).join('');
}
function secArr() { const s = S.header.sections || ''; const a = s.split(/\n/); return (S.header._secN != null ? a.slice(0, S.header._secN) : a.filter(x => x.trim())).map(x => x.trim()); }
function renderSecInputs(keepCount) {
  const arr = secArr();
  if (!keepCount) $('#h_secCount').value = arr.length || '';
  $('#h_secList').innerHTML = arr.map((v, i) => `<input placeholder="الشعبة ${i + 1} — مثل 52881" value="${esc(v)}">`).join('');
}
function renderHdrPreview() { applyFmt($('#hdrPreview')); $('#hdrPreview').innerHTML = convertDigits(`<div class="page">${headerHTML(S.cfg.versions > 1 ? 'أ' : '') || '<p class="muted">بلا ترويسة</p>'}<div class="instr">${esc(S.header.instruction || '')}</div></div>`); }
function bindStep4() {
  $('#headerMode').onclick = e => {
    const k = e.target.dataset.k; if (!k) return;
    const keep = { labelPick: S.header.labelPick, logo2: S.header.logo2, enLines: S.header.enLines, sheets: S.header.sheets, extra: S.header.extra, logo: S.header.logo, image: S.header.image, trainer: S.header.trainer, trainers2: S.header.trainers2, sections: S.header.sections, sectionsPos: S.header.sectionsPos, sectionsLabel: S.header.sectionsLabel, rightAlign: S.header.rightAlign, building: S.header.building, room: S.header.room, ref: S.header.ref, period: S.header.period, env: S.header.env };
    const oldMeta = S.header.meta || [];
    if (k === 'image' || k === 'none') { S.header.mode = k; }
    else {
      S.header = Object.assign(defaultHeader(k), keep);
      // احتفظ بقيم الحقول المشتركة كاسم المقرر
      S.header.meta.forEach(m => { const o = oldMeta.find(x => x[0] === m[0] && x[1]); if (o && !m[1]) m[1] = o[1]; });
    }
    save(); renderHeaderForm(); applyCollegeDefaults().then(c => { if (c) { renderHeaderForm(); renderHdrPreview(); } });
  };
  $('#hdrForm').addEventListener('input', e => {
    const h = S.header, t = e.target;
    if (t.dataset.h === 'showTrainer') { h.showTrainer = t.checked; save(); renderHdrPreview(); return; }
    if (t.dataset.h) { h[t.dataset.h] = t.dataset.h === 'student' ? t.value.split(/[،,]/).map(s => s.trim()).filter(Boolean) : t.value; if (t.dataset.h === 'rightAlign') { const ta = $('#hdrForm textarea[data-h=right]'); if (ta) ta.style.textAlign = t.value; } }
    if (t.dataset.m) { const i = +t.closest('.kv').dataset.i; h.meta[i][+t.dataset.m] = t.value; }
    save(); renderHdrPreview();
  });
  $('#hdrForm').addEventListener('click', e => {
    if (e.target.id === 'metaAdd') { S.header.meta.push(['', '']); save(); renderHeaderForm(); }
    if (e.target.hasAttribute('data-mdel')) { S.header.meta.splice(+e.target.closest('.kv').dataset.i, 1); save(); renderHeaderForm(); }
  });
  $('#h_secCount').oninput = e => {
    const n = clamp(parseInt(latinDigits(e.target.value)) || 0, 0, 30);
    const cur = secArr(); while (cur.length < n) cur.push(''); cur.length = n;
    setSections(cur); save(); renderSecInputs(true); renderHdrPreview(); renderEnv();
  };
  $('#h_secList').addEventListener('input', e => {
    const arr = $$('#h_secList input').map(i => i.value.trim());
    setSections(arr); envAlign(); save(); renderHdrPreview();
    // رقم الشعبة يتكرر في جدول الأظرف مباشرة
    const k = $$('#h_secList input').indexOf(e.target), ins = $$('#envRows input[data-k=name]');
    if (k >= 0 && ins[k]) ins[k].value = arr[k]; else renderEnv();
    envLinkedInfo();
  });
  $('#h_sectionsPos').onchange = e => { S.header.sectionsPos = e.target.value; save(); renderHdrPreview(); };
  $('#h_sectionsLabel').oninput = e => { S.header.sectionsLabel = e.target.value; save(); renderHdrPreview(); };
  $('#h_instruction').oninput = e => { S.header.instruction = e.target.value; save(); renderHdrPreview(); };
  ['building', 'room', 'ref', 'period', 'sheets', 'extra'].forEach(k => $('#h_' + k).addEventListener('input', e => { S.header[k] = e.target.value; save(); envLinkedInfo(); }));
  $$('input[name=envMode]').forEach(r => r.onchange = () => { envObj().mode = r.value; if (r.value !== 'one' && !envObj().rows.length) envSyncRows(); save(); renderEnv(); });
  $('#h_showTrainerEnv').onchange = e => { S.header.showTrainerEnv = e.target.checked; save(); envLinkedInfo(); };
  $('#headerFields').addEventListener('input', e => { const t = e.target; if (t.dataset.t2 !== undefined) { (S.header.trainers2 = S.header.trainers2 || [])[+t.dataset.t2] = t.value; save(); renderHdrPreview(); } setTimeout(envLinkedInfo, 0); });
  $('#headerFields').addEventListener('change', e => { const t = e.target; if (t.dataset.lp === undefined) return; S.header.labelPick = Object.assign({}, S.header.labelPick || {}, { [t.dataset.lp]: t.value }); save(); renderHdrPreview(); envLinkedInfo(); });
  $('#headerFields').addEventListener('click', e => {
    if (e.target.id === 't2Add') { (S.header.trainers2 = S.header.trainers2 || []).push(''); save(); renderHeaderForm(); setTimeout(() => { const l = $$('[data-t2]'); l[l.length - 1]?.focus(); }, 30); }
    const d = e.target.closest('[data-t2del]'); if (d) { S.header.trainers2.splice(+d.dataset.t2del, 1); save(); renderHeaderForm(); renderHdrPreview(); }
  });
  $('#envAdd').onclick = () => { envAlign(); envObj().rows.push({ name: '', room: '', date: '', period: '', count: '' }); setSections(envObj().rows.map(r => (r.name || '').trim())); save(); renderSecInputs(); renderHdrPreview(); renderEnv(); setTimeout(() => { const ins = $$('#envRows input[data-k=name]'); ins[ins.length - 1]?.focus(); }, 30); };
  ['#envDate', '#envDateFmt', '#envPeriod'].forEach(id => $(id).addEventListener('change', () => examWhenSet($('#envDate').value, $('#envDateFmt').value, $('#envPeriod').value)));
  ['#hDate', '#hDateFmt', '#hPeriod'].forEach(id => $(id).addEventListener('change', () => examWhenSet($('#hDate').value, $('#hDateFmt').value, $('#hPeriod').value)));
  $('#h_period').addEventListener('change', () => examWhenRender());
  $('#envSync').onclick = () => { envSyncRows(true); save(); renderEnv(); };
  const envRowEdit = e => { const t = e.target, i = +t.closest('tr').dataset.i; if (!t.dataset.k) return; let v = t.value;
    if (t.dataset.k === 'date') { delete envObj().rows[i].day; if (v === (S.header.examDate || '')) v = ''; t.classList.toggle('inherit', !v); }
    if (t.dataset.k === 'period') t.classList.toggle('inherit', !v);
    if (t.dataset.k === 'name') envAlign();
    envObj().rows[i][t.dataset.k] = v;
    if (t.dataset.k === 'name') { const a = envObj().rows.map(r => (r.name || '').trim()); setSections(a); const hi = $$('#h_secList input'); if (hi[i]) hi[i].value = v.trim(); else renderSecInputs(); renderHdrPreview(); }
    save(); if (e.type === 'change') envLinkedInfo(); };
  $('#envRows').addEventListener('input', envRowEdit); $('#envRows').addEventListener('change', envRowEdit);
  $('#envRows').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; const i = +b.dataset.del; envAlign(); envObj().rows.splice(i, 1); const a = secArr(); a.splice(i, 1); setSections(a); save(); renderSecInputs(); renderHdrPreview(); renderEnv(); });
  ['cover', 'envelope', 'bubble', 'key', 'grades'].forEach(k => $('#o_' + k).onchange = e => { S.cfg.out[k] = e.target.checked; save(); renderHdrPreview(); if (k === 'envelope') renderEnv(); if (k === 'key') $('#o_keyMode').closest('label').hidden = !e.target.checked; if (k === 'grades') renderGradeCols(); });
  $('#gradeCols').onchange = e => { const k = e.target.dataset.gc; if (!k) return; S.cfg.gradeCols = Object.assign({}, GRADE_COLS_DEFAULT, S.cfg.gradeCols || {}, { [k]: e.target.checked }); save(); renderHdrPreview(); };
  $('#o_keyMode').onchange = e => { S.cfg.out.keyMode = e.target.value; save(); };
  const img = async (file, key, maxW) => {
    if (!file) return;
    let url = await fileToDataURL(file);
    url = await downscale(url, maxW);
    S.header[key] = url; save(); renderHeaderForm();
  };
  $('#logoInput').onchange = e => img(e.target.files[0], 'logo', 360);
  $('#headerImgInput').onchange = e => img(e.target.files[0], 'image', 1600);
  $('#logoClear').onclick = () => { S.header.logo = ''; save(); renderHeaderForm(); };
  $('#logo2Input').onchange = e => img(e.target.files[0], 'logo2', 360);
  $('#logo2Clear').onclick = () => { S.header.logo2 = ''; save(); renderHeaderForm(); };
  $('#hdrSaveTpl').onclick = () => {
    const name = prompt('اسم القالب:', courseKey()); if (!name) return;
    const t = store.get('qgen.hdrTpls', {}); t[name] = JSON.parse(JSON.stringify(S.header)); store.set('qgen.hdrTpls', t); renderHeaderForm(); toast('حُفظ القالب');
  };
  $('#hdrTplList').onchange = e => { const t = store.get('qgen.hdrTpls', {})[e.target.value]; if (t) { S.header = Object.assign(defaultHeader(), t); save(); renderHeaderForm(); toast('طُبّق القالب'); } };
  $('#hdrTplDel').onclick = () => { const n = $('#hdrTplList').value; if (!n) return; const t = store.get('qgen.hdrTpls', {}); delete t[n]; store.set('qgen.hdrTpls', t); renderHeaderForm(); };
}
function downscale(url, maxW) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      if (im.width <= maxW) return res(url);
      const c = document.createElement('canvas'); c.width = maxW; c.height = Math.round(im.height * maxW / im.width);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/png'));
    };
    im.onerror = () => res(url); im.src = url;
  });
}

/* ================= ٥ المراجعة ================= */
function renderReview() {
  const qs = S.questions, cnt = f => qs.filter(f).length;
  const dist = answerDistribution();
  const msum = Math.round(qs.reduce((a, q) => a + (+q.marks || 0), 0) * 2) / 2;
  const mfix = (qs.length && S.cfg.totalMarks && msum !== +S.cfg.totalMarks) ? ` <button class="link danger" id="fixMarks">وزّع ${S.cfg.totalMarks} درجة على الأسئلة</button>` : '';
  $('#reviewStats').innerHTML = `<span>الأسئلة: <b>${qs.length}</b></span><span>الدرجات: <b>${msum}</b> / ${S.cfg.totalMarks}${mfix}</span>
    <span>المثبّتة: <b>${cnt(q => q.locked)}</b></span>${cnt(q => q.detail) ? `<span>الحلول التفصيلية: <b>${cnt(q => q.detail)}</b>${cnt(q => q.detail && !q.detailOk) ? ` (لم يُراجَع <b class="danger">${cnt(q => q.detail && !q.detailOk)}</b>)` : ''}</span>` : ''}<span title="${tfCountsAsLetters() && cnt(q => q.type === 'tf') ? 'تشمل أسئلة الصح والخطأ: صح = الحرف الأول، وخطأ = الثاني' : ''}">مواضع الإجابات${tfCountsAsLetters() && cnt(q => q.type === 'tf') ? ' (مع صح وخطأ)' : ''}: ${Object.keys(dist).sort().map(k => `${k}=<b>${dist[k]}</b>`).join(' ') || '—'}</span>`;
  const fill = (id, opts, first) => { const el = $(id), v = el.value; el.innerHTML = `<option value="">${first}</option>` + opts.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join(''); el.value = v; };
  fill('#fUnit', S.units.filter(u => qs.some(q => q.unit === u.id)).map(u => [u.id, u.name.slice(0, 40)]), 'كل الوحدات');
  fill('#fType', Object.keys(QTYPES).filter(t => cnt(q => q.type === t)).map(t => [t, QTYPES[t].name]), 'كل الأنواع');
  fill('#fBloom', BLOOM.map(b => [b.k, b.n]), 'كل مستويات بلوم');
  const fu = $('#fUnit').value, ft = $('#fType').value, fb = $('#fBloom').value, fd = $('#fDetail').value;
  const dOk = q => fd === '' || (fd === 'none' && !q.detail) || (fd === 'todo' && q.detail && !q.detailOk) || (fd === 'ok' && q.detail && q.detailOk);
  const list = qs.map((q, i) => [q, i]).filter(([q]) => (!fu || q.unit === fu) && (!ft || q.type === ft) && (!fb || q.bloom === fb) && dOk(q));
  // في الاختبارات (غير بنك المراجعة) تُخفى أدوات الطلاب حتى لا تُرسل الإجابات قبل الاختبار
  const isExam = S.cfg.assess !== 'review', showSt = !isExam || S.cfg.showStudyTools;
  $('#studyBtn').hidden = !showSt; $('#detailsBtn').hidden = !showSt;
  $('#studyToggle').hidden = !isExam; $('#studyToggle').textContent = showSt ? 'إخفاء الحلول ورابط الطلاب' : 'إظهار الحلول ورابط الطلاب (بعد انعقاد الاختبار)';
  $('#qList').innerHTML = list.map(([q, i]) => qCard(q, i)).join('') || '<div class="card muted">لا توجد أسئلة. ولّدها من خطوة «المواصفات» أو أضف سؤالًا يدويًا.</div>';
  const target = examTarget(), miss = target - qs.length, fillEl = $('#fillBar');
  fillEl.hidden = !(qs.length && miss > 0);
  if (!fillEl.hidden) fillEl.innerHTML = `<p><b>ينقص ${nQ(miss)} ليكتمل عدد الاختبار (${target}).</b> أكمل العدد:</p>
    <div class="row-actions"><button class="primary" data-fill="bank">من بنك هذا المقرر</button><button data-fill="other">من بنك سابق</button><button data-fill="manual">أختارها بنفسي من البنك</button><button data-fill="gen">توليد جديد بالذكاء الاصطناعي</button><button class="link" data-fill="accept">اعتمد العدد الحالي (${qs.length})</button></div>`;
}
function ce(path, val, tag = 'span', cls = '') { return `<${tag} contenteditable="true" class="${cls}" data-p="${path}">${esc(val)}</${tag}>`; }
function qCard(q, i) {
  let body = '';
  if (q.type === 'mcq') body = `<div class="opts">${q.options.map((o, k) => `<div class="opt ${k === q.answer ? 'correct' : ''}"><input type="radio" name="a_${q.id}" data-ans="${k}" ${k === q.answer ? 'checked' : ''} title="الإجابة الصحيحة"><b>${letter(k)})</b> ${ce('options.' + k, o)} <button class="link danger" data-act="optdel" data-k="${k}" title="حذف الخيار">×</button></div>`).join('')}</div><button class="link" data-act="optadd">+ خيار</button>`;
  if (q.type === 'tf') body = `<div class="ans-line">الإجابة: <label class="check" style="display:inline-flex"><input type="radio" name="a_${q.id}" data-tf="1" ${q.answer ? 'checked' : ''}> صح</label> <label class="check" style="display:inline-flex"><input type="radio" name="a_${q.id}" data-tf="0" ${!q.answer ? 'checked' : ''}> خطأ</label></div>`;
  if (q.type === 'fill') body = `<div class="ans-line"><b>الإجابات:</b> ${ce('answersJoined', (q.answers || []).join(' | '))} <small class="muted">(افصل بين إجابات الفراغات بـ |)</small></div>`;
  if (q.type === 'match') body = `<div class="pairs">${q.pairs.map((p, k) => `<div>${k + 1}. ${ce(`pairs.${k}.a`, p.a)}</div><div>↔ ${ce(`pairs.${k}.b`, p.b)} <button class="link danger" data-act="pairdel" data-k="${k}">×</button></div>`).join('')}</div><button class="link" data-act="pairadd">+ زوج</button>`;
  if (q.type === 'order') body = `<div>${q.items.map((t, k) => `<div>${k + 1}. ${ce('items.' + k, t)} <button class="link danger" data-act="itemdel" data-k="${k}">×</button></div>`).join('')}</div><button class="link" data-act="itemadd">+ عنصر</button><div class="muted" style="font-size:.8rem;font-family:var(--ui)">اكتب العناصر بترتيبها الصحيح، وتُخلط في الورقة تلقائيًا.</div>`;
  if (['short', 'calc', 'essay'].includes(q.type)) body = `<div class="ans-line"><b>الإجابة النموذجية:</b> ${ce('answerText', q.answerText || '', 'div')}</div>`;
  const sel = (f, opts, v) => `<select data-meta="${f}">${opts.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  return `<div class="q ${q.locked ? 'locked' : ''} ${q.flag ? 'flag' : ''}" data-id="${q.id}">
    <div class="q-head"><span class="q-num">${i + 1}</span>
      <div class="badges">${q.detail ? `<span class="badge ${q.detailOk ? 'd1' : 'd2'}" title="الحل التفصيلي">${q.detailOk ? 'حل ✓' : 'حل ✎'}</span>` : ''}<span class="badge t">${QTYPES[q.type].name}</span><span class="badge d${diffIdx(q.diff) + 1}">${diffName(q.diff)}</span><span class="badge">${bloomName(q.bloom)}</span>${q.ref ? `<span class="badge">${esc(q.ref)}</span>` : ''}${q.flag ? `<span class="badge d3" title="${esc(q.flag)}">ملاحظة المراجعة</span>` : ''}</div>
      <div class="q-tools">
        <button data-act="lock" title="تثبيت: لا يتغير عند إعادة التوليد">${q.locked ? '🔒 مثبّت' : 'تثبيت'}</button>
        <button data-act="alt" title="سؤال بديل من البنك أو بتوليد جديد">↻ بديل</button>
        <button data-act="up" title="أعلى">▲</button><button data-act="down" title="أسفل">▼</button>
        <button data-act="del" class="danger" title="حذف">حذف</button></div></div>
    <div class="alt-menu" hidden><span>بديل هذا السؤال:</span><button data-act="altbank">من البنك (النوع نفسه)</button><button data-act="regen">توليد جديد بالذكاء الاصطناعي</button><button class="link" data-act="altclose">إلغاء</button></div>
    <div class="q-body">${ce('stem', q.stem, 'div', 'stem')}${body}
      ${q.explanation || S.cfg.withExplain ? `<div class="q-explain">الشرح: ${ce('explanation', q.explanation || '')}</div>` : ''}
      ${q.flag ? `<div class="q-explain danger">${esc(q.flag)}</div>` : ''}
      ${q.detail != null && q.detail !== '' ? `<details class="q-detail" ${q.detailOk ? '' : 'open'}><summary>الحل التفصيلي ${q.detailOk ? '<span class="badge d1">مراجَع</span>' : '<span class="badge d2">لم يُراجَع</span>'}</summary>
        ${ce('detail', q.detail, 'div', 'detail-box')}
        <label class="check detail-ok"><input type="checkbox" data-detailok ${q.detailOk ? 'checked' : ''}> راجعتُ الحل وأعتمده للطلاب</label></details>` : ''}</div>
    <div class="q-meta">
      <label>الوحدة ${sel('unit', S.units.map(u => [u.id, u.name.slice(0, 30)]), q.unit)}</label>
      <label>بلوم ${sel('bloom', BLOOM.map(b => [b.k, b.n]), q.bloom)}</label>
      <label>الصعوبة ${sel('diff', DIFF.map(d => [d.k, d.n]), q.diff)}</label>
      ${['mcq', 'tf'].includes(q.type) ? `<label>الخيارات ${sel('optLayout', [['', 'كالإعداد العام'], ['auto', 'تلقائي بحسب طولها'], ['one', 'في سطر واحد'], ['two', 'في سطرين'], ['1', 'كل خيار في سطر']], q.optLayout || '')}</label>` : ''}
      <label>الدرجة <input type="number" step="0.5" min="0" data-meta="marks" value="${q.marks}" style="width:4rem"></label>
      <label>المرجع <input data-meta="ref" value="${esc(q.ref || '')}" style="width:9rem"></label>
    </div></div>`;
}
function setPath(obj, path, val) {
  if (path === 'answersJoined') { obj.answers = val.split('|').map(s => s.trim()).filter(Boolean); return; }
  const ks = path.split('.'); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) o = o[isNaN(ks[i]) ? ks[i] : +ks[i]];
  const last = ks[ks.length - 1]; o[isNaN(last) ? last : +last] = val;
}
function bindStep5() {
  const list = $('#qList');
  const getQ = el => S.questions.find(q => q.id === el.closest('.q').dataset.id);
  list.addEventListener('input', e => {
    const t = e.target, q = getQ(t); if (!q) return;
    if (t.dataset.p) setPath(q, t.dataset.p, t.innerText.trim());
    else if (t.dataset.meta) q[t.dataset.meta] = t.dataset.meta === 'marks' ? (+t.value || 0) : t.value;
    else if (t.dataset.ans !== undefined) { q.answer = +t.dataset.ans; $$('.opt', t.closest('.q')).forEach((o, k) => o.classList.toggle('correct', k === q.answer)); }
    else if (t.dataset.tf !== undefined) q.answer = t.dataset.tf === '1';
    else if (t.hasAttribute('data-detailok')) { q.detailOk = t.checked; save(); renderReview(); return; }
    save();
  });
  list.addEventListener('change', e => { if (e.target.dataset.meta && e.target.tagName === 'SELECT') renderReview(); });
  list.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const q = getQ(b), i = S.questions.indexOf(q), act = b.dataset.act, k = +b.dataset.k;
    if (act === 'alt' || act === 'altclose') { const m = b.closest('.q').querySelector('.alt-menu'); m.hidden = act === 'altclose' ? true : !m.hidden; return; }
    if (act === 'altbank') {
      const r = bankAltFor(q);
      if (!r) return toast('لا يوجد في البنك سؤال من النوع نفسه لم يُستعمل في هذا الاختبار. جرّب «توليد جديد».', 6000);
      const nq = fromBankCopy(r.q); nq.marks = q.marks; S.questions[i] = nq; markBankUsed(r.key, [r.q], ASSESS[S.cfg.assess].title);
      toast(r.key === courseKey() ? 'استُبدل السؤال من بنك المقرر.' : `استُبدل السؤال من بنك «${r.key}».`);
    }
    if (act === 'lock') q.locked = !q.locked;
    if (act === 'del') { if (!confirm('حذف هذا السؤال؟')) return; S.questions.splice(i, 1); }
    if (act === 'up' && i > 0) [S.questions[i - 1], S.questions[i]] = [S.questions[i], S.questions[i - 1]];
    if (act === 'down' && i < S.questions.length - 1) [S.questions[i + 1], S.questions[i]] = [S.questions[i], S.questions[i + 1]];
    if (act === 'optadd') q.options.push('خيار جديد');
    if (act === 'optdel' && q.options.length > 2) { q.options.splice(k, 1); if (q.answer >= q.options.length) q.answer = 0; else if (k < q.answer) q.answer--; }
    if (act === 'pairadd') q.pairs.push({ a: '', b: '' });
    if (act === 'pairdel') q.pairs.splice(k, 1);
    if (act === 'itemadd') q.items.push('');
    if (act === 'itemdel') q.items.splice(k, 1);
    if (act === 'regen') {
      b.disabled = true; b.textContent = '...';
      try { await regenOne(q); toast('استُبدل السؤال'); } catch (err) { toast(err.message, 6000); }
    }
    save(); renderReview();
  });
  ['#fUnit', '#fType', '#fBloom', '#fDetail'].forEach(id => $(id).onchange = renderReview);
  $('#detailsBtn').onclick = runDetails;
  $('#studyBtn').onclick = () => openStudy('exam');
  $('#studyToggle').onclick = () => {
    if (!S.cfg.showStudyTools && !confirm('هذا اختبار، والحلول ورابط الطلاب يكشفان الإجابات.\nأظهرهما فقط بعد انعقاد الاختبار، لتنشر أسئلته للمراجعة. متابعة؟')) return;
    S.cfg.showStudyTools = !S.cfg.showStudyTools; save(); renderReview();
  };
  $('#reviewStats').addEventListener('click', e => { if (e.target.id === 'fixMarks') { assignMarks(S.questions); syncSpecFromQuestions(); save(); renderReview(); toast(`وُزّعت ${S.cfg.totalMarks} درجة على ${S.questions.length} سؤالًا بحسب نوع كل سؤال.`); } });
  $('#balanceBtn').onclick = () => { const c = balanceAnswers(); save(); renderReview(); toast(tfCountsAsLetters() && S.questions.some(q => q.type === 'tf') ? 'وُزّعت مواضع الإجابات بالتساوي، مع حساب الصح والخطأ (صح = الحرف الأول، خطأ = الثاني).' : 'وُزّعت مواضع الإجابات الصحيحة بالتساوي', 5000); };
  $('#addManual').onclick = () => {
    const u = selectedUnits()[0] || S.units[0];
    const types = Object.entries(QTYPES).map(([k, q], i) => `${i + 1}- ${q.name}`).join('\n');
    const pick = prompt('اختر رقم النوع:\n' + types, '1'); if (!pick) return;
    const t = Object.keys(QTYPES)[(parseInt(pick) || 1) - 1] || 'mcq';
    const base = { type: t, stem: 'اكتب نص السؤال هنا', options: ['', '', '', ''].map((_, k) => 'خيار ' + (k + 1)), answer: t === 'tf' ? true : 0, answers: ['الإجابة'], pairs: [{ a: '', b: '' }, { a: '', b: '' }, { a: '', b: '' }], items: ['', '', ''], answerText: '' };
    const q = normalizeQuestion(base, { id: uid(), unit: u ? u.id : '', type: t, bloom: 'understand', diff: 'medium', marks: 1 });
    q.slot = null; S.questions.push(q); save(); renderReview();
    setTimeout(() => $(`.q[data-id="${q.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };
  $('#aiReviewBtn').onclick = runAIReview;
  $('#pickExamBtn').onclick = () => openPick('exam');
  $('#fillBar').addEventListener('click', e => {
    const b = e.target.closest('[data-fill]'); if (!b) return; const f = b.dataset.fill;
    if (f === 'accept') { S.cfg.target = S.questions.length; save(); renderReview(); return toast(`اعتُمد عدد الاختبار ${S.questions.length} سؤالًا.`); }
    if (f === 'gen') return genExtra(examTarget() - S.questions.length);
    if (!bankKeys().length) return toast('بنك الأسئلة فارغ. اختر «توليد جديد» أو احفظ أسئلة في البنك أولًا.', 6000);
    if (f === 'bank' && !bankKeys().includes(courseKey())) toast('لا بنك لهذا المقرر؛ فُتح أقرب بنك سابق.', 4000);
    openEfb('fill', { mode: f === 'manual' ? 'manual' : 'balanced', other: f === 'other' });
  });
  $('#pickN').oninput = () => { $$('#pickTypes [data-pt]').forEach(i => i.value = ''); doPick(); };
  $('#pickDlg').addEventListener('input', e => { if (e.target.dataset.pt !== undefined || ['pickMode', 'pickLocked', 'pickFresh', 'pickReplace'].includes(e.target.id)) doPick(); });
  $('#pickAgain').onclick = doPick; $('#pickCancel').onclick = closePick; $('#pickOk').onclick = applyPick;
  $('#saveBankBtn').onclick = openSaveBank;
  $('#sbCancel').onclick = () => { $('#sbDlg').hidden = true; document.body.style.overflow = ''; };
  ['#sbCourse', '#sbOld', '#sbNew', '#sbOldSel'].forEach(id => $(id).addEventListener('change', sbHint));
  $('#sbNewName').addEventListener('input', () => { $('#sbNew').checked = true; sbHint(); });
  $('#sbOk').onclick = () => {
    const key = sbDest(); if (!key) return toast('اكتب اسم البنك الجديد.');
    const r = bankUpsert(key, S.questions, ASSESS[S.cfg.assess].title + ' ' + hijriToday());
    $('#sbDlg').hidden = true; document.body.style.overflow = '';
    toast(`بنك «${r.key}»: أُضيف ${nQ(r.n)}${r.updated ? `، وحُدّث ${nQ(r.updated)} محفوظة من قبل (دون تكرار)` : ''}.`, 5000);
  };
}
async function regenOne(q) {
  const slot = { id: q.slot || uid(), unit: q.unit, type: q.type, bloom: q.bloom, diff: q.diff, marks: q.marks };
  const u = S.units.find(x => x.id === q.unit) || selectedUnits()[0];
  if (!u) throw new Error('حدد وحدة السؤال');
  let raw;
  if (S.ai.provider === 'mock') raw = mockQuestions([u], [slot])[0];
  else { const r = await aiGenerateBatch(u.name, [u], [slot], S.questions.map(x => x.stem)); raw = r.questions[0]; }
  if (!raw) throw new Error('لم يُرجع النموذج سؤالًا');
  const nq = normalizeQuestion(raw, slot); nq.slot = q.slot;
  S.questions[S.questions.indexOf(q)] = nq;
}
async function runAIReview() {
  if (!S.questions.length) return toast('لا توجد أسئلة للمراجعة.');
  if (S.ai.provider === 'mock') return toast('المراجعة الذكية غير متاحة في الوضع التجريبي. اختر «نسخ ولصق» أو أضف مفتاحًا من الإعدادات.');
  const b = $('#aiReviewBtn'), out = $('#aiReviewOut');
  b.disabled = true; b.textContent = 'جارٍ المراجعة...'; out.hidden = false; out.innerHTML = '<p class="muted">يراجع النموذج صحة الإجابات والصياغة ومستويات بلوم...</p>';
  try {
    const r = await aiReview(S.questions);
    S.questions.forEach(q => delete q.flag);
    const issues = r.issues || [];
    issues.forEach(it => { const q = S.questions.find(x => x.id === it.id) || S.questions[(it.n | 0) - 1]; if (q) { q.flag = it.issue; it._q = q.id; } });
    out.innerHTML = `<div class="card-head"><h3>نتيجة المراجعة الذكية</h3><button class="link" id="closeRev">إغلاق</button></div><p>${esc(r.summary || '')}</p>` +
      (issues.length ? issues.map((it, k) => `<div class="review-item"><span class="sev-${it.severity === 'high' ? 'high' : it.severity === 'medium' ? 'med' : 'low'}">السؤال ${it.n} — ${it.severity === 'high' ? 'خطير' : it.severity === 'medium' ? 'متوسط' : 'بسيط'}</span>: ${esc(it.issue)}<br><span class="muted">${esc(it.suggestion || '')}</span>${it.fixed && it._q ? ` <button class="link" data-fix="${k}">تطبيق الإصلاح</button>` : ''}</div>`).join('') + `<button class="ghost" id="fixAll">تطبيق كل الإصلاحات</button>` : '<p>لم تظهر مشكلات. 👍</p>');
    const apply = it => { const q = S.questions.find(x => x.id === it._q); if (!q || !it.fixed) return; const nq = normalizeQuestion(Object.assign({ type: q.type }, it.fixed), { id: q.slot, unit: q.unit, type: q.type, bloom: q.bloom, diff: q.diff, marks: q.marks }); nq.id = q.id; nq.slot = q.slot; nq.ref = it.fixed.ref || q.ref; nq.explanation = it.fixed.explanation || q.explanation; S.questions[S.questions.indexOf(q)] = nq; };
    out.onclick = e => {
      if (e.target.id === 'closeRev') { out.hidden = true; return; }
      if (e.target.dataset.fix !== undefined) { apply(issues[+e.target.dataset.fix]); e.target.replaceWith('✓ طُبّق'); save(); renderReview(); }
      if (e.target.id === 'fixAll') { issues.forEach(apply); save(); renderReview(); toast('طُبّقت الإصلاحات'); out.hidden = true; }
    };
    save(); renderReview();
  } catch (e) { out.innerHTML = `<p class="danger">${esc(e.message)}</p>`; }
  b.disabled = false; b.textContent = 'مراجعة ذكية للأسئلة';
}

/* ================= ٦ الإخراج ================= */
function renderOutput() {
  const vs = $('#outVersion'), cur = vs.value;
  vs.innerHTML = (S.cfg.versions > 1 ? '<option value="all">كل النماذج</option>' : '') + Array.from({ length: S.cfg.versions }, (_, i) => `<option value="${i}">${S.cfg.versions > 1 ? 'النموذج ' + VERSION_NAMES[i] : 'النموذج الوحيد'}</option>`).join('');
  if ([...vs.options].some(o => o.value === cur)) vs.value = cur;
  renderFmt(); renderAns();
  applyFmt($('#paper'));
  $('#paper').innerHTML = renderDocs($('#outDoc').value, outV());
  setTimeout(checkOverflow, 80);
  fitPaper();
}
function fitPaper() {
  const wrap = $('.paper-wrap'), paper = $('#paper'); if (!wrap || !paper) return;
  paper.style.zoom = '';
  const avail = wrap.clientWidth - 16, pageW = 794; // عرض A4 بالبكسل
  if (avail > 0 && avail < pageW) paper.style.zoom = (avail / pageW).toFixed(3);
}
window.addEventListener('resize', () => { if (S.step === '6') fitPaper(); });
function checkOverflow() {
  const w = $('#fmtWarn'); if (!w) return;
  const pg = $('#paper .page.flow'); const brk = pg ? $$('.pbreak', pg) : [];
  if (!pg || !brk.length) { w.hidden = true; return; }
  const mm = pg.getBoundingClientRect().width / 210, limit = 273 * mm; // ارتفاع محتوى A4 تقريبًا
  const top = pg.getBoundingClientRect().top + 12 * mm;
  const marks = [top].concat(brk.map(b => b.getBoundingClientRect().top));
  const bad = [];
  for (let i = 0; i < brk.length; i++) if (marks[i + 1] - marks[i] > limit) bad.push(i + 1);
  w.hidden = !bad.length;
  if (bad.length) w.textContent = `تنبيه: الصفحة ${bad.join(' و')} أطول من ورقة A4، فستنقسم عند الطباعة. قلّل عدد أسئلتها أو مقاس الخط أو اجعل الخيارات أكثر في السطر.`;
}
const ANS_HINTS = {
  none: 'ورقة الأسئلة بلا أي إجابة، للطباعة وتوزيعها على الطلاب. ونموذج الإجابة يخرج منفصلًا.',
  mark: 'الأسئلة بخياراتها، مع تمييز الإجابة الصحيحة. وفي الأنواع الأخرى تُكتب الإجابة: تُملأ الفراغات، وتُرقّم أعمدة الربط والترتيب، وتُكتب الإجابة النموذجية للمقالي.',
  only: 'السؤال ومعه الإجابة الصحيحة وحدها، بلا الخيارات الخاطئة. مناسب لملخص المراجعة والحفظ.'
};
function renderAns() {
  const a = S.cfg.ans = Object.assign({ mode: 'none', style: 'color', explain: false }, S.cfg.ans || {});
  $$('#ansMode button').forEach(b => b.classList.toggle('on', b.dataset.m === a.mode));
  $('#ansHint').textContent = ANS_HINTS[a.mode];
  $('#ansOpts').style.display = a.mode === 'none' ? 'none' : '';
  const st = $('#ansStyle'); if (!st.options.length) st.innerHTML = Object.entries(MARK_STYLES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  st.value = a.style; $('#ansExplain').checked = !!a.explain;
  $('#ansDemo').innerHTML = `${letter(0)}) خيار خاطئ &nbsp; ${mk(letter(1) + ') الإجابة الصحيحة')} &nbsp; ${letter(2)}) خيار خاطئ`;
}
function renderFmt() {
  const f = S.cfg.fmt = Object.assign(defaultFmt(), S.cfg.fmt || {});
  const fs = $('#f_font');
  if (!fs.options.length) fs.innerHTML = FONTS.map(([k, n]) => `<option value="${esc(k)}" style="font-family:'${esc(k)}'">${esc(n)}</option>`).join('');
  fs.value = f.font;
  ['qSize', 'oSize', 'hSize', 'firstPage', 'perPage'].forEach(k => $('#f_' + k).value = f[k] || (k.endsWith('Page') ? '' : f[k]));
  if (!(+f.lineH >= 1 && +f.lineH <= 3)) f.lineH = 1.75; $('#f_lineH').value = String(f.lineH); $('#f_perRow').value = String(f.perRow);
  $('#fmtLetters').value = S.cfg.letters || 'en'; $('#f_firstHeader').value = f.firstHeader || 'full'; $('#f_digits').value = f.digits || 'latin';
  $('#f_runHeader').checked = !!f.runHeader; $('#f_pageNo').checked = !!f.pageNo;
}
const outV = () => { const v = $('#outVersion').value; return v === 'all' ? 'all' : (+v || 0); };
function bindStep6() {
  $('#outVersion').onchange = renderOutput; $('#outDoc').onchange = renderOutput;
  const fmtCard = $('.fmt-card');
  let fmtT = null;
  fmtCard.addEventListener('input', e => {
    const id = e.target.id; if (!id || !id.startsWith('f_')) return;
    const k = id.slice(2), f = S.cfg.fmt;
    if (e.target.type === 'checkbox') f[k] = e.target.checked;
    else if (k === 'lineH') f[k] = clamp(+e.target.value || 1.75, 1, 3);
    else if (['qSize', 'oSize', 'hSize'].includes(k)) f[k] = clamp(+e.target.value || defaultFmt()[k], 6, 30);
    else if (['firstPage', 'perPage'].includes(k)) f[k] = Math.max(0, parseInt(e.target.value) || 0);
    else f[k] = e.target.value;
    save(); clearTimeout(fmtT); fmtT = setTimeout(() => { applyFmt($('#paper')); $('#paper').innerHTML = renderDocs($('#outDoc').value, outV()); setTimeout(checkOverflow, 80); }, 250);
  });
  $('#fmtLetters').onchange = e => { S.cfg.letters = e.target.value; const l = $('#letters'); if (l) l.value = e.target.value; save(); renderOutput(); };
  $('#ansMode').onclick = e => { const m = e.target.dataset.m; if (!m) return; S.cfg.ans.mode = m; save(); renderOutput(); };
  $('#ansStyle').onchange = e => { S.cfg.ans.style = e.target.value; save(); renderOutput(); };
  $('#ansExplain').onchange = e => { S.cfg.ans.explain = e.target.checked; save(); renderOutput(); };
  $('#f_reset').onclick = () => { S.cfg.fmt = defaultFmt(); save(); renderOutput(); };
  $('#printEnvBtn').onclick = () => { applyFmt($('#printArea')); $('#printArea').innerHTML = renderDocs('envelope', outV()); setTimeout(() => window.print(), 150); };
  $('#printBtn').onclick = () => { applyFmt($('#printArea')); $('#printArea').innerHTML = renderDocs($('#outDoc').value, outV()); setTimeout(() => window.print(), 150); };
  window.addEventListener('afterprint', () => $('#printArea').innerHTML = '');
  $('#wordBtn').onclick = () => exportWord($('#outDoc').value, outV());
  $('#bbBtn').onclick = () => S.questions.length ? exportBlackboard() : toast('لا توجد أسئلة');
  $('#moodleBtn').onclick = () => S.questions.length ? exportMoodle() : toast('لا توجد أسئلة');
  $('#jsonBtn').onclick = exportProject;
  $('#jsonIn').onchange = async e => { try { if (S.questions.length || S.doc) await newProject(); await importProject(e.target.files[0]); renderAll(); toast('استُورد المشروع'); goStep(5); } catch (err) { toast(err.message); } };
}

/* ================= البنك ================= */
/* تصفية البنك بالتاريخ/الاختبار والنوع والنص، وحذف المحدد */
function bankFilter() {
  const qs = store.get('qgen.bank', {})[$('#bankCourse').value] || [], tg = $('#bfTag').value, ty = $('#bfType').value, tx = normStem($('#bfText').value);
  let shown = 0;
  $$('#bankList .bank-item').forEach(l => {
    const q = qs[+l.querySelector('input').dataset.i]; if (!q) return;
    const ok = (!tg || (q.usedIn || '-') === tg) && (!ty || q.type === ty) && (!tx || normStem(q.stem).includes(tx));
    l.hidden = !ok; if (ok) shown++;
  });
  const sel = $$('#bankList input:checked').length, cnt = $('#bankCount');
  if (cnt) cnt.textContent = `${nQ(qs.length)}${shown !== qs.length ? ` — الظاهر ${shown}` : ''}${sel ? ` — المحدد ${sel}` : ''}`;
  $('#bankDelSel').disabled = !sel; $('#bankDelSel').textContent = sel ? `حذف المحدد (${sel})` : 'حذف المحدد';
}
function renderBank() {
  const bank = store.get('qgen.bank', {}), keys = Object.keys(bank);
  const sel = $('#bankCourse'), cur = sel.value || courseKey();
  sel.innerHTML = keys.length ? keys.map(k => `<option ${k === cur ? 'selected' : ''}>${esc(k)}</option>`).join('') : '<option value="">البنك فارغ</option>';
  const qs = bank[sel.value] || [];
  const tags = [...new Set(qs.map(q => q.usedIn || ''))], tSel = $('#bfTag'), tv = tSel.value, yv = $('#bfType').value;
  tSel.innerHTML = '<option value="">كل التواريخ والاختبارات</option>' + tags.map(t => `<option value="${esc(t || '-')}">${esc(t || 'بلا علامة (مستورد أو غير مستعمل)')} (${qs.filter(q => (q.usedIn || '') === t).length})</option>`).join('');
  tSel.value = tags.map(t => t || '-').includes(tv) ? tv : '';
  $('#bfType').innerHTML = '<option value="">كل الأنواع</option>' + Object.keys(QTYPES).filter(t => qs.some(q => q.type === t)).map(t => `<option value="${t}">${QTYPES[t].name}</option>`).join(''); $('#bfType').value = qs.some(q => q.type === yv) ? yv : '';
  $('#bankList').innerHTML = qs.length ? `<p class="muted" id="bankCount">${qs.length} سؤالًا</p>` + qs.map((q, i) => `<label class="bank-item"><input type="checkbox" data-i="${i}"><div class="txt"><b>${esc(q.stem)}</b><div class="badges" style="font-family:var(--ui)"><span class="badge t">${QTYPES[q.type].name}</span><span class="badge">${bloomName(q.bloom)}</span><span class="badge d${diffIdx(q.diff) + 1}">${diffName(q.diff)}</span>${q.usedIn ? `<span class="badge">${esc(q.usedIn)}</span>` : ''}</div></div></label>`).join('') : '<div class="card muted">لا أسئلة محفوظة لهذا المقرر. احفظها من خطوة المراجعة.</div>';
  bankFilter();
}
/* ===== الحل التفصيلي ===== */
async function runDetails() {
  if (!S.questions.length) return toast('لا توجد أسئلة.');
  if (S.ai.provider === 'mock') return toast('الحل التفصيلي يحتاج «نسخ ولصق» أو مفتاحًا من الإعدادات.');
  let targets = S.questions.filter(q => !q.detail);
  if (!targets.length) {
    if (!confirm('كل الأسئلة لها حلول تفصيلية. أتريد إعادة توليد الحلول للأسئلة الظاهرة حسب التصفية الحالية؟ ستُستبدل الحلول الحالية.')) return;
    const fu = $('#fUnit').value, ft = $('#fType').value;
    targets = S.questions.filter(q => (!fu || q.unit === fu) && (!ft || q.type === ft));
  }
  const size = S.ai.provider === 'paste' ? 20 : 12;
  const batches = []; for (let i = 0; i < targets.length; i += size) batches.push(targets.slice(i, i + size));
  if (S.ai.provider === 'paste' && batches.length > 1) toast(`سيُطلب الحل على ${batches.length} دفعات، في كل دفعة ${size} سؤالًا حتى لا ينقطع رد المساعد.`, 5000);
  const b = $('#detailsBtn'); b.disabled = true;
  let done = 0;
  try {
    for (let k = 0; k < batches.length; k++) {
      b.textContent = `جارٍ الحل ${k + 1}/${batches.length}...`;
      const items = await aiDetails(batches[k]);
      items.forEach(it => { const q = S.questions.find(x => x.id === it.id); if (q && it.detail) { q.detail = String(it.detail).trim(); q.detailOk = false; done++; } });
      save();
    }
  } catch (e) { toast(e.message, 6000); }
  b.disabled = false; b.textContent = 'توليد الحل التفصيلي';
  if (done) { $('#fDetail').value = 'todo'; toast(`أُضيف ${done} حلًا تفصيليًا. راجع كل حل وعلّم «راجعتُ الحل» قبل إرساله للطلاب.`, 6000); }
  renderReview();
}

/* ===== رابط الطلاب ===== */
let studySrc = 'exam';
function studyQuestions() {
  if ($('#stSource').value === 'exam') return S.questions;
  const bank = store.get('qgen.bank', {}); return bank[$('#stSource').value] || [];
}
function openStudy(from) {
  const bank = store.get('qgen.bank', {});
  const opts = [];
  if (S.questions.length) opts.push(['exam', `الأسئلة الحالية (${S.questions.length})`]);
  Object.keys(bank).forEach(k => opts.push([k, `بنك «${k}» (${bank[k].length})`]));
  if (!opts.length) return toast('لا توجد أسئلة ولا بنك محفوظ بعد.');
  $('#stSource').innerHTML = opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
  if (from === 'bank' && $('#bankCourse').value) $('#stSource').value = $('#bankCourse').value;
  const cn = courseName() || (from === 'bank' ? ($('#bankCourse').value || '').split(' — ')[0] : '');
  $('#stTitle').value = S.cfg.studyTitle && S.cfg.studyTitleFor === cn ? S.cfg.studyTitle : `بنك أسئلة لمذاكرة مادة ${cn || '..........'}`;
  $('#stTeacher').value = S.header.trainer || '';
  $('#stOut').hidden = true; $('#stShort').hidden = true;
  studyStatus(); renderPub();
  $('#studyDlg').hidden = false; document.body.style.overflow = 'hidden';
}
function studyStatus() {
  const qs = studyQuestions(), none = qs.filter(q => !q.detail).length, todo = qs.filter(q => q.detail && !q.detailOk).length;
  const el = $('#stStatus');
  const parts = [];
  if (todo) parts.push(`<b>${todo} حلًا تفصيليًا لم تراجعه بعد.</b> راجعها في مرحلة المراجعة (تصفية «حل لم يُراجَع») قبل الإرسال.`);
  if (none) parts.push(`${none} سؤالًا بلا حل تفصيلي${$('#stSource').value === 'exam' ? '؛ أنشئها بزر «توليد الحل التفصيلي» في المراجعة' : ''}.`);
  el.hidden = !parts.length; el.innerHTML = parts.join('<br>');
}
function studyData() {
  const qs = studyQuestions(), withD = $('#stDetail').checked, withE = $('#stExplain').checked;
  const units = {}; S.units.forEach(u => { if (qs.some(q => q.unit === u.id)) units[u.id] = u.name; });
  const title = $('#stTitle').value.trim() || 'بنك أسئلة للمذاكرة';
  S.cfg.studyTitle = title; S.cfg.studyTitleFor = courseName(); save();
  return {
    v: 1, title, course: [courseName(), courseCode()].filter(Boolean).join(' — '), teacher: $('#stTeacher').value.trim(), note: $('#stNote').value.trim(),
    created: hijriToday(), letters: S.cfg.letters, units,
    q: qs.map(q => {
      const o = { t: q.type, s: q.stem, u: q.unit || undefined };
      if (q.type === 'mcq') { o.o = q.options; o.a = q.answer; }
      else if (q.type === 'tf') o.a = !!q.answer;
      else if (q.type === 'fill') o.as = q.answers;
      else if (q.type === 'match') o.p = q.pairs;
      else if (q.type === 'order') o.i = q.items;
      else o.x = q.answerText;
      if (withD && q.detail) o.d = q.detail;
      if (withE && q.explanation) o.e = q.explanation;
      return o;
    })
  };
}
async function deflateB64(obj) {
  const stream = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function makeStudyLink() {
  if (!('CompressionStream' in window)) { toast('متصفحك قديم لا يدعم إنشاء الرابط المضغوط. استعمل «تنزيل صفحة الطلاب».'); return null; }
  const d = studyData(); if (!d.q.length) { toast('المصدر لا يحوي أسئلة.'); return null; }
  const raw = new TextEncoder().encode(JSON.stringify(d)).length;   // الحجم الأصلي يُرسل لفك الضغط في الجوالات الأقدم
  const url = new URL('study.html', location.href).href + '#n=' + raw + '&d=' + await deflateB64(d);
  $('#stUrl').value = url; $('#stOut').hidden = false;
  const kb = Math.round(url.length / 1024);
  $('#stSize').innerHTML = url.length > 60000 ? `<span class="danger">طول الرابط ${kb} ك.ب: قد تقطعه بعض التطبيقات. الأفضل «تنزيل صفحة الطلاب».</span>` : `طول الرابط ${kb} ك.ب — ${d.q.length} سؤالًا.`;
  return url;
}
async function downloadStudyFile() {
  const d = studyData(); if (!d.q.length) return toast('المصدر لا يحوي أسئلة.');
  let tpl;
  try { tpl = await (await fetch('study.html', { cache: 'no-cache' })).text(); } catch (e) { return toast('تعذّر تجهيز الصفحة. افتح التطبيق من رابطه على الإنترنت.'); }
  const json = JSON.stringify(d).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = tpl.replace('<!--BANK_DATA-->', `<script id="bank-data" type="application/json">${json}</script>`).replace(/<title>[^<]*<\/title>/, `<title>${esc(d.title)}</title>`).replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(d.title)}">`).replace(/<meta property="og:url"[^>]*>\n?/, '').replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc([d.course, d.q.length + ' سؤالًا مع الإجابات والحلول'].filter(Boolean).join(' — '))}">`);
  download('index.html', html, 'text/html;charset=utf-8');
  $('#stShort').hidden = false;
  setTimeout(() => $('#stShort').scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
}
/* ===== الرابط الثابت: البنك محفوظ على خدمة صاحب التطبيق ويتحدث بضغطة ===== */
const DEFAULT_BANK_SERVICE = 'https://restless-block-c77e.kmasskmass.workers.dev';   // خدمة الروابط الثابتة (يمكن تغييرها من config.js)
function bankSvc() { return String((window.QGEN_CONFIG || {}).bankService || DEFAULT_BANK_SERVICE).trim().replace(/\/+$/, ''); }
function pubList() { return store.get('qgen.published', []); }
function pubSaveList(l) { store.set('qgen.published', l); }
function pubSrcKey() { const v = $('#stSource').value; return v === 'exam' ? 'exam:' + (courseName() || '') : 'bank:' + v; }
function pubUrl(id) { return new URL('study.html', location.href).href + '?b=' + id; }
function pubSelected() { const id = $('#stPub').value; return id ? pubList().find(p => p.id === id) : null; }
function fmtTime(ms) { try { return new Date(ms).toLocaleString('ar-SA-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return new Date(ms).toLocaleString(); } }
function renderPub(selectId) {
  const on = !!(window.QGEN_CONFIG || {}).fixedLinks && !!bankSvc();   // الرابط الثابت معطّل افتراضيًا: الخياران رابط مباشر أو صفحة index.html
  $('#stFixed').hidden = !on; $('#stFixedHelp').hidden = !on;
  $('#stLink').classList.toggle('primary', !on);
  if (!on) return;
  const list = pubList(), key = pubSrcKey();
  const sel = selectId !== undefined ? selectId : ((list.find(p => p.src === key) || {}).id || '');
  $('#stPub').innerHTML = '<option value="">＋ رابط جديد</option>' + list.slice().sort((a, b) => b.updated - a.updated)
    .map(p => `<option value="${esc(p.id)}">${esc(p.title)} — ${p.n || 0} سؤالًا (${esc(p.id)})</option>`).join('');
  $('#stPub').value = list.some(p => p.id === sel) ? sel : '';
  showPub();
}
function showPub() {
  const p = pubSelected();
  $('#stPublish').textContent = p ? 'تحديث الرابط الثابت' : 'نشر رابط ثابت';
  $('#stUnpub').hidden = !p; $('#stPubOut').hidden = !p;
  if (p) { $('#stPubUrl').value = pubUrl(p.id); $('#stPubInfo').textContent = `آخر تحديث: ${fmtTime(p.updated)} — ${p.n || 0} سؤالًا.`; }
}
async function svcFetch(path, opt = {}) {
  let res;
  try { res = await fetch(bankSvc() + path, opt); } catch (e) { throw new Error('تعذّر الاتصال بخدمة الروابط. تأكد من الإنترنت ثم أعد المحاولة.'); }
  let body = null; try { body = await res.json(); } catch (e) {}
  if (res.ok) return body || {};
  const msg = {
    401: 'رمز التعديل مفقود.', 403: 'لا تملك صلاحية تعديل هذا الرابط من هذا الجهاز (رمز التعديل غير صحيح).',
    404: 'هذا الرابط لم يعد موجودًا على الخدمة.', 413: 'البنك أكبر من الحد المسموح (نحو 1.5 م.ب). جرّب إلغاء «تضمين الشرح المختصر» أو قسّم البنك إلى رابطين.',
    429: 'بلغت خدمة الروابط حدها اليومي المجاني. حاول بعد منتصف الليل بتوقيت غرينتش (الثالثة فجرًا بتوقيت السعودية).'
  }[res.status] || `خطأ من خدمة الروابط (${res.status})${body && body.message ? ': ' + body.message : ''}.`;
  const err = new Error(msg); err.status = res.status; throw err;
}
async function publishFixed() {
  const d = studyData(); if (!d.q.length) return toast('المصدر لا يحوي أسئلة.');
  const p = pubSelected(), btn = $('#stPublish'), label = btn.textContent;
  btn.disabled = true; btn.textContent = p ? 'جارٍ التحديث…' : 'جارٍ النشر…';
  const body = JSON.stringify(d), headers = { 'Content-Type': 'application/json' };
  try {
    const list = pubList();
    if (p) {
      try {
        const r = await svcFetch('/b/' + p.id, { method: 'PUT', headers: { ...headers, Authorization: 'Bearer ' + p.key }, body });
        Object.assign(list.find(x => x.id === p.id), { title: d.title, n: d.q.length, updated: r.updated || Date.now(), src: pubSrcKey() });
        pubSaveList(list); renderPub(p.id); toast('✓ تحدّث الرابط. يرى الطلاب الأسئلة الجديدة في الرابط نفسه.', 5000);
      } catch (e) {
        if (e.status !== 404) throw e;
        if (!confirm('هذا الرابط حُذف من الخدمة. أأنشر رابطًا جديدًا بدلًا منه؟ (سيتغير الرابط، فأرسل الجديد للطلاب)')) return;
        pubSaveList(list.filter(x => x.id !== p.id)); $('#stPub').value = ''; btn.disabled = false; return publishFixed();
      }
    } else {
      const r = await svcFetch('/b', { method: 'POST', headers, body });
      list.push({ id: r.id, key: r.key, title: d.title, n: d.q.length, src: pubSrcKey(), updated: r.updated || Date.now() });
      pubSaveList(list); renderPub(r.id); toast('✓ نُشر الرابط الثابت. انسخه وأرسله للطلاب.', 5000);
    }
  } catch (e) { toast(e.message, 7000); }
  finally { btn.disabled = false; if (btn.textContent.startsWith('جارٍ')) btn.textContent = label; showPub(); }
}
async function unpublishFixed() {
  const p = pubSelected(); if (!p) return;
  if (!confirm(`حذف الرابط «${p.title}» نهائيًا؟ لن يفتحه الطلاب بعد ذلك، ولا يمكن التراجع.`)) return;
  try { await svcFetch('/b/' + p.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + p.key } }); }
  catch (e) { if (e.status !== 404) return toast(e.message, 7000); }
  pubSaveList(pubList().filter(x => x.id !== p.id)); renderPub(''); toast('حُذف الرابط.');
}
async function copyText(text, btn, done = '✓ نُسخ') {
  try { await navigator.clipboard.writeText(text); } catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  if (btn) { const old = btn.textContent; btn.textContent = done; setTimeout(() => btn.textContent = old, 1800); }
}
async function addPubKey() {
  const raw = $('#stKeyIn').value.trim(), m = raw.match(/^([A-Za-z0-9]{6,16})\.([A-Za-z0-9]{16,64})$/);
  if (!m) return toast('رمز التعديل غير صالح. انسخه كاملًا من الجهاز الآخر.');
  try {
    const d = await svcFetch('/b/' + m[1]);
    const list = pubList().filter(x => x.id !== m[1]);
    list.push({ id: m[1], key: m[2], title: d.title || 'بنك أسئلة', n: (d.q || []).length, src: '', updated: Date.now() });
    pubSaveList(list); $('#stKeyIn').value = ''; renderPub(m[1]);
    toast('أُضيف الرابط. اختر المصدر ثم اضغط «تحديث الرابط الثابت».', 5000);
  } catch (e) { toast(e.message, 6000); }
}

function bindStudy() {
  $('#stSource').onchange = () => { studyStatus(); renderPub(); };
  $('#stPub').onchange = showPub;
  $('#stPublish').onclick = publishFixed;
  $('#stUnpub').onclick = unpublishFixed;
  $('#stPubCopy').onclick = () => copyText($('#stPubUrl').value, $('#stPubCopy'));
  $('#stPubOpen').onclick = () => window.open($('#stPubUrl').value, '_blank');
  $('#stKeyCopy').onclick = () => { const p = pubSelected(); if (!p) return toast('اختر رابطًا منشورًا أولًا.'); copyText(p.id + '.' + p.key, $('#stKeyCopy')); };
  $('#stKeyAdd').onclick = addPubKey;
  $('#stLink').onclick = makeStudyLink;
  $('#stFile').onclick = downloadStudyFile;
  $('#stPreview').onclick = async () => { const u = $('#stUrl').value && !$('#stOut').hidden ? $('#stUrl').value : await makeStudyLink(); if (u) window.open(u, '_blank'); };
  $('#stCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#stUrl').value); } catch (e) { $('#stUrl').select(); document.execCommand('copy'); } $('#stCopy').textContent = '✓ نُسخ'; setTimeout(() => $('#stCopy').textContent = 'نسخ الرابط', 1800); };
  $('#stClose').onclick = () => { $('#studyDlg').hidden = true; document.body.style.overflow = ''; };
}

/* ===== الاختيار العشوائي ===== */
const isUsed = q => !!q.usedIn && !q.usedIn.startsWith(ASSESS.review.title);   // الحفظ من «بنك مراجعة» لا يُعدّ استعمالًا في اختبار
function stratifiedPick(pool, n, mode, mustKeep = [], preferFresh = true) {
  const rnd = Math.random;
  const keep = mustKeep.slice(0, n);
  let rest = pool.filter(q => !keep.includes(q));
  const need = n - keep.length;
  if (need <= 0) return keep;
  // تقديم غير المستعمل: نرتب عشوائيًا ثم نقدّم ما لم يُستعمل
  const order = arr => { const a = shuffle(arr, rnd); return preferFresh ? a.sort((x, y) => (isUsed(x) ? 1 : 0) - (isUsed(y) ? 1 : 0)) : a; };
  if (mode === 'random') return keep.concat(order(rest).slice(0, need));
  // متوازن: طبقات حسب الوحدة والنوع، ثم الصعوبة داخل كل طبقة
  const groups = {};
  rest.forEach(q => { const k = q.unit + '|' + q.type; (groups[k] = groups[k] || []).push(q); });
  const keys = Object.keys(groups);
  const quota = apportion(need, keys.map(k => groups[k].length));
  let picked = [];
  keys.forEach((k, i) => {
    const g = groups[k], want = Math.min(quota[i], g.length);
    const byD = {}; order(g).forEach(q => (byD[q.diff] = byD[q.diff] || []).push(q));
    const dk = Object.keys(byD), dq = apportion(want, dk.map(d => byD[d].length));
    dk.forEach((d, j) => picked.push(...byD[d].slice(0, dq[j])));
  });
  if (picked.length < need) picked = picked.concat(order(rest.filter(q => !picked.includes(q))).slice(0, need - picked.length));
  return keep.concat(picked.slice(0, need));
}
function syncSpecFromQuestions() {
  S.questions.forEach(q => { if (!q.slot || !S.spec.some(s => s.id === q.slot)) q.slot = uid(); });
  S.spec = S.questions.map(q => ({ id: q.slot, unit: q.unit, type: q.type, diff: q.diff, bloom: q.bloom, marks: q.marks }));
}
let pickState = null;
function openPick(source) {
  const bank = store.get('qgen.bank', {});
  const bankAll = source === 'exam' ? [] : (bank[$('#bankCourse').value] || []);
  const pool = source === 'exam' ? S.questions.slice() : bankAll.filter(b => !S.questions.some(q => q.stem === b.stem));
  if (!pool.length && !(source === 'bank' && bankAll.length)) return toast(source === 'exam' ? 'لا توجد أسئلة. ولّدها أولًا.' : 'هذا البنك فارغ.');
  pickState = { source, pool, poolNew: pool, bankAll, result: [] };
  $('#pickTitle').textContent = source === 'exam' ? 'اختيار عشوائي من الأسئلة المولّدة' : 'اختيار عشوائي من بنك الأسئلة';
  const cnt = t => pool.filter(q => q.type === t).length;
  $('#pickInfo').textContent = `المتاح ${pool.length} سؤالًا: ` + Object.keys(QTYPES).filter(t => cnt(t)).map(t => `${QTYPES[t].name} ${cnt(t)}`).join('، ') + '.';
  $('#pickN').max = pool.length;
  $('#pickN').value = Math.min(pool.length, source === 'exam' ? Math.max(1, Math.round(pool.length / 2)) : Math.max(1, examTarget() - S.questions.length) || Math.min(20, pool.length));
  $('#pickLockedLine').hidden = source !== 'exam'; $('#pickSaveLine').hidden = source !== 'exam'; $('#pickReplaceLine').hidden = source === 'exam' || !S.questions.length;
  $('#pickReplace').checked = source === 'bank' && !pool.length && bankAll.length > 0;
  // عدد لكل نوع (اختياري)
  $('#pickTypes').innerHTML = `<details><summary class="muted">تحديد عدد لكل نوع (اختياري)</summary><div class="form-grid">${Object.keys(QTYPES).filter(t => cnt(t)).map(t => `<label>${QTYPES[t].name} (من ${cnt(t)})<input type="number" min="0" max="${cnt(t)}" data-pt="${t}" placeholder="تلقائي"></label>`).join('')}</div><p class="hint">إن حددت أعدادًا للأنواع فمجموعها هو عدد الأسئلة المطلوب.</p></details>`;
  $('#pickDlg').hidden = false; document.body.style.overflow = 'hidden';
  doPick();
}
function doPick() {
  const st = pickState; if (!st) return;
  if (st.source === 'bank') {
    // عند الاستبدال يُسحب من البنك كله، وعند الإضافة مما ليس في الاختبار
    st.pool = $('#pickReplace').checked ? st.bankAll : st.poolNew;
    $('#pickN').max = st.pool.length;
    const cnt = t => st.pool.filter(q => q.type === t).length;
    $('#pickInfo').textContent = `المتاح ${st.pool.length} سؤالًا${$('#pickReplace').checked ? ' (البنك كله)' : ' غير موجود في الاختبار الحالي'}: ` + Object.keys(QTYPES).filter(t => cnt(t)).map(t => `${QTYPES[t].name} ${cnt(t)}`).join('، ') + '.';
    if (!st.pool.length) { st.result = []; $('#pickPreview').innerHTML = '<b>لا أسئلة متاحة.</b> فعّل «استبدل أسئلة الاختبار الحالية» للسحب من البنك كله.'; return; }
  }
  const typeN = {}; let typed = 0;
  $$('#pickTypes [data-pt]').forEach(i => { const v = parseInt(i.value); if (!isNaN(v) && i.value !== '') { typeN[i.dataset.pt] = clamp(v, 0, +i.max); typed += typeN[i.dataset.pt]; } });
  const mode = $('#pickMode').value, fresh = $('#pickFresh').checked;
  const keep = st.source === 'exam' && $('#pickLocked').checked ? st.pool.filter(q => q.locked) : [];
  let res;
  if (typed) {
    res = [];
    Object.entries(typeN).forEach(([t, k]) => { const sub = st.pool.filter(q => q.type === t); res.push(...stratifiedPick(sub, k, mode, keep.filter(q => q.type === t), fresh)); });
    $('#pickN').value = res.length;
  } else {
    const n = clamp(parseInt($('#pickN').value) || 1, 1, st.pool.length);
    res = stratifiedPick(st.pool, n, mode, keep, fresh);
  }
  st.result = res;
  const c = f => res.filter(f).length;
  const unitsTxt = S.units.filter(u => c(q => q.unit === u.id)).map(u => `${u.name.slice(0, 24)} ${c(q => q.unit === u.id)}`).join('، ');
  $('#pickPreview').innerHTML = `<b>المختار ${res.length} سؤالًا</b><br>الأنواع: ${Object.keys(QTYPES).filter(t => c(q => q.type === t)).map(t => `${QTYPES[t].name} ${c(q => q.type === t)}`).join('، ')}<br>الصعوبة: ${DIFF.map(d => `${d.n} ${c(q => q.diff === d.k)}`).join('، ')}${unitsTxt ? '<br>الوحدات: ' + esc(unitsTxt) : ''}`;
}
function closePick() { $('#pickDlg').hidden = true; document.body.style.overflow = ''; pickState = null; }
function applyPick() {
  const st = pickState; if (!st || !st.result.length) return;
  if (st.source === 'exam') {
    const rest = S.questions.filter(q => !st.result.includes(q));
    if ($('#pickSaveRest').checked && rest.length) {
      bankUpsert(courseKey(), rest);
    }
    const order = new Map(S.questions.map((q, i) => [q, i]));
    S.questions = st.result.slice().sort((a, b) => order.get(a) - order.get(b)); S.cfg.target = S.questions.length;
  } else {
    const u = selectedUnits()[0];
    const add = st.result.map(q => Object.assign({}, q, { id: uid(), slot: null, unit: S.units.some(x => x.id === q.unit) ? q.unit : (u ? u.id : ''), locked: false, flag: undefined }));
    S.questions = $('#pickReplace').checked ? add : S.questions.concat(add);
  }
  assignMarks(S.questions); syncSpecFromQuestions(); save();
  const n = st.result.length; closePick();
  toast(`اعتُمد ${n} سؤالًا، وأُعيد توزيع الدرجات على ${S.cfg.totalMarks} درجة.`);
  goStep(5);
}


/* ===== تجهيز اختبار من البنك، وإكمال العدد، والأسئلة ذات الأرقام ===== */
let efb = null;
const EFB_TYPES = ['quiz', 'mid1', 'mid2', 'final', 'alt', 'practical'];
const NUM_RE = /[0-9٠-٩۰-۹]/;
function qAllText(q) { return [q.stem, ...(q.options || []), ...(q.answers || []), ...(q.items || []), ...(q.pairs || []).flatMap(p => [p.a, p.b]), q.answerText || ''].join(' '); }
const wordsOf = t => String(t || '').trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
/* قيد طول خيارات الاختيار من متعدد عند السحب من البنك */
function optLenOk(q, k) {
  if (q.type !== 'mcq' || !k) return true;
  const w = (q.options || []).map(wordsOf), mx = Math.max(0, ...w), mn = Math.min(...w);
  return k === 'one' ? mx <= 1 : k === 'short' ? mx <= 2 : k === 'medium' ? mx <= 5 : k === 'text' ? mn >= 4 : true;
}
const hasNum = q => q.type === 'calc' || NUM_RE.test(qAllText(q));
function keyOfProject(d) {
  const saveH = S.header, saveD = S.doc; S.header = Object.assign(defaultHeader(), d.header || {}); S.doc = d.doc;
  const k = courseKey(); S.header = saveH; S.doc = saveD; return k;
}
function projectOfCourse(key) {          // أقرب لسان لمقرر البنك (لأخذ الوحدات والترويسة)
  if (courseKey() === key) return { header: S.header, cfg: S.cfg, units: S.units, doc: S.doc, cur: true };
  for (const p of projList()) { const d = store.get(projKey(p.id), null); if (d && keyOfProject(d) === key) return d; }
  return null;
}
function finalStemsOf(key) {             // أسئلة النهائي: من ألسنة المقرر نفسه ومن علامات «استُعمل في» بالبنك
  const st = new Set();
  projList().forEach(p => {
    const d = p.id === PID ? { header: S.header, doc: S.doc, cfg: S.cfg, questions: S.questions } : store.get(projKey(p.id), null);
    if (d && d.cfg && d.cfg.assess === 'final' && keyOfProject(d) === key) (d.questions || []).forEach(q => st.add(q.stem));
  });
  (store.get('qgen.bank', {})[key] || []).forEach(q => { if (q.usedIn && q.usedIn.startsWith(ASSESS.final.title) && !q.usedIn.startsWith(ASSESS.alt.title)) st.add(q.stem); });
  return st;
}
function nQ(n) { return n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n <= 10 ? n + ' أسئلة' : n + ' سؤالًا'; }
function bankKeys() { const b = store.get('qgen.bank', {}); return Object.keys(b).filter(k => (b[k] || []).length); }
/* ctx: 'new' اختبار جديد في لسان جديد، 'fill' إكمال عدد الاختبار المفتوح */
function openEfb(ctx = 'new', o = {}) {
  const keys = bankKeys();
  if (!keys.length) return toast('بنك الأسئلة فارغ. احفظ الأسئلة في البنك أولًا من مرحلة المراجعة.');
  let key = o.key || (ctx === 'new' ? ($('#bankCourse').value || courseKey()) : courseKey());
  if (o.other) key = keys.find(k => k !== courseKey()) || key;
  if (!keys.includes(key)) key = keys.includes(courseKey()) ? courseKey() : keys[0];
  const missing = Math.max(1, examTarget() - S.questions.length);
  efb = { ctx, key, mode: o.mode || 'balanced', result: [], missing,
    type: ctx === 'fill' ? S.cfg.assess : (EFB_TYPES.includes(S.cfg.assess) ? (S.cfg.assess === 'final' ? 'alt' : S.cfg.assess) : 'final') };
  $('#efbTitle').textContent = ctx === 'fill' ? 'إكمال عدد الأسئلة من البنك' : 'تجهيز اختبار من بنك الأسئلة';
  $('#efbTypeSec').hidden = ctx === 'fill';
  $('#efbSrcSec').hidden = ctx !== 'fill';
  $('#efbMarksL').hidden = ctx === 'fill'; $('#efbMarks2L').hidden = ctx === 'fill';
  $('#efbOk').textContent = ctx === 'fill' ? 'إضافة إلى الاختبار' : 'إنشاء الاختبار في لسان جديد';
  const bank = store.get('qgen.bank', {});
  $('#efbSrc').innerHTML = keys.map(k => `<option value="${esc(k)}">${esc(k)}${k === courseKey() ? ' (هذا المقرر)' : ' (بنك سابق)'} — ${bank[k].length} سؤالًا</option>`).join('');
  $('#efbNoNum').checked = !!S.cfg.noNumbers; $('#efbOptLen').value = ''; $('#efbOptLenInfo').textContent = '';
  $('#efbType').innerHTML = EFB_TYPES.map(k => `<button data-k="${k}">${ASSESS[k].n}</button>`).join('');
  efbLoad(key);
  setEfbMode(efb.mode);
  $('#efbDlg').hidden = false; document.body.style.overflow = 'hidden';
  if (o.other) setTimeout(() => $('#efbSrc').focus(), 50);
}
function openExamFromBank() { openEfb('new'); }
function efbLoad(key) {
  efb.key = key; $('#efbSrc').value = key;
  const inExam = efb.ctx === 'fill' ? new Set(S.questions.map(q => q.stem)) : new Set();
  efb.all = (store.get('qgen.bank', {})[key] || []).filter(q => !inExam.has(q.stem));
  efb.src = projectOfCourse(key);
  const num = efb.all.filter(hasNum).length;
  const dup = bankDuplicates(key).size;
  $('#efbInfo').innerHTML = `المقرر: <b>${esc(key)}</b> — المتاح ${nQ(efb.all.length)}${efb.ctx === 'fill' ? ` (بعد استبعاد ما في الاختبار)، والناقص <b>${efb.missing}</b>` : ''}.` + (dup ? `<br><span class="danger">⚠️ منها ${nQ(dup)} مكررة (السؤال نفسه محفوظ أكثر من مرة).</span> <button type="button" class="link" id="efbDedupe">احذف المكرر الآن</button>` : '');
  $('#efbNumInfo').innerHTML = num ? `⚠️ في هذا البنك ${nQ(num)} فيها أرقام أو مسائل حسابية.` : 'لا توجد في هذا البنك أسئلة فيها أرقام.';
  $('#efbNumRow').hidden = !num;
  $('#efbFType').innerHTML = '<option value="">كل الأنواع</option>' + Object.keys(QTYPES).filter(t => efb.all.some(q => q.type === t)).map(t => `<option value="${t}">${QTYPES[t].name}</option>`).join('');
  $('#efbFNum').value = '';
  $('#efbList').innerHTML = efb.all.map((q, i) => `<label class="bank-item" data-t="${q.type}" data-num="${hasNum(q) ? 1 : 0}"><input type="checkbox" data-i="${i}"><div class="txt"><b>${esc(q.stem)}</b><div class="badges" style="font-family:var(--ui)"><span class="badge t">${QTYPES[q.type].name}</span><span class="badge d${diffIdx(q.diff) + 1}">${diffName(q.diff)}</span>${hasNum(q) ? '<span class="badge d3">فيه أرقام</span>' : ''}${q.usedIn ? `<span class="badge">${esc(q.usedIn)}</span>` : ''}</div></div></label>`).join('') || '<p class="muted">لا أسئلة متاحة في هذا البنك.</p>';
  setEfbType(efb.type);
}
function efbExcluded() {                 // أسئلة لا تُختار: النهائي عند البديل، وذات الأرقام عند طلب ذلك
  const fin = efb.type === 'alt' ? finalStemsOf(efb.key) : new Set(), noNum = $('#efbNoNum').checked, ol = $('#efbOptLen').value;
  return q => fin.has(q.stem) || (noNum && hasNum(q)) || !optLenOk(q, ol);
}
function efbPool() { const ex = efbExcluded(); return efb.all.filter(q => !ex(q)); }
function efbRefreshList() {
  const ex = efbExcluded(), ft = $('#efbFType').value, fn = $('#efbFNum').value;
  $$('#efbList .bank-item').forEach(l => {
    const inp = l.querySelector('input'), q = efb.all[+inp.dataset.i], off = ex(q);
    inp.disabled = off; if (off) inp.checked = false; l.style.opacity = off ? .45 : '';
    l.hidden = (!!ft && l.dataset.t !== ft) || (fn === 'no' && l.dataset.num === '1') || (fn === 'only' && l.dataset.num !== '1');
  });
}
function setEfbType(k) {
  efb.type = k;
  $$('#efbType button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  const a = ASSESS[k] || ASSESS.final; $('#efbMarks').value = a.marks; $('#efbMarks2').value = a.marks;
  const pool = efbPool(), n = $('#efbAltNote');
  if (k === 'alt') { const ex = finalStemsOf(efb.key); const c = efb.all.filter(q => ex.has(q.stem)).length; n.hidden = false; n.innerHTML = c ? `استُبعد ${c} سؤالًا ظهرت في الاختبار النهائي، فلا يتكرر في البديل سؤال من النهائي.` : 'لم أجد اختبارًا نهائيًا سابقًا لهذا المقرر في الألسنة أو البنك، فالسحب من البنك كله. جهّز النهائي أولًا ليُستبعد من البديل.'; }
  else n.hidden = true;
  const cnt = t => pool.filter(q => q.type === t).length;
  $('#efbTypes').innerHTML = `<details><summary class="muted">تحديد عدد لكل نوع (اختياري)</summary><div class="form-grid">${Object.keys(QTYPES).filter(t => cnt(t)).map(t => `<label>${QTYPES[t].name} (من ${cnt(t)})<input type="number" min="0" max="${cnt(t)}" data-et="${t}" placeholder="تلقائي"></label>`).join('')}</div><p class="hint">إن حددت أعدادًا للأنواع فمجموعها هو عدد الأسئلة.</p></details>`;
  $('#efbN').max = pool.length;
  const want = efb.ctx === 'fill' ? efb.missing : ({ quiz: 10, mid1: 20, mid2: 20, final: 40, alt: 40, practical: 10 }[k] || 20);
  $('#efbN').value = Math.max(0, Math.min(pool.length, want));
  efbRefreshList(); efbDraw();
}
function setEfbMode(m) {
  efb.mode = m;
  $$('#efbMode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  $('#efbAuto').hidden = m === 'manual'; $('#efbManual').hidden = m !== 'manual'; $('#efbAgain').hidden = m === 'manual';
  $('#efbModeHint').textContent = { balanced: 'يسحب عشوائيًا مع المحافظة على نسب الوحدات والأنواع والصعوبة كما في البنك.', random: 'يسحب عشوائيًا بلا مراعاة للنسب.', manual: 'حدد الأسئلة التي تريدها من القائمة. ويمكنك عزل الأسئلة ذات الأرقام لتختار منها أو تتجنبها.' }[m];
  efbDraw();
}
function efbDraw() {
  let res;
  if (efb.mode === 'manual') res = $$('#efbList input:checked').map(c => efb.all[+c.dataset.i]);
  else {
    const pool = efbPool(); if (!pool.length) { efb.result = []; $('#efbPreview').innerHTML = '<b>لا أسئلة متاحة بهذه الشروط.</b>'; return; }
    const typeN = {}; let typed = 0;
    $$('#efbTypes [data-et]').forEach(i => { const v = parseInt(i.value); if (i.value !== '' && !isNaN(v)) { typeN[i.dataset.et] = clamp(v, 0, +i.max); typed += typeN[i.dataset.et]; } });
    const fresh = $('#efbFresh').checked;
    if (typed) { res = []; Object.entries(typeN).forEach(([t, k]) => res.push(...stratifiedPick(pool.filter(q => q.type === t), k, efb.mode, [], fresh))); $('#efbN').value = res.length; }
    else res = stratifiedPick(pool, clamp(parseInt($('#efbN').value) || 1, 1, pool.length), efb.mode, [], fresh);
  }
  efb.result = res;
  const c = f => res.filter(f).length;
  const what = efb.ctx === 'fill' ? `لإكمال الاختبار (الناقص ${efb.missing})` : `لـ«${esc(ASSESS[efb.type].title)}»`;
  $('#efbPreview').innerHTML = res.length ? `<b>المختار ${res.length} سؤالًا</b> ${what}<br>الأنواع: ${Object.keys(QTYPES).filter(t => c(q => q.type === t)).map(t => `${QTYPES[t].name} ${c(q => q.type === t)}`).join('، ')}<br>الصعوبة: ${DIFF.map(d => `${d.n} ${c(q => q.diff === d.k)}`).join('، ')}${c(hasNum) ? `<br><span class="danger">منها ${c(hasNum)} فيها أرقام.</span>` : ''}${c(isUsed) ? `<br>منها ${c(isUsed)} استُعملت في اختبار سابق.` : ''}` : (efb.mode === 'manual' ? 'لم تحدد أسئلة بعد.' : '');
}
function closeEfb() { $('#efbDlg').hidden = true; document.body.style.overflow = ''; efb = null; }
function markBankUsed(key, qs, title) {
  const bank = store.get('qgen.bank', {}), stems = new Set(qs.map(q => q.stem)), tag = title + ' ' + hijriToday();
  (bank[key] || []).forEach(q => { if (stems.has(q.stem)) q.usedIn = tag; }); store.set('qgen.bank', bank);
}
function fromBankCopy(q) {
  return Object.assign({}, q, { id: uid(), slot: null, locked: true, unit: S.units.some(u => u.id === q.unit) ? q.unit : (S.units.find(u => u.name === q.unitName) || S.units[0] || { id: q.unit }).id });
}
async function createExamFromBank() {
  const res = efb.result; if (!res.length) return toast('لا أسئلة مختارة.');
  if (efb.ctx === 'fill') {
    S.questions.push(...res.map(fromBankCopy));
    assignMarks(S.questions); markBankUsed(efb.key, res, ASSESS[S.cfg.assess].title);
    const n = res.length; closeEfb(); save(); renderReview(); renderProjTabs();
    return toast(`أُضيف ${n} سؤالًا من البنك، ووُزّعت الدرجات من جديد.`, 4000);
  }
  const k = efb.type, a = ASSESS[k], src = efb.src || {};
  const marks = Math.max(0, +(efb.mode === 'manual' ? $('#efbMarks2').value : $('#efbMarks').value) || 0);
  saveState();
  const header = JSON.parse(JSON.stringify(src.header || S.header));
  if (!src.header) (header.meta || []).forEach(m => { if (/المقرر|المادة/.test(m[0]) && !/رمز/.test(m[0]) && !/\{/.test(m[1])) m[1] = efb.key.split(' — ')[0]; });
  const cfg = Object.assign(defaultCfg(), JSON.parse(JSON.stringify(src.cfg || S.cfg)), { assess: k, totalMarks: marks, time: a.time, bloom: a.bloom.slice(), diff: a.diff.slice(), totalQ: res.length, target: res.length, noNumbers: $('#efbNoNum').checked });
  const units = JSON.parse(JSON.stringify(src.units || []));
  const qs = res.map(q => Object.assign({}, q, { id: uid(), slot: null, locked: true, unit: units.some(u => u.id === q.unit) ? q.unit : (units[0] ? units[0].id : q.unit) }));
  const doc = src.doc ? Object.assign({}, src.doc) : null;
  const id = newPid(), list = projList(), name = `${efb.key.split(' — ')[0]} - ${a.n}`;
  list.push({ id, name, custom: name, n: qs.length, created: Date.now(), updated: Date.now() }); store.set('qgen.projects', list);
  store.set(projKey(id), { doc, units, spec: [], questions: qs, cfg, header });
  markBankUsed(efb.key, res, a.title);
  closeEfb();
  PID = id; store.set('qgen.active', id); loadState(); S.docBytes = null;
  assignMarks(S.questions); saveState();
  renderAll(); renderProjTabs(); goStep(5);
  toast(`جُهّز «${a.title}» من ${qs.length} سؤالًا في لسان جديد. راجعه ثم انتقل إلى الإخراج.`, 5000);
}
/* بديل لسؤال واحد من البنك: النوع نفسه، والوحدة والصعوبة نفسها إن أمكن */
function bankAltFor(q) {
  const inExam = new Set(S.questions.map(x => x.stem)), fin = S.cfg.assess === 'alt' ? finalStemsOf(courseKey()) : new Set();
  const noNum = !!S.cfg.noNumbers, bank = store.get('qgen.bank', {});
  const keys = [courseKey()].concat(bankKeys().filter(k => k !== courseKey()));
  for (const k of keys) {
    const c = (bank[k] || []).filter(x => x.type === q.type && !inExam.has(x.stem) && !fin.has(x.stem) && !(noNum && hasNum(x)));
    if (!c.length) continue;
    const score = x => (x.unit === q.unit ? 2 : 0) + (x.diff === q.diff ? 1 : 0) + (isUsed(x) ? -3 : 0) + Math.random();
    return { key: k, q: c.sort((a, b) => score(b) - score(a))[0] };
  }
  return null;
}
/* إكمال العدد بتوليد جديد بالذكاء الاصطناعي */
async function genExtra(n) {
  if (!S.doc) return toast('للتوليد الجديد ارفع المنهج في المرحلة ١ أولًا، أو أكمل العدد من البنك.', 6000);
  const units = selectedUnits().length ? selectedUnits() : S.units;
  if (!units.length) return toast('حدد وحدات المنهج في المرحلة ١ أولًا.');
  const src = S.questions.length ? S.questions : [{ type: 'mcq', bloom: 'understand', diff: 'medium', marks: 1 }];
  const slots = Array.from({ length: n }, (_, i) => { const m = src[(i * 7) % src.length], u = units[i % units.length]; return { id: uid(), unit: u.id, type: S.cfg.noNumbers && m.type === 'calc' ? 'mcq' : m.type, bloom: m.bloom, diff: m.diff, marks: m.marks }; });
  const avoid = S.questions.map(q => q.stem).concat(S.cfg.avoidBank ? (store.get('qgen.bank', {})[courseKey()] || []).map(q => q.stem) : []);
  toast(S.ai.provider === 'paste' ? `جهّز المساعد: ${n} سؤالًا جديدًا. اتبع نافذة النسخ واللصق.` : `جارٍ توليد ${n} سؤالًا...`, 4000);
  try {
    let raws;
    if (S.ai.provider === 'mock') raws = mockQuestions(units, slots);
    else raws = (await aiGenerateBatch(units.length > 1 ? 'الوحدات المختارة' : units[0].name, units, slots, avoid)).questions;
    let added = 0;
    slots.forEach((sl, k) => { const raw = raws.find(r => r.slot === sl.id) || raws[k]; if (!raw) return; const q = normalizeQuestion(raw, sl); q.slot = null; S.questions.push(q); added++; });
    assignMarks(S.questions); save(); renderReview(); renderProjTabs();
    toast(`أُضيف ${added} سؤالًا جديدًا.`);
  } catch (e) { toast(e.message, 6000); }
}
function bindExamFromBank() {
  $('#efbBtn').onclick = openExamFromBank;
  $('#efbType').onclick = e => { const b = e.target.closest('[data-k]'); if (b) setEfbType(b.dataset.k); };
  $('#efbMode').onclick = e => { const b = e.target.closest('[data-m]'); if (b) setEfbMode(b.dataset.m); };
  $('#efbSrc').onchange = () => efbLoad($('#efbSrc').value);
  $('#efbInfo').addEventListener('click', e => { if (e.target.id !== 'efbDedupe') return; const n = dedupeBank(efb.key); renderBank(); efbLoad(efb.key); toast(`حُذف ${nQ(n)} مكررة.`); });
  $('#efbNoNum').onchange = () => setEfbType(efb.type);
  $('#efbOptLen').onchange = () => { const k = $('#efbOptLen').value, c = efb.all.filter(q => q.type === 'mcq' && !optLenOk(q, k)).length; $('#efbOptLenInfo').textContent = k && c ? `استُبعد ${nQ(c)} من الاختيار من متعدد لا تطابق خياراتها هذا الطول.` : ''; setEfbType(efb.type); };
  $('#efbN').oninput = efbDraw; $('#efbFresh').onchange = efbDraw; $('#efbTypes').oninput = efbDraw;
  $('#efbList').onchange = efbDraw;
  $('#efbFType').onchange = efbRefreshList; $('#efbFNum').onchange = efbRefreshList;
  $('#efbAll').onclick = () => { $$('#efbList .bank-item').forEach(l => { const i = l.querySelector('input'); if (!l.hidden && !i.disabled) i.checked = true; }); efbDraw(); };
  $('#efbNone').onclick = () => { $$('#efbList input').forEach(i => i.checked = false); efbDraw(); };
  $('#efbAgain').onclick = efbDraw; $('#efbCancel').onclick = closeEfb; $('#efbOk').onclick = createExamFromBank;
  $('#efbDlg').addEventListener('click', e => { if (e.target === $('#efbDlg')) closeEfb(); });
}
/* ===== نافذة استيراد الأسئلة ===== */
let imp = null;
function impNeed(q) { return (['mcq', 'tf'].includes(q.type) && q.answer == null) || (q.type === 'fill' && !(q.answers || []).filter(Boolean).length); }
function impRender() {
  const f = $('#impFilter').value;
  $('#impList').innerHTML = imp.qs.map((q, i) => {
    const need = impNeed(q);
    if ((f === 'need' && !need) || (f === 'ai' && !q.ai)) return '';
    let body = '';
    if (q.type === 'mcq') body = q.options.map((o, k) => `<label class="imp-opt ${q.answer === k ? 'ok' : ''}"><input type="radio" name="ia${i}" data-a="${k}" ${q.answer === k ? 'checked' : ''}> ${'abcdefgh'[k]}) ${esc(o)}</label>`).join('');
    else if (q.type === 'tf') body = `<label class="imp-opt ${q.answer === true ? 'ok' : ''}"><input type="radio" name="ia${i}" data-tf="1" ${q.answer === true ? 'checked' : ''}> صح</label><label class="imp-opt ${q.answer === false ? 'ok' : ''}"><input type="radio" name="ia${i}" data-tf="0" ${q.answer === false ? 'checked' : ''}> خطأ</label>`;
    else if (q.type === 'fill') body = `<label class="imp-txt">الإجابة: <input data-fa value="${esc((q.answers || []).join('، '))}" placeholder="اكتب الإجابة (وافصل بين إجابات الفراغات بفاصلة)"></label>`;
    else if (q.type === 'match') body = `<div class="muted">${(q.pairs || []).map(p => esc(p.a + ' ↔ ' + p.b)).join(' | ')}</div>`;
    else body = `<label class="imp-txt">الإجابة النموذجية: <input data-sa value="${esc(q.answerText || '')}" placeholder="اختيارية"></label>`;
    return `<div class="imp-q ${need ? 'need' : ''}" data-i="${i}"><label class="check"><input type="checkbox" data-inc ${q.inc ? 'checked' : ''} ${need ? 'disabled' : ''}> <b>${i + 1}.</b> ${esc(q.stem)}</label>
      <div class="badges" style="font-family:var(--ui)"><span class="badge t">${QTYPES[q.type].name}</span>${need ? '<span class="badge d3">حدد الإجابة الصحيحة</span>' : q.src ? `<span class="badge${q.ai ? ' d2' : ''}">الإجابة من: ${esc(q.src)}</span>` : ''}${hasNum(q) ? '<span class="badge">فيه أرقام</span>' : ''}</div>
      <div class="imp-body">${body}</div></div>`;
  }).join('') || '<p class="muted">لا أسئلة تحتاج تحديد الإجابة. 👍</p>';
  impSummary();
}
function impSummary() {
  const qs = imp.qs, c = f => qs.filter(f).length, need = c(impNeed), inc = c(q => q.inc && !impNeed(q));
  $('#impSum').innerHTML = `قُرئ <b>${nQ(qs.length)}</b>: ${Object.keys(QTYPES).filter(t => c(q => q.type === t)).map(t => `${QTYPES[t].name} ${c(q => q.type === t)}`).join('، ')}.` +
    (need ? `<br><span class="danger">${nQ(need)} ${need === 1 ? 'لم تُعرف إجابته' : 'لم تُعرف إجاباتها'}: حددها في القائمة، أو اضغط «اقترح الإجابات بالمساعد» ثم راجعها.</span>` : '<br>عُرفت إجابات كل الأسئلة.') + (c(q => q.ai && !impNeed(q)) ? `<br><span style="color:#8a5a00">${nQ(c(q => q.ai && !impNeed(q)))} إجاباتها من اقتراح المساعد: راجعها (اختر «إجابات المساعد» من التصفية).</span>` : '') +
    `<br>سيُضاف <b>${nQ(inc)}</b> إلى البنك.`;
  $('#impOk').disabled = !inc; $('#impOk').textContent = inc ? `إضافة ${nQ(inc)} إلى البنك` : 'إضافة إلى البنك';
}
function impDest() { return $('#impDestOld').checked ? $('#impCourseSel').value : ($('#impCourse').value || '').trim(); }
function impDestHint() {
  const k = impDest(), b = store.get('qgen.bank', {}), n = (b[k] || []).length;
  $('#impDestHint').textContent = !k ? 'اكتب اسم البنك الجديد.' : n ? `تُضاف إلى بنك «${k}» الذي فيه ${nQ(n)}، والأسئلة الموجودة فيه من قبل تُحدَّث ولا تتكرر.` : `يُنشأ بنك جديد مستقل باسم «${k}».`;
}
/* حفظ الاختبار في البنك: بنك المقرر، أو بنك آخر، أو بنك جديد مستقل */
function sbDest() { return $('#sbCourse').checked ? courseKey() : $('#sbOld').checked ? $('#sbOldSel').value : ($('#sbNewName').value || '').trim(); }
function sbHint() {
  const k = sbDest(), n = (store.get('qgen.bank', {})[k] || []).length;
  $('#sbHint').textContent = !k ? 'اكتب اسم البنك الجديد.' : n ? `تُضاف إلى «${k}» الذي فيه ${nQ(n)}، والأسئلة الموجودة فيه من قبل تُحدَّث ولا تتكرر.` : `يُنشأ بنك جديد مستقل باسم «${k}» فيه أسئلة هذا الاختبار وحدها.`;
}
function openSaveBank() {
  if (!S.questions.length) return toast('لا أسئلة لحفظها.');
  const bank = store.get('qgen.bank', {}), ck = courseKey(), others = bankKeys().filter(k => k !== ck);
  $('#sbInfo').textContent = `${nQ(S.questions.length)} من «${ASSESS[S.cfg.assess].title}». يُكتب على كل سؤال اسم الاختبار وتاريخ اليوم، فتعرفه في البنك وتصفّيه به.`;
  $('#sbCourseLbl').textContent = `بنك المقرر «${ck}» (${nQ((bank[ck] || []).length)}) — تُجمع مع أسئلته السابقة`;
  $('#sbOldSel').innerHTML = others.map(k => `<option value="${esc(k)}">${esc(k)} (${nQ(bank[k].length)})</option>`).join('');
  $('#sbOld').disabled = $('#sbOldSel').disabled = !others.length;
  $('#sbNewName').value = `${courseName() || ck} — ${ASSESS[S.cfg.assess].n} ${hijriToday()}`.replace(/[\u200e\u200f]/g, '');
  $('#sbCourse').checked = true; sbHint();
  $('#sbDlg').hidden = false; document.body.style.overflow = 'hidden';
}
function openImport() {
  imp = null; $('#impFile').value = ''; $('#impBody').hidden = true; $('#impName').textContent = ''; $('#impOk').disabled = true; $('#impOk').textContent = 'إضافة إلى البنك';
  $('#impDlg').hidden = false; document.body.style.overflow = 'hidden';
}
function closeImport() { $('#impDlg').hidden = true; document.body.style.overflow = ''; imp = null; }
function bindImport() {
  $('#impBtn').onclick = openImport;
  $('#impCancel').onclick = closeImport;
  $('#impTpl').onclick = async () => { try { await downloadXlsxTemplate(); } catch (e) { toast(e.message, 6000); } };
  $('#impFile').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    $('#impName').textContent = file.name;
    if (/\.json$/i.test(file.name)) { closeImport(); const dt = new DataTransfer(); dt.items.add(file); $('#bankImport').files = dt.files; $('#bankImport').dispatchEvent(new Event('change')); return; }
    $('#impSum').textContent = 'جارٍ القراءة...'; $('#impBody').hidden = false; $('#impList').innerHTML = ''; $('#impNotes').innerHTML = '';
    try {
      const r = await importQuestionsFromFile(file);
      impShow(r, file.name);
    } catch (err) { $('#impSum').innerHTML = `<span class="danger">${esc(err.message)}</span>`; }
  };
  $('#impUrlBtn').onclick = async () => {
    const url = $('#impUrl').value; $('#impName').textContent = '';
    $('#impSum').textContent = 'جارٍ جلب الأسئلة من الرابط...'; $('#impBody').hidden = false; $('#impList').innerHTML = ''; $('#impNotes').innerHTML = '';
    try {
      const d = await studyDataFromUrl(url), qs = studyDataToQs(d);
      if (!qs.length) throw new Error('لا أسئلة في هذه الصفحة.');
      qs.forEach(q => q.category = d.course || d.title);
      impShow({ qs, notes: [`من صفحة «${d.title || 'بنك أسئلة'}»${d.created ? ' — أُنشئت ' + d.created : ''}. تُستورد الأسئلة بإجاباتها وحلولها التفصيلية.`] }, url);
    } catch (err) { $('#impSum').innerHTML = `<span class="danger">${esc(err.message)}</span>`; }
  };
  function impShow(r, name) {
    {
      imp = { qs: r.qs.map(q => Object.assign(q, { inc: !impNeed(q) })), file: name };
      const keys = bankKeys(), cat = (r.qs.find(q => q.category) || {}).category, bank = store.get('qgen.bank', {});
      const sug = cat || (courseName() ? courseKey() : String(name).split('/').pop().replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').trim());
      $('#impCourseSel').innerHTML = keys.map(k => `<option value="${esc(k)}">${esc(k)} (${nQ(bank[k].length)})</option>`).join('');
      $('#impDestOld').disabled = !keys.length; $('#impCourseSel').disabled = !keys.length;
      const same = keys.find(k => k === sug) || keys.find(k => normStem(k) === normStem(sug));
      if (same) { $('#impDestOld').checked = true; $('#impCourseSel').value = same; $('#impCourse').value = ''; }
      else { $('#impDestNew').checked = true; $('#impCourse').value = sug; if (keys.includes(courseKey())) $('#impCourseSel').value = courseKey(); }
      impDestHint();
      $('#impNotes').innerHTML = r.notes.map(n => `<p class="hint" style="background:#fff8e1;padding:.4rem .6rem;border-radius:8px;margin:.3rem 0">⚠️ ${esc(n)}</p>`).join('');
      $('#impFilter').value = r.qs.some(impNeed) ? 'need' : ''; impRender();
    }
  }
  $('#impFilter').onchange = impRender;
  ['#impDestOld', '#impDestNew', '#impCourseSel'].forEach(id => $(id).addEventListener('change', impDestHint));
  $('#impCourse').addEventListener('input', () => { $('#impDestNew').checked = true; impDestHint(); });
  $('#impAi').onclick = async () => {
    if (!imp || !imp.qs.some(impNeed)) return toast('كل الأسئلة معروفة الإجابة.');
    if (S.ai.provider === 'mock') return toast('اختر «نسخ ولصق» أو أضف مفتاحًا من الإعدادات لاستعمال المساعد.');
    const b = $('#impAi'); b.disabled = true; b.textContent = 'جارٍ الاقتراح...';
    try { const n = await aiSuggestAnswers(imp.qs); $('#impFilter').value = n ? 'ai' : 'need'; impRender(); toast(n ? `اقترح المساعد إجابات ${nQ(n)}. راجعها قبل الإضافة.` : 'لم يقترح المساعد إجابات.', 6000); }
    catch (e) { toast(e.message, 6000); }
    b.disabled = false; b.textContent = 'اقترح الإجابات بالمساعد';
  };
  $('#impAllOn').onclick = () => { imp && imp.qs.forEach(q => { if (!impNeed(q)) q.inc = true; }); impRender(); };
  $('#impAllOff').onclick = () => { imp && imp.qs.forEach(q => q.inc = false); impRender(); };
  $('#impList').addEventListener('change', e => {
    const box = e.target.closest('.imp-q'); if (!box || !imp) return; const q = imp.qs[+box.dataset.i], t = e.target;
    if (t.dataset.inc !== undefined) q.inc = t.checked;
    else if (t.dataset.a !== undefined) { q.answer = +t.dataset.a; q.inc = true; q.src = 'اختيارك'; q.ai = false; }
    else if (t.dataset.tf !== undefined) { q.answer = t.dataset.tf === '1'; q.inc = true; q.src = 'اختيارك'; q.ai = false; }
    else if (t.dataset.fa !== undefined) { q.answers = t.value.split(/\s*[،,|]\s*/).filter(Boolean); q.inc = !!q.answers.length; }
    else if (t.dataset.sa !== undefined) q.answerText = t.value;
    if ($('#impFilter').value !== 'need' || t.dataset.inc !== undefined || t.dataset.sa !== undefined) impRender(); else { impSummary(); box.classList.toggle('need', impNeed(q)); const cb = box.querySelector('[data-inc]'); cb.disabled = impNeed(q); cb.checked = q.inc; }
  });
  $('#impOk').onclick = () => {
    const key = impDest(); if (!key) return toast('اختر البنك الذي تُضاف إليه الأسئلة، أو اكتب اسم بنك جديد.');
    const list = imp.qs.filter(q => q.inc && !impNeed(q)).map(r => {
      const q = normalizeQuestion(Object.assign({}, r), { id: uid(), unit: '', type: r.type, bloom: r.bloom || 'understand', diff: r.diff || 'medium', marks: r.marks || 1 });
      q.slot = null; if (r.unitName) q.unitName = r.unitName; if (r.explanation) q.explanation = r.explanation; if (r.detail) { q.detail = r.detail; q.detailOk = true; } return q;
    });
    const res = bankUpsert(key, list);
    closeImport(); renderBank();
    if ($('#bankCourse')) { $('#bankCourse').value = key; renderBank(); }
    toast(`أُضيف إلى بنك «${key}» ${nQ(res.n)}${res.updated ? `، و${nQ(res.updated)} كانت فيه فحُدّثت دون تكرار` : ''}. اضغط «تجهيز اختبار من البنك» لبناء اختبار منها.`, 7000);
  };
}

function bindBank() {
  bindExamFromBank(); bindImport();
  $('#pickBankBtn').onclick = () => openPick('bank');
  $('#studyBankBtn').onclick = () => openStudy('bank');
  $('#bankCourse').onchange = () => { $('#bfTag').value = ''; $('#bfType').value = ''; $('#bfText').value = ''; renderBank(); };
  ['#bfTag', '#bfType'].forEach(id => $(id).onchange = bankFilter); $('#bfText').oninput = bankFilter;
  $('#bankList').addEventListener('change', bankFilter);
  $('#bfAll').onclick = () => { $$('#bankList .bank-item').forEach(l => { if (!l.hidden) l.querySelector('input').checked = true; }); bankFilter(); };
  $('#bfNone').onclick = () => { $$('#bankList input').forEach(i => i.checked = false); bankFilter(); };
  $('#bankDelSel').onclick = () => {
    const k = $('#bankCourse').value, idx = new Set($$('#bankList input:checked').map(c => +c.dataset.i)); if (!k || !idx.size) return;
    if (!confirm(`حذف ${nQ(idx.size)} من بنك «${k}» نهائيًا؟\nلا يتأثر رابط الطلاب الذي أرسلته، ولا الاختبارات المفتوحة في الألسنة.\nإن أردت نسخة احتياطية فاضغط «إلغاء» ثم «تصدير البنك» أولًا.`)) return;
    const bank = store.get('qgen.bank', {}); bank[k] = (bank[k] || []).filter((_, i) => !idx.has(i)); store.set('qgen.bank', bank);
    renderBank(); toast(`حُذف ${nQ(idx.size)}. في البنك الآن ${nQ(bank[k].length)}.`, 5000);
  };
  $('#bankToExam').onclick = () => {
    const bank = store.get('qgen.bank', {}), qs = bank[$('#bankCourse').value] || [];
    const picked = $$('#bankList input:checked').map(c => qs[+c.dataset.i]);
    if (!picked.length) return toast('حدد أسئلة أولًا');
    const u = selectedUnits()[0];
    picked.forEach(q => S.questions.push(Object.assign({}, q, { id: uid(), slot: null, unit: S.units.some(x => x.id === q.unit) ? q.unit : (u ? u.id : ''), locked: true })));
    assignMarks(S.questions); save(); toast(`أُضيف ${picked.length} سؤالًا مثبّتًا، وأُعيد توزيع الدرجات`);
  };
  $('#bankExport').onclick = () => download('بنك الأسئلة.json', JSON.stringify({ app: 'qgen-bank', bank: store.get('qgen.bank', {}) }, null, 1), 'application/json');
  $('#bankImport').onchange = async e => {
    try {
      const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'qgen-bank') throw new Error('ليس ملف بنك صدّره هذا التطبيق');
      let added = 0, upd = 0;
      Object.entries(j.bank).forEach(([k, qs]) => { const r = bankUpsert(k, qs.map(q => Object.assign({}, q))); added += r.n; upd += r.updated; });
      renderBank(); toast(`استُورد البنك: أُضيف ${nQ(added)}${upd ? `، و${nQ(upd)} كانت موجودة فحُدّثت دون تكرار` : ''}. اختر المقرر ثم «تجهيز اختبار من البنك».`, 6000);
    } catch (err) { toast(err.message); }
  };
  $('#bankDedupe').onclick = () => {
    const k = $('#bankCourse').value; if (!k) return;
    const n = bankDuplicates(k).size;
    if (!n) return toast('لا توجد أسئلة مكررة في بنك هذا المقرر.');
    if (!confirm(`في بنك «${k}» ${nQ(n)} مكررة (السؤال نفسه محفوظ أكثر من مرة، ولو بتعديل بسيط في صياغته).\nأحذف النسخ القديمة وأبقي أحدث نسخة من كل سؤال؟`)) return;
    dedupeBank(k); renderBank(); toast(`حُذف ${nQ(n)} مكررة. في البنك الآن ${nQ((store.get('qgen.bank', {})[k] || []).length)}.`, 5000);
  };
  $('#bankDelete').onclick = () => { const k = $('#bankCourse').value; if (!k || !confirm(`حذف كل أسئلة «${k}» من البنك نهائيًا؟`)) return; const b = store.get('qgen.bank', {}); delete b[k]; store.set('qgen.bank', b); renderBank(); };
}

/* ================= الإعدادات ================= */
function renderSettings() { $('#provider').value = S.ai.provider; $('#model').value = S.ai.model; $('#apiKey').value = S.ai.key; $('#model').placeholder = DEFAULT_MODELS[S.ai.provider]; toggleKeyFields(); }
function toggleKeyFields() { const p = $('#provider').value; $$('.needkey').forEach(el => el.style.display = (p === 'paste' || p === 'mock') ? 'none' : ''); $('#testAI').style.display = (p === 'paste' || p === 'mock') ? 'none' : ''; }
function bindSettings() {
  $('#provider').onchange = e => { $('#model').value = DEFAULT_MODELS[e.target.value]; $('#model').placeholder = DEFAULT_MODELS[e.target.value]; toggleKeyFields(); };
  $('#saveSettings').onclick = () => { S.ai = { provider: $('#provider').value, model: $('#model').value.trim(), key: $('#apiKey').value.trim() }; store.set('qgen.ai', S.ai); toast('حُفظت الإعدادات'); };
  $('#testAI').onclick = async () => {
    $('#saveSettings').click(); const o = $('#testOut');
    if (S.ai.provider === 'mock') { o.textContent = 'الوضع التجريبي لا يحتاج اتصالًا.'; return; }
    o.textContent = 'جارٍ الاختبار...';
    try { const r = await callModel({ system: 'أجب بكلمة واحدة.', prompt: 'قل: تم', maxTokens: 20, json: false }); o.textContent = '✓ يعمل: ' + r.slice(0, 30); }
    catch (e) { o.textContent = '✗ ' + e.message; }
  };
}

/* ================= التثبيت على الجهاز ================= */
let installEvt = null;
function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true; }
function browserKind() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Chrome\//.test(ua) || /Chromium\//.test(ua)) return 'chrome';
  if (/Safari\//.test(ua) && /Macintosh/.test(ua)) return 'safari-mac';
  return 'other';
}
const INSTALL_HOW = {
  chrome: ['Google Chrome', ['اضغط أيقونة التثبيت ⊕ في طرف شريط العنوان (يمينه أو يساره بحسب لغة المتصفح).', 'أو افتح قائمة النقاط الثلاث ⋮ ← «حفظ ومشاركة» ← «تثبيت الصفحة كتطبيق».', 'اضغط «تثبيت».']],
  edge: ['Microsoft Edge', ['اضغط أيقونة «التطبيق متاح» في شريط العنوان.', 'أو افتح قائمة ⋯ ← «التطبيقات» ← «تثبيت هذا الموقع كتطبيق».', 'اضغط «تثبيت».']],
  'safari-mac': ['Safari على ماك', ['من قائمة «ملف» أعلى الشاشة اختر «إضافة إلى Dock».', 'اضغط «إضافة».']],
  ios: ['Safari على iPhone وiPad', ['اضغط زر المشاركة ⬆ أسفل الشاشة.', 'اختر «إضافة إلى الشاشة الرئيسية».']],
  firefox: ['Firefox', ['متصفح Firefox على الحاسب لا يدعم تثبيت التطبيقات. افتح الرابط نفسه في Chrome أو Edge وثبّته منه، وستجد بياناتك هناك إن صدّرتها أولًا بملف المشروع.']],
  other: ['متصفحك', ['افتح التطبيق في Google Chrome أو Microsoft Edge، ثم اضغط زر «تثبيت على الحاسب».']]
};
function showInstallHelp() {
  const k = browserKind(), order = [k].concat(['chrome', 'edge', 'safari-mac'].filter(x => x !== k));
  $('#installHow').innerHTML = order.map((key, i) => { const [n, steps] = INSTALL_HOW[key]; return `<div class="install-how"><b>${i === 0 ? 'في متصفحك الحالي — ' : ''}${n}</b><ol>${steps.map(x => `<li>${x}</li>`).join('')}</ol></div>`; }).join('');
  $('#installDlg').hidden = false;
}
function initVideo() {
  const dlg = $('#vidDlg'), v = $('#vidPlayer');
  if (!dlg) return;
  const close = () => { dlg.hidden = true; v.removeAttribute('src'); };   // إفراغ المصدر يوقف الفيديو
  $('#vidBtn').onclick = () => { v.src = v.dataset.src; dlg.hidden = false; };
  $('#vidClose').onclick = close;
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) close(); });
}
function initInstall() {
  const btn = $('#installBtn');
  if (isStandalone()) { btn.hidden = true; }
  else if (location.protocol.startsWith('http')) btn.hidden = false;   // يظهر دائمًا في المتصفح، ويشرح الطريقة إن لم يدعم المتصفح التثبيت المباشر
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; btn.hidden = false; });
  window.addEventListener('appinstalled', () => { installEvt = null; btn.hidden = true; toast('ثُبّت التطبيق. تجده في سطح المكتب وقائمة التطبيقات.', 5000); });
  btn.onclick = async () => {
    if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => ({})); installEvt = null; if (r && r.outcome === 'dismissed') toast('يمكنك التثبيت لاحقًا من الزر نفسه.'); }
    else showInstallHelp();
  };
  $('#installClose').onclick = () => $('#installDlg').hidden = true;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
}

/* ================= البدء ================= */
function renderAll() { renderDoc(); renderCfg(); }

/* ================= ألسنة المواد ================= */
function bankUnsavedOf(qs, header, doc) {
  const save = S.header, sdoc = S.doc; S.header = header; S.doc = doc;
  const key = courseKey(); S.header = save; S.doc = sdoc;
  const cur = (store.get('qgen.bank', {})[key] || []), stems = new Set(cur.map(q => q.stem));
  return qs.filter(q => !stems.has(q.stem)).length;
}
/* ===== البنك بلا تكرار: مطابقة السؤال بمصدره أو بنصه بعد التطبيع ===== */
function normStem(t) {
  return String(t || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\s\u200c-\u200f.,،؛;:؟?!()\[\]«»"'\-_…ـ]+/g, '').toLowerCase();
}
function bigrams(t) { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const g = t.substr(i, 2); m.set(g, (m.get(g) || 0) + 1); } return m; }
function stemSim(a, b) {
  a = normStem(a); b = normStem(b); if (a === b) return 1; if (a.length < 3 || b.length < 3) return 0;
  const A = bigrams(a), B = bigrams(b); let inter = 0; A.forEach((n, g) => { inter += Math.min(n, B.get(g) || 0); });
  return 2 * inter / (a.length - 1 + b.length - 1);
}
function ansSig(q) {   // بصمة الإجابة: الخيارات والصحيح منها أو نص الإجابة
  const n = normStem;
  if (q.type === 'mcq') return (q.options || []).map(n).sort().join('|') + '#' + n((q.options || [])[q.answer]);
  if (q.type === 'tf') return String(!!q.answer);
  return [...(q.answers || []), ...(q.items || []), ...(q.pairs || []).map(p => p.a + p.b), String(q.answerText || '').slice(0, 80)].map(n).join('|');
}
const digitsOf = t => (String(t || '').match(/[0-9\u0660-\u0669]+/g) || []).join(',');
/* السؤال نفسه: من المصدر نفسه، أو النص نفسه بعد التطبيع، أو صياغة متقاربة جدًا مع الإجابة نفسها والأرقام نفسها */
const isSameQ = (a, b) => a.type === b.type && ((a.srcId && a.srcId === (b.srcId || b.id)) || normStem(a.stem) === normStem(b.stem)
  || (stemSim(a.stem, b.stem) >= (a.type === 'mcq' || a.type === 'match' ? 0.85 : 0.95) && ansSig(a) === ansSig(b) && digitsOf(a.stem) === digitsOf(b.stem)));
/* يضيف الأسئلة الجديدة ويحدّث الموجودة (بعد تعديل نصها أو حلها) بدل تكرارها */
function bankUpsert(key, qs, tag) {
  const bank = store.get('qgen.bank', {}), cur = bank[key] || []; let added = 0, updated = 0;
  qs.forEach(q => {
    const ex = cur.find(b => isSameQ(b, Object.assign({}, q, { srcId: q.srcId || q.id })));
    const data = Object.assign({}, q, { srcId: q.srcId || q.id, flag: undefined });
    if (ex) { const keep = { id: ex.id, usedIn: ex.usedIn || (tag || undefined) }; Object.assign(ex, data, keep); updated++; }
    else { cur.push(Object.assign(data, { id: uid(), usedIn: tag || undefined })); added++; }
  });
  bank[key] = cur; store.set('qgen.bank', bank);
  return { n: added, updated, key };
}
/* المكرر داخل بنك مقرر: يبقى الأحدث (آخر تعديل) */
function bankDuplicates(key) {
  const list = (store.get('qgen.bank', {})[key] || []), drop = new Set();
  for (let i = list.length - 1; i >= 0; i--) { if (drop.has(i)) continue; for (let j = i - 1; j >= 0; j--) if (!drop.has(j) && isSameQ(list[i], list[j])) drop.add(j); }
  return drop;
}
function dedupeBank(key) {
  const bank = store.get('qgen.bank', {}), list = bank[key] || [], drop = bankDuplicates(key);
  if (!drop.size) return 0;
  // انقل علامة الاستعمال والحل المعتمد من المحذوف إلى الأحدث
  for (let i = list.length - 1; i >= 0; i--) if (!drop.has(i)) for (const j of drop) if (j < i && isSameQ(list[i], list[j])) {
    if (!list[i].usedIn && list[j].usedIn) list[i].usedIn = list[j].usedIn;
    if (!list[i].detail && list[j].detail) { list[i].detail = list[j].detail; list[i].detailOk = list[j].detailOk; }
  }
  bank[key] = list.filter((_, i) => !drop.has(i)); store.set('qgen.bank', bank);
  return drop.size;
}
function saveQuestionsToBank() {
  return bankUpsert(courseKey(), S.questions, ASSESS[S.cfg.assess].title + ' ' + hijriToday());
}
function renderProjTabs() {
  const box = $('#projTabs'); if (!box) return;
  const list = projList();
  box.innerHTML = list.map(p => `<div class="ptab${p.id === PID ? ' on' : ''}" data-pid="${p.id}" role="tab" aria-selected="${p.id === PID}" tabindex="0" title="${esc(p.name)}">
      <span class="pt-name">${esc(p.name)}</span><span class="pt-n">${p.n || 0}</span>
      ${p.id === PID ? `<button class="pt-x pt-ren" data-ren="${p.id}" title="تغيير اسم اللسان" aria-label="تغيير اسم المادة ${esc(p.name)}">✎</button>` : ''}
      <button class="pt-x" data-del="${p.id}" title="حذف هذه المادة" aria-label="حذف المادة ${esc(p.name)}">×</button></div>`).join('')
    + `<button class="ptab add" id="projAdd" type="button">＋ مادة جديدة</button>`;
}
async function loadDocBytes() {
  S.docBytes = null;
  if (S.doc && S.doc.kind === 'pdf') {
    let f = await idb.get(docKey(PID));
    if (!f) { const old = await idb.get('doc'); if (old && old.name === S.doc.name) { await idb.put(docKey(PID), old); await idb.del('doc'); f = old; } }
    if (f && f.name === S.doc.name) S.docBytes = f.bytes;
  }
}
async function switchProject(id) {
  if (id === PID) return;
  saveState(); PID = id; store.set('qgen.active', id);
  loadState(); await loadDocBytes(); await applyCollegeDefaults();
  renderAll(); renderProjTabs(); goStep(S.questions.length ? 5 : 1);
}
async function newProject() {
  saveState();
  const header = JSON.parse(JSON.stringify(S.header)), cfg = JSON.parse(JSON.stringify(S.cfg));
  (header.meta || []).forEach(m => { if (/المقرر|رمز|المادة|الشعبة|الصف/.test(m[0]) && !/\{/.test(m[1])) m[1] = ''; });
  header.sections = ''; if (header.env) header.env = { mode: header.env.mode || 'one', rows: [] };
  const id = newPid(), list = projList();
  list.push({ id, name: 'مادة جديدة', n: 0, created: Date.now(), updated: Date.now() }); store.set('qgen.projects', list);
  store.set(projKey(id), { doc: null, units: [], spec: [], questions: [], cfg, header });
  PID = id; store.set('qgen.active', id); loadState(); S.docBytes = null;
  renderAll(); renderProjTabs(); goStep(1);
  toast('فُتح لسان لمادة جديدة. ارفع منهجها أو حقيبتها التدريبية، واكتب اسم المقرر في الترويسة.', 4500);
}
async function deleteProject(id) {
  const list = projList(), it = list.find(p => p.id === id); if (!it) return;
  const data = id === PID ? { questions: S.questions, header: S.header, doc: S.doc } : (store.get(projKey(id), {}) || {});
  const qs = data.questions || [], un = qs.length ? bankUnsavedOf(qs, Object.assign(defaultHeader(), data.header || {}), data.doc) : 0;
  const msg = `حذف المادة «${it.name}» من الألسنة؟\n` + (qs.length ? `فيها ${qs.length} سؤالًا` + (un ? `، منها ${un} غير محفوظة في بنك الأسئلة وستضيع.` : `، وكلها محفوظة في بنك الأسئلة.`) : 'لا أسئلة فيها.') + '\nبنك الأسئلة والروابط المنشورة للطلاب لا تتأثر.';
  if (!confirm(msg)) return;
  store.del(projKey(id)); await idb.del(docKey(id));
  const rest = list.filter(p => p.id !== id); store.set('qgen.projects', rest);
  if (!rest.length) { PID = null; store.del('qgen.active'); initProjects(); loadState(); S.docBytes = null; renderAll(); goStep(1); }
  else if (id === PID) { PID = rest[rest.length - 1].id; store.set('qgen.active', PID); loadState(); await loadDocBytes(); renderAll(); goStep(S.questions.length ? 5 : 1); }
  renderProjTabs(); toast(`حُذفت المادة «${it.name}».`);
}
function renameProject(id) {
  const list = projList(), it = list.find(p => p.id === id); if (!it) return;
  const v = prompt('اسم اللسان (اتركه فارغًا ليأخذ اسم المقرر من الترويسة تلقائيًا):', it.name);
  if (v === null) return;
  const name = v.trim().slice(0, 60);
  it.custom = name || undefined;
  it.name = name || projLabelOf(id === PID ? S.header : (store.get(projKey(id), {}) || {}).header, id === PID ? S.doc : null);
  store.set('qgen.projects', list); renderProjTabs();
  toast(name ? 'غُيّر اسم اللسان.' : 'رجع اسم اللسان إلى اسم المقرر.');
}
function bindProjects() {
  const box = $('#projTabs');
  box.addEventListener('click', e => {
    const del = e.target.closest('[data-del]'); if (del) { e.stopPropagation(); deleteProject(del.dataset.del); return; }
    const ren = e.target.closest('[data-ren]'); if (ren) { e.stopPropagation(); renameProject(ren.dataset.ren); return; }
    if (e.target.closest('#projAdd')) { newProject(); return; }
    const t = e.target.closest('.ptab[data-pid]'); if (t) switchProject(t.dataset.pid);
  });
  box.addEventListener('dblclick', e => { const t = e.target.closest('.ptab[data-pid]'); if (t && !e.target.closest('button')) renameProject(t.dataset.pid); });
  box.addEventListener('keydown', e => { if (e.key === 'F2') { const t = e.target.closest('.ptab[data-pid]'); if (t) renameProject(t.dataset.pid); return; } const t = e.target.closest('.ptab[data-pid]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); switchProject(t.dataset.pid); } });
  $('#newProjBtn').onclick = newProject;
  $('#resetAll').onclick = () => deleteProject(PID);
}

/* افتراضيات قالب الكلية التقنية: الشعاران وصفة «مدرب / منسق المقرر» مرة واحدة لكل ترويسة، ويغيّرها من شاء */
async function urlToDataURL(u) { const b = await (await fetch(u)).blob(); return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); }
async function applyCollegeDefaults() {
  const h = S.header; if (h.collegeDefaults || h.mode !== 'preset' || h.preset !== 'tvtc') return false;
  try {
    if (!h.logo) h.logo = await urlToDataURL('assets/logo-tvtc.jpg');
    if (!h.logo2) h.logo2 = await urlToDataURL('assets/logo-2030.jpg');
  } catch (e) { return false; }
  if (!h.trainerLabel || h.trainerLabel === 'مدرب المقرر') h.trainerLabel = 'مدرب / منسق المقرر';
  h.collegeDefaults = true; saveState(); return true;
}
async function init() {
  initProjects(); loadState(); await loadDocBytes(); await applyCollegeDefaults();
  initInstall(); initVideo(); bindStudy(); bindProjects(); renderProjTabs();
  bindStep1(); bindStep2(); bindStep3(); bindStep4(); bindStep5(); bindStep6(); bindBank(); bindSettings();
  $$('[data-step]').forEach(b => b.addEventListener('click', () => goStep(b.dataset.step)));
  $$('[data-go]').forEach(b => b.addEventListener('click', () => goStep(b.dataset.go)));
  const anchors = { '1': 's1', '2': 's2', '3': 's3', '4': 's4', '5': 's5', '6': 's6', 'bank': 'bank', 'settings': 'settings' };
  Object.entries(anchors).forEach(([k, a]) => { const h = $(`#step-${k} h2`); if (h) h.insertAdjacentHTML('beforeend', ` <a class="help" href="guide.html#${a}" target="_blank">الشرح بالصور</a>`); });
  renderAll();
  goStep(S.questions.length ? 5 : 1);
  if (!S.ai.key && !['mock', 'paste'].includes(S.ai.provider)) setTimeout(() => toast('أضف مفتاح API من «الإعدادات»، أو اختر وضع «نسخ ولصق» الذي لا يحتاج مفتاحًا.', 5000), 800);
}
document.addEventListener('DOMContentLoaded', init);
