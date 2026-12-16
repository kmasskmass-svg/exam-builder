/* الثوابت والحالة */
const QTYPES = {
  mcq:   { name: 'اختيار من متعدد', rank: 3, weight: 1, title: 'اختر الإجابة الصحيحة لكل مما يأتي:' },
  tf:    { name: 'صح وخطأ', rank: 0, weight: 1, title: 'ضع علامة (✓) أمام العبارة الصحيحة وعلامة (✗) أمام العبارة الخاطئة:' },
  fill:  { name: 'ملء الفراغ', rank: 1, weight: 1, title: 'أكمل الفراغات الآتية بما يناسبها:' },
  match: { name: 'ربط بين عمودين', rank: 2, weight: 2, title: 'صِل كل عبارة من العمود (أ) بما يناسبها من العمود (ب):' },
  order: { name: 'ترتيب', rank: 4, weight: 2, title: 'رتّب ما يأتي ترتيبًا صحيحًا بوضع الرقم المناسب:' },
  short: { name: 'إجابة قصيرة', rank: 5, weight: 2, title: 'أجب عما يأتي بإيجاز:' },
  calc:  { name: 'مسألة حسابية/تطبيقية', rank: 6, weight: 3, title: 'حُلّ المسائل الآتية موضحًا خطوات الحل:' },
  essay: { name: 'مقالي', rank: 7, weight: 3, title: 'أجب عن الأسئلة الآتية:' }
};
const BLOOM = [
  { k: 'remember', n: 'تذكّر', verbs: 'عرّف، اذكر، عدّد، سمّ' },
  { k: 'understand', n: 'فهم', verbs: 'اشرح، وضّح، فرّق، صنّف' },
  { k: 'apply', n: 'تطبيق', verbs: 'احسب، طبّق، استخدم، حُلّ' },
  { k: 'analyze', n: 'تحليل', verbs: 'حلّل، قارن، استنتج، ميّز' },
  { k: 'evaluate', n: 'تقويم', verbs: 'قيّم، احكم، برّر، انقد' },
  { k: 'create', n: 'إبداع', verbs: 'صمّم، اقترح، خطّط، ألّف' }
];
const DIFF = [{ k: 'easy', n: 'سهل' }, { k: 'medium', n: 'متوسط' }, { k: 'hard', n: 'صعب' }];
const bloomName = k => (BLOOM.find(b => b.k === k) || {}).n || k;
const diffName = k => (DIFF.find(b => b.k === k) || {}).n || k;
const diffIdx = k => Math.max(0, DIFF.findIndex(d => d.k === k));

const ASSESS = {
  hw:      { n: 'واجب', title: 'واجب', marks: 5, time: '', bloom: [30, 35, 25, 10, 0, 0], diff: [40, 45, 15] },
  quiz:    { n: 'اختبار قصير', title: 'اختبار قصير', marks: 10, time: '20 دقيقة', bloom: [35, 35, 20, 10, 0, 0], diff: [40, 45, 15] },
  mid1:    { n: 'فصلي أول (أعمال سنة)', title: 'الاختبار الفصلي الأول', marks: 20, time: 'ساعة', bloom: [30, 30, 25, 15, 0, 0], diff: [35, 45, 20] },
  mid2:    { n: 'فصلي ثانٍ (أعمال سنة)', title: 'الاختبار الفصلي الثاني', marks: 20, time: 'ساعة', bloom: [30, 30, 25, 15, 0, 0], diff: [35, 45, 20] },
  final:   { n: 'اختبار نهائي', title: 'الاختبار النهائي', marks: 40, time: 'ساعتان', bloom: [25, 30, 25, 15, 5, 0], diff: [30, 50, 20] },
  alt:     { n: 'نهائي بديل', title: 'الاختبار النهائي البديل', marks: 40, time: 'ساعتان', bloom: [25, 30, 25, 15, 5, 0], diff: [30, 50, 20] },
  practical:{ n: 'اختبار عملي', title: 'الاختبار العملي', marks: 20, time: 'ساعتان', bloom: [5, 15, 50, 20, 5, 5], diff: [25, 50, 25] },
  review:  { n: 'بنك أسئلة للمراجعة', title: 'أسئلة مراجعة', marks: 0, time: '', bloom: [25, 30, 25, 15, 5, 0], diff: [35, 40, 25] }
};
const OPT_LEN = { free: ['بحسب السؤال', ''], one: ['كلمة واحدة', 'كل خيار (الصحيح والخاطئ) كلمة واحدة فقط، مصطلح أو اسم أو رقم، بلا جمل ولا عبارات'], short: ['قصيرة: كلمة أو كلمتان', 'كل خيار (الصحيح والخاطئ) كلمة أو كلمتان فقط، مصطلح أو اسم أو رقم، بلا جمل'], medium: ['متوسطة: عبارة قصيرة', 'كل خيار عبارة قصيرة لا تتجاوز خمس كلمات'], text: ['نص: جملة كاملة', 'كل خيار (الصحيح والخاطئ) جملة كاملة مفيدة من ست كلمات إلى خمس عشرة كلمة، والخيارات متقاربة في الطول'] };
const SHORT_LEN = { word: ['كلمة أو مصطلح', 1, 'الإجابة كلمة واحدة أو مصطلح من كلمتين أو ثلاث'], phrase: ['عبارة أو سطر', 1, 'الإجابة عبارة قصيرة لا تتجاوز سطرًا واحدًا'], sentence: ['جملة أو جملتان', 2, 'الإجابة جملة أو جملتان'], list: ['تعداد (اذكر ثلاثة...)', 3, 'الإجابة تعداد لعناصر محددة العدد، ويُذكر العدد في السؤال'] };
const DIFF_PRESETS = { 'متوازن': [30, 50, 20], 'سهل غالبًا': [55, 35, 10], 'متقدم': [15, 45, 40] };
const BLOOM_PRESETS = {
  'افتراضي النوع': null,
  'مستويات دنيا': [45, 40, 15, 0, 0, 0],
  'تطبيقي': [10, 20, 45, 20, 5, 0],
  'مستويات عليا': [10, 15, 25, 25, 15, 10]
};

