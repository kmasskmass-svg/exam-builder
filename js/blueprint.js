/* جدول المواصفات، الدرجات، النماذج */
function selectedUnits() { return S.units.filter(u => u.on && u.to >= u.from); }

function unitCounts() {
  const us = selectedUnits();
  if (!us.length) return [];
  if (S.cfg.distMode === 'manual') return us.map(u => Math.max(0, parseInt(u.count) || 0));
  return apportion(Math.max(1, S.cfg.totalQ | 0), us.map(u => u.to - u.from + 1));
}
function effectiveTotal() { return unitCounts().reduce((a, b) => a + b, 0); }

function typeCounts(N) {
  const on = Object.keys(QTYPES).filter(k => S.cfg.types[k] && S.cfg.types[k].on);
  if (!on.length) return { mcq: N };
  const cs = on.map(k => Math.max(0, S.cfg.types[k].count | 0));
  const sum = cs.reduce((a, b) => a + b, 0);
  const fin = sum === N ? cs : apportion(N, sum ? cs : cs.map(() => 1));
  const o = {}; on.forEach((k, i) => { if (fin[i] > 0) o[k] = fin[i]; });
  return o;
}

function buildSpec() {
  const us = selectedUnits(), counts = unitCounts();
  const N = counts.reduce((a, b) => a + b, 0);
  if (!N) return [];
  const tc = typeCounts(N);
  const remaining = counts.slice();
  const perUnit = us.map(() => []);
  Object.entries(tc).sort((a, b) => b[1] - a[1]).forEach(([t, c]) => {
    let alloc = apportion(c, remaining.map(r => Math.max(r, 0)));
    let over = 0;
    alloc = alloc.map((a, i) => { const x = Math.min(a, remaining[i]); over += a - x; return x; });
    for (let i = 0; over > 0 && i < remaining.length * 3; i++) { const j = i % remaining.length; if (remaining[j] - alloc[j] > 0) { alloc[j]++; over--; } }
    alloc.forEach((a, i) => { for (let k = 0; k < a; k++) perUnit[i].push(t); remaining[i] -= a; });
  });
  let slots = [];
  perUnit.forEach((ts, i) => ts.forEach(t => slots.push({ id: uid(), unit: us[i].id, type: t })));
  // بلوم: الأنواع البسيطة تأخذ المستويات الدنيا
  const rnd = seeded(N * 31 + us.length);
  const bloomList = []; apportion(N, S.cfg.bloom).forEach((c, i) => { for (let k = 0; k < c; k++) bloomList.push(BLOOM[i].k); });
  slots.sort((a, b) => (QTYPES[a.type].rank - QTYPES[b.type].rank) || (rnd() - .5));
  slots.forEach((s, i) => s.bloom = bloomList[i] || 'understand');
  const diffList = []; apportion(N, S.cfg.diff).forEach((c, i) => { for (let k = 0; k < c; k++) diffList.push(DIFF[i].k); });
  const bIdx = k => BLOOM.findIndex(b => b.k === k);
  slots.sort((a, b) => (bIdx(a.bloom) + rnd() * 1.6) - (bIdx(b.bloom) + rnd() * 1.6));
  slots.forEach((s, i) => s.diff = diffList[i] || 'medium');
  // ترتيب العرض: حسب الوحدة ثم النوع
  const uOrder = id => us.findIndex(u => u.id === id);
  const tOrder = t => Object.keys(QTYPES).indexOf(t);
  slots.sort((a, b) => (uOrder(a.unit) - uOrder(b.unit)) || (tOrder(a.type) - tOrder(b.type)));
  assignMarks(slots);
  return slots;
}

function assignMarks(list) {
  const T = +S.cfg.totalMarks || 0;
  if (!list.length) return;
  if (!T) { list.forEach(s => s.marks = 0); return; }
  const w = list.map(s => QTYPES[s.type].weight);
  const sw = w.reduce((a, b) => a + b, 0);
  let marks = w.map(x => Math.round(T * x / sw * 2) / 2 || 0.5);
  let diff = Math.round((T - marks.reduce((a, b) => a + b, 0)) * 2) / 2;
  for (let i = list.length - 1; diff !== 0 && i >= 0; i = (i - 1 + list.length) % list.length) {
    const step = diff > 0 ? 0.5 : -0.5;
    if (marks[i] + step >= 0.5) { marks[i] += step; diff = Math.round((diff - step) * 2) / 2; }
    if (Math.abs(diff) > T) break;
  }
  list.forEach((s, i) => s.marks = marks[i]);
}

function unitName(id) { const u = S.units.find(x => x.id === id); return u ? u.name : '—'; }

/* توحيد السؤال القادم من النموذج */
function normalizeQuestion(r, slot) {
  const q = {
    id: uid(), slot: slot ? slot.id : null, type: (slot && slot.type) || r.type || 'mcq',
    unit: slot ? slot.unit : (r.unit || ''), bloom: slot ? slot.bloom : (r.bloom || 'understand'), diff: slot ? slot.diff : (r.diff || 'medium'),
    marks: slot ? slot.marks : (r.marks || 1), stem: String(r.stem || '').trim(), ref: String(r.ref || ''), explanation: String(r.explanation || ''),
    locked: false
  };
  const strip = s => String(s ?? '').replace(/^\s*[\(\[]?[a-dA-Dأبجده1-6][\)\]\-\.]\s+/, '').trim();
  switch (q.type) {
    case 'mcq': {
      q.options = (r.options || []).map(strip).filter(Boolean);
      let a = r.answer; if (typeof a === 'string') { const m = a.trim().match(/^[a-f]$/i); a = m ? 'abcdef'.indexOf(a.toLowerCase()) : q.options.indexOf(strip(a)); }
      q.answer = clamp(parseInt(a) || 0, 0, Math.max(0, q.options.length - 1));
      while (q.options.length < 2) q.options.push('—');
      break;
    }
    case 'tf': { const a = r.answer; q.answer = (a === true || a === 'true' || a === 1 || /^(صح|صحيح|true|t)$/i.test(String(a))); break; }
    case 'fill': q.answers = (r.answers || (r.answer ? [r.answer] : [])).map(String); if (!/_{3,}|\.{5,}/.test(q.stem)) q.stem += ' ______'; break;
    case 'match': q.pairs = (r.pairs || []).map(p => ({ a: String(p.a || p.left || ''), b: String(p.b || p.right || '') })).filter(p => p.a || p.b); break;
    case 'order': q.items = (r.items || []).map(String).filter(Boolean); break;
    default: q.answerText = String(r.answerText || r.answer || '');
  }
  return q;
}