/* قوالب الترويسة */
const HEADER_PRESETS = {
  tvtc: {
    n: 'كلية تقنية', layout: 'standard',
    right: 'المؤسسة العامة للتدريب التقني والمهني\nالإدارة العامة للتدريب التقني والمهني بمنطقة عسير\nالكلية التقنية بأبها\nقسم تقنية الأعمال\nتخصص تقنيات محاسبية',
    meta: [['اسم المقرر', ''], ['رمز المقرر', ''], ['الفصل التدريبي', 'الأول'], ['الاختبار', '{title}'], ['يوم الاختبار', ''], ['التاريخ', '{date}'], ['زمن الاختبار', '{time}']],
    student: ['اسم المتدرب', 'الرقم التدريبي'], gradeLabel: 'الدرجة', trainerLabel: 'مدرب / منسق المقرر', personWord: 'المتدرب',
    enLines: 'KINGDOM OF SAUDI ARABIA\nTechnical and Vocational Training Corporation\nAbha College of Technology\nBusiness Technology',
    instruction: 'اختر الإجابة الملائمة لكل سؤال من الأسئلة التالية، مع تظليل إجابتك في النموذج المرفق:',
    endnote: 'انتهت الأسئلة — مع أصدق الدعاء للجميع بالتوفيق والنجاح'
  },
  institute: {
    n: 'معهد تدريب', layout: 'standard',
    right: 'المملكة العربية السعودية\nالمؤسسة العامة للتدريب التقني والمهني\nالمعهد الصناعي الثانوي بـ............\nقسم ............',
    meta: [['المقرر', ''], ['رمز المقرر', ''], ['الفصل التدريبي', ''], ['الاختبار', '{title}'], ['التاريخ', '{date}'], ['الزمن', '{time}']],
    student: ['اسم المتدرب', 'الرقم التدريبي'], gradeLabel: 'الدرجة', trainerLabel: 'المدرب', personWord: 'المتدرب',
    instruction: 'أجب عن جميع الأسئلة الآتية:', endnote: 'انتهت الأسئلة — بالتوفيق'
  },
  school: {
    n: 'مدرسة (وزارة التعليم)', layout: 'school',
    right: 'المملكة العربية السعودية\nوزارة التعليم\nإدارة التعليم بمنطقة ............\nمكتب التعليم بـ............\nمدرسة ............',
    meta: [['المادة', ''], ['الصف', ''], ['الزمن', '{time}'], ['عدد الأوراق', ''], ['اليوم', ''], ['التاريخ', '{date}']],
    student: ['اسم الطالب', 'رقم الجلوس'], gradeLabel: 'الدرجة', trainerLabel: 'معلم المادة', personWord: 'الطالب',
    titleLine: '{title} — الفصل الدراسي ............ (الدور الأول) لعام {year}هـ',
    instruction: 'استعن بالله ثم أجب عن الأسئلة الآتية، وتأكد من إجابتك قبل تسليم الورقة:',
    endnote: 'انتهت الأسئلة — تمنياتي لكم بالتوفيق والنجاح', gradeTable: true
  },
  university: {
    n: 'جامعة', layout: 'standard',
    right: 'المملكة العربية السعودية\nوزارة التعليم\nجامعة ............\nكلية ............\nقسم ............',
    meta: [['المقرر', ''], ['رمز المقرر', ''], ['الشعبة', ''], ['الفصل الدراسي', ''], ['الاختبار', '{title}'], ['التاريخ', '{date}'], ['الزمن', '{time}']],
    student: ['اسم الطالب', 'الرقم الجامعي'], gradeLabel: 'الدرجة', trainerLabel: 'أستاذ المقرر', personWord: 'الطالب',
    instruction: 'أجب عن جميع الأسئلة الآتية:', endnote: 'انتهت الأسئلة — مع التمنيات بالتوفيق'
  },
  minimal: {
    n: 'مختصرة', layout: 'minimal',
    right: '',
    meta: [['المقرر', ''], ['الزمن', '{time}'], ['الدرجة', '{marks}']],
    student: ['الاسم', 'الرقم'], gradeLabel: 'الدرجة', trainerLabel: '', personWord: 'المتدرب',
    instruction: 'أجب عن الأسئلة الآتية:', endnote: 'انتهت الأسئلة'
  }
};

function defaultHeader(key = 'tvtc') {
  const p = JSON.parse(JSON.stringify(HEADER_PRESETS[key]));
  return Object.assign({
    mode: 'preset', preset: key, logo: '', image: '', sections: '', sectionsPos: 'meta', sectionsLabel: 'الشعبة', rightAlign: 'center', trainer: '',
    building: '', room: '', ref: '', period: ''
  }, p);
}

function defaultCfg() {
  return {
    assess: 'final', totalMarks: 40, time: 'ساعتان', versions: 1, lang: 'ar',
    distMode: 'auto', totalQ: 20,
    types: {
      mcq: { on: true, count: 14, options: 4, optLen: 'free' }, tf: { on: true, count: 6 }, fill: { on: false, count: 0 },
      match: { on: false, count: 0, pairs: 5 }, order: { on: false, count: 0, items: 5 },
      short: { on: false, count: 0, len: 'word' }, calc: { on: false, count: 0 }, essay: { on: false, count: 0 }
    },
    diff: [30, 50, 20], bloom: [25, 30, 25, 15, 5, 0],
    letters: 'en', tfStyle: 'ab', grouping: 'mixed', extraPrompt: '', avoidBank: true, withExplain: true, strongDistractors: true, noNumbers: false,
    out: { cover: false, envelope: false, bubble: true, key: true, grades: false },
    fmt: defaultFmt(),
    ans: { mode: 'none', style: 'color', explain: false }
  };
}
function defaultFmt() {
  return { font: 'Noto Naskh Arabic', qSize: 12.5, oSize: 12, hSize: 10.5, lineH: 1.75, perRow: 'auto', firstPage: 0, perPage: 0, runHeader: true, pageNo: true, firstHeader: 'full', digits: 'latin' };
}
const FONTS = [
  ['Noto Naskh Arabic', 'Noto Naskh — نسخ واضح (افتراضي)'],
  ['Traditional Arabic', 'Traditional Arabic — خط ويندوز التقليدي'],
  ['Simplified Arabic', 'Simplified Arabic — خط ويندوز المبسّط'],
  ['Amiri', 'Amiri (الأميري) — نسخ كلاسيكي'],
  ['Scheherazade New', 'Scheherazade — نسخ كبير مريح'],
  ['Lateef', 'Lateef (لطيف) — نسخ رشيق'],
  ['Cairo', 'Cairo — حديث بلا زخرفة'],
  ['Tajawal', 'Tajawal — حديث خفيف'],
  ['Noto Kufi Arabic', 'Noto Kufi — كوفي حديث'],
  ['Arial', 'Arial']
];