/* حروف الخيارات */
function letter(i) {
  const L = S.cfg.letters;
  if (L === 'ar') return 'أبجدهوزح'[i] || (i + 1);
  if (L === 'num') return String(i + 1);
  return 'abcdefgh'[i];
}
const PINNED_OPT = /(جميع ما|كل ما|لا شيء مما|لا شي مما|all of the|none of the|كل مما|جميع الإجابات)/i;

/* بناء نموذج (أ، ب، ...) بترتيب ثابت لكل نموذج */
function buildVersion(v) {
  const rnd = seeded(v * 9973 + 17 + S.questions.length);
  let qs = S.questions.slice();
  const typeOrder = Object.keys(QTYPES);
  if (S.cfg.grouping === 'sections') qs.sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type));
  if (v > 0) {
    if (S.cfg.grouping === 'sections') {
      const g = {}; qs.forEach(q => (g[q.type] = g[q.type] || []).push(q));
      qs = typeOrder.flatMap(t => g[t] ? shuffle(g[t], rnd) : []);
    } else qs = shuffle(qs, rnd);
  }
  return qs.map(q => {
    const item = { q };
    if (q.type === 'mcq') {
      let idx = q.options.map((_, i) => i);
      if (v > 0) {
        const pinned = idx.filter(i => PINNED_OPT.test(q.options[i]));
        idx = shuffle(idx.filter(i => !pinned.includes(i)), rnd).concat(pinned);
      }
      item.order = idx; item.correct = idx.indexOf(q.answer);
    }
    if (q.type === 'match') {
      const r2 = seeded(v * 131 + q.id.charCodeAt(0) * 7 + q.pairs.length);
      let ord = q.pairs.map((_, i) => i);
      for (let t = 0; t < 6; t++) { ord = shuffle(ord, r2); if (ord.length < 2 || ord.some((x, i) => x !== i)) break; }
      item.bOrder = ord;
    }
    if (q.type === 'order') {
      const r3 = seeded(v * 211 + q.items.length * 13 + q.id.charCodeAt(1));
      let ord = q.items.map((_, i) => i);
      for (let t = 0; t < 6; t++) { ord = shuffle(ord, r3); if (ord.length < 2 || ord.some((x, i) => x !== i)) break; }
      item.iOrder = ord;
    }
    return item;
  });
}

/* موازنة مواضع الإجابة الصحيحة في الاختيار من متعدد (النموذج الأساسي) */
/* توزيع الإجابة الصحيحة على الحروف بالتساوي. وأسئلة الصح والخطأ (بنمط أ/ب) تُحسب معها:
   صح = الحرف الأول وخطأ = الثاني، فتُكمَّل الحروف الأخرى من الاختيار من متعدد حتى يتساوى المجموع */
function tfCountsAsLetters() { return S.cfg.tfStyle === 'ab'; }
function balanceAnswers() {
  const mcqs = S.questions.filter(q => q.type === 'mcq' && !q.options.some(o => PINNED_OPT.test(o)));
  const counts = {};
  if (tfCountsAsLetters()) S.questions.filter(q => q.type === 'tf').forEach(q => { const k = q.answer ? 0 : 1; counts[k] = (counts[k] || 0) + 1; });
  S.questions.filter(q => q.type === 'mcq' && q.options.some(o => PINNED_OPT.test(o))).forEach(q => { counts[q.answer] = (counts[q.answer] || 0) + 1; });
  const rnd = seeded(mcqs.length + 5);
  // الأسئلة ذات الخيارات الأقل أولًا، ثم كل سؤال إلى أقل الحروف المتاحة له عددًا
  const order = shuffle(mcqs, rnd).sort((x, y) => x.options.length - y.options.length);
  order.forEach(q => {
    const n = q.options.length;
    let best = [], min = Infinity;
    for (let i = 0; i < n; i++) { const c = counts[i] || 0; if (c < min) { min = c; best = [i]; } else if (c === min) best.push(i); }
    const target = best[Math.floor(rnd() * best.length)];
    const right = q.options[q.answer];
    const opts = q.options.filter((_, i) => i !== q.answer); opts.splice(target, 0, right);
    q.options = opts; q.answer = target;
    counts[target] = (counts[target] || 0) + 1;
  });
  return counts;
}

function answerDistribution() {
  const d = {};
  S.questions.filter(q => q.type === 'mcq').forEach(q => { const l = letter(q.answer); d[l] = (d[l] || 0) + 1; });
  if (tfCountsAsLetters()) S.questions.filter(q => q.type === 'tf').forEach(q => { const l = letter(q.answer ? 0 : 1); d[l] = (d[l] || 0) + 1; });
  return d;
}