const S = {
  doc: null,          // {name, kind:'pdf'|'text', pageCount, pages:[text]} + bytes في الذاكرة
  docBytes: null,
  units: [],          // {id,name,from,to,on,count}
  cfg: defaultCfg(),
  header: defaultHeader(),
  spec: [],           // {id,unit,type,diff,bloom,marks}
  questions: [],
  ai: { provider: 'paste', model: '', key: '' },
  step: '1'
};

const DEFAULT_MODELS = { paste: '', anthropic: 'claude-sonnet-5-5', gemini: 'gemini-2.5-flash', openai: 'gpt-5-mini', mock: '' };
const PROVIDER_NAMES = { paste: 'نسخ ولصق', anthropic: 'Claude', gemini: 'Gemini', openai: 'OpenAI', mock: 'الوضع التجريبي' };

/* ===== المواد: لكل مادة لسان وحفظ مستقل ===== */
let PID = null;                                   // المادة المفتوحة
const projKey = id => 'qgen.p.' + id;
const docKey = id => 'doc:' + id;
const newPid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function projList() { return store.get('qgen.projects', []); }
function projLabelOf(header, doc) {
  const m = (header && header.meta || []).find(r => /المقرر|المادة/.test(r[0]) && !/رمز/.test(r[0]));
  return ((m && m[1]) || (doc && doc.name ? doc.name.replace(/\.[a-z0-9]+$/i, '') : '') || 'مادة جديدة').trim();
}
function initProjects() {                         // ترحيل المشروع القديم وتحديد المادة المفتوحة
  let list = projList();
  if (!list.length) {
    const id = newPid(), old = store.get('qgen.project', null);
    if (old) { store.set(projKey(id), old); store.del('qgen.project'); }
    list = [{ id, name: old ? projLabelOf(old.header, old.doc) : 'مادة جديدة', n: old ? (old.questions || []).length : 0, created: Date.now(), updated: Date.now(), migratedDoc: !!old }];
    store.set('qgen.projects', list);
  }
  PID = store.get('qgen.active', null);
  if (!list.some(p => p.id === PID)) PID = list[0].id;
  store.set('qgen.active', PID);
}
function saveState() {
  if (!PID) initProjects();
  store.set(projKey(PID), {
    doc: S.doc ? { name: S.doc.name, kind: S.doc.kind, pageCount: S.doc.pageCount, pages: S.doc.pages.length < 400 ? S.doc.pages : [] } : null,
    units: S.units, cfg: S.cfg, header: S.header, spec: S.spec, questions: S.questions
  });
  const list = projList(), it = list.find(p => p.id === PID);
  if (it) { it.name = it.custom || projLabelOf(S.header, S.doc); it.n = S.questions.length; it.updated = Date.now(); store.set('qgen.projects', list); }
  if (typeof renderProjTabs === 'function') renderProjTabs();
}
function loadState() {
  if (!PID) initProjects();
  const p = store.get(projKey(PID), null);
  S.doc = null; S.docBytes = null; S.units = []; S.spec = []; S.questions = []; S.cfg = defaultCfg(); S.header = defaultHeader();
  if (p) {
    S.doc = p.doc; S.units = p.units || []; S.spec = p.spec || []; S.questions = p.questions || [];
    S.cfg = Object.assign(defaultCfg(), p.cfg || {});
    S.cfg.types = Object.assign(defaultCfg().types, (p.cfg || {}).types || {});
    S.cfg.out = Object.assign(defaultCfg().out, (p.cfg || {}).out || {});
    S.cfg.fmt = Object.assign(defaultFmt(), (p.cfg || {}).fmt || {});
    S.cfg.ans = Object.assign({ mode: S.cfg.assess === 'review' ? 'mark' : 'none', style: 'color', explain: S.cfg.assess === 'review' }, (p.cfg || {}).ans || {});
    S.header = Object.assign(defaultHeader(), p.header || {});
  }
  S.ai = Object.assign(S.ai, store.get('qgen.ai', {}));
  if (!S.ai.model) S.ai.model = DEFAULT_MODELS[S.ai.provider] || '';
}
function courseKey() {
  const m = (S.header.meta || []).find(r => /المقرر|المادة/.test(r[0]) && !/رمز/.test(r[0]));
  const code = (S.header.meta || []).find(r => /رمز/.test(r[0]));
  return ((m && m[1]) || (S.doc && S.doc.name) || 'مقرر بلا اسم').trim() + ((code && code[1]) ? ' — ' + code[1].trim() : '');
}
