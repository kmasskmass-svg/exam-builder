/* الاتصال بخدمات الذكاء الاصطناعي من المتصفح مباشرة */
const MAX_PDF_PAGES = { paste: 100, anthropic: 100, gemini: 500, openai: 0 };
const MAX_TEXT_CHARS = 150000;

async function callModel({ system, prompt, pdfBytes = null, text = null, maxTokens = 16000, json = true }) {
  const { provider, model, key } = S.ai;
  if (provider === 'mock') throw new Error('mock');
  if (provider === 'paste') return await pasteDialog({ system, prompt, pdfBytes, text, json });
  if (!key) throw new Error('أضف مفتاح API من «الإعدادات» أولًا، أو اختر الوضع التجريبي.');
  const userText = (text ? `نص المحتوى التعليمي:\n<<<\n${text}\n>>>\n\n` : '') + prompt;
  let res, data, attempt = 0;
  while (true) {
    attempt++;
    try {
      if (provider === 'anthropic') {
        const content = [];
        if (pdfBytes) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: bytesToBase64(pdfBytes) } });
        content.push({ type: 'text', text: userText });
        res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: model || DEFAULT_MODELS.anthropic, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] })
        });
        data = await res.json().catch(() => ({}));
        if (res.ok) return (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
      } else if (provider === 'gemini') {
        const parts = [];
        if (pdfBytes) parts.push({ inline_data: { mime_type: 'application/pdf', data: bytesToBase64(pdfBytes) } });
        parts.push({ text: userText });
        const m = model || DEFAULT_MODELS.gemini;
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts }],
            generationConfig: Object.assign({ maxOutputTokens: Math.max(maxTokens, 8192), temperature: 0.7 }, json ? { responseMimeType: 'application/json' } : {})
          })
        });
        data = await res.json().catch(() => ({}));
        if (res.ok) return ((((data.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('');
      } else if (provider === 'openai') {
        res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + key },
          body: JSON.stringify(Object.assign({ model: model || DEFAULT_MODELS.openai, messages: [{ role: 'system', content: system }, { role: 'user', content: userText }] }, json ? { response_format: { type: 'json_object' } } : {}))
        });
        data = await res.json().catch(() => ({}));
        if (res.ok) return ((data.choices || [])[0] || {}).message?.content || '';
      }
    } catch (e) {
      if (attempt < 2) { await sleep(2000); continue; }
      throw new Error('تعذّر الاتصال بالخدمة: ' + e.message);
    }
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 3) { await sleep(attempt * 8000); continue; }
    const msg = (data.error && (data.error.message || data.error)) || res.statusText;
    if (res.status === 401 || res.status === 403) throw new Error('المفتاح غير صحيح أو لا يملك صلاحية: ' + msg);
    throw new Error(`خطأ من الخدمة (${res.status}): ${msg}`);
  }
}

/* تجهيز المحتوى المرسل لوحدة أو أكثر */
async function contentFor(units) {
  const ranges = units.map(u => [u.from, u.to]);
  const pagesN = ranges.reduce((a, [x, y]) => a + (y - x + 1), 0);
  const canPdf = S.doc.kind === 'pdf' && S.docBytes && MAX_PDF_PAGES[S.ai.provider] > 0;
  if (canPdf) {
    let rs = ranges, lim = MAX_PDF_PAGES[S.ai.provider];
    if (pagesN > lim) { // اقتطاع متوازن إذا تجاوز الحد
      const ratio = lim / pagesN; rs = ranges.map(([a, b]) => [a, Math.max(a, a + Math.floor((b - a + 1) * ratio) - 1)]);
    }
    let cur = 1;
    const map = rs.map(([a, b], i) => { const len = b - a + 1; const line = `- الصفحات ${cur}–${cur + len - 1} من الملف المرفق = «${units[i].name}» (الصفحات ${a}–${b} في الملف الأصلي)`; cur += len; return line; }).join('\n');
    return { pdfBytes: await pdfSubset(S.docBytes, rs), map, note: pagesN > lim ? `أُرسلت ${lim} صفحة فقط من ${pagesN} بسبب حد الخدمة.` : '' };
  }
  let t = '';
  ranges.forEach(([a, b]) => { for (let i = a; i <= b; i++) t += `\n[صفحة ${i}]\n` + (S.doc.pages[i - 1] || ''); });
  if (!t.trim()) throw new Error('لا يوجد نص محفوظ للمنهج. أعد رفع الملف.');
  const map = units.map(u => `- «${u.name}»: من [صفحة ${u.from}] إلى [صفحة ${u.to}] في النص`).join('\n');
  return { text: t.slice(0, MAX_TEXT_CHARS), map, note: t.length > MAX_TEXT_CHARS ? 'اقتُطع النص بسبب طوله.' : '' };
}

const LANG_RULE = {
  ar: 'اكتب الأسئلة والخيارات بالعربية الفصحى السليمة.',
  en: 'Write all questions, options and answers in clear English.',
  mix: 'اكتب الأسئلة بالعربية، واذكر المصطلحات التقنية بالإنجليزية بين قوسين عند أول ورودها كما في المنهج.'
};

/* قواعد بناء الأسئلة: مستمدة من المعايير الدولية في القياس والتقويم
   - Haladyna, Downing & Rodriguez (2002): 31 قاعدة محكّمة لكتابة أسئلة الاختيار من متعدد
   - NBME Item-Writing Guide (2021): قاعدة «تغطية الخيارات» وعيوب الأسئلة الفنية
   - تصنيف بلوم المعدّل (Anderson & Krathwohl, 2001)
   - Standards for Educational and Psychological Testing (AERA, APA, NCME, 2014) */
const ITEM_RULES = `أولًا: قواعد المحتوى
1. كل سؤال يقيس هدفًا واحدًا مهمًا من المحتوى المرفق ومستوى معرفيًا واحدًا كما في جدول المواصفات؛ لا أسئلة في تفاصيل هامشية أو معلومات تافهة.
2. لا معلومة من خارج المحتوى المرفق، ولا سؤال قائم على رأي شخصي، ولا سؤال خادع يوقع الطالب بالصياغة لا بالمعرفة.
3. الأسئلة مستقلة: لا يكشف سؤال إجابة سؤال آخر، ولا يعتمد حله على حل غيره.
4. للمستويات العليا (تطبيق فما فوق) استعمل موقفًا أو مثالًا جديدًا من الحياة أو بيئة العمل، وأعد صياغة لغة المنهج بدل نسخها حرفيًا حتى لا يقيس السؤال الحفظ فقط.
5. مفردات وصياغة بمستوى الطلاب، وجمل قصيرة تقلل زمن القراءة، ولغة سليمة نحوًا وإملاءً.

ثانيًا: رأس السؤال (الجذع)
6. الفكرة كاملة في الرأس: قاعدة «تغطية الخيارات»؛ لو غُطّيت الخيارات أمكن للعارف أن يجيب من الرأس وحده.
7. صياغة مثبتة. تجنّب النفي، وإن لزم فاكتب كلمة النفي هكذا **ليس** أو **إلا**. ولا نفي مزدوج.
8. لا حشو ولا معلومات زائدة لا يحتاجها الحل، ولا تكرار لكلمات يمكن نقلها من الخيارات إلى الرأس.

ثالثًا: الخيارات في الاختيار من متعدد
9. إجابة صحيحة واحدة فقط بلا خلاف، أو «أفضل إجابة» واضحة إن كان السؤال من هذا النوع.
10. الخيارات متجانسة: من فئة واحدة (كلها أنواع تكاليف، أو كلها أرقام، أو كلها تعريفات).
11. متقاربة في الطول والتركيب والدقة؛ لا تكن الإجابة الصحيحة أطول أو أكثر تفصيلًا أو تحفظًا من غيرها.
12. مستقلة غير متداخلة: لا يتضمن خيار خيارًا آخر، ولا خياران مترادفان، ولا خياران متضادان يكشفان أن أحدهما الصحيح.
13. رتّب الخيارات ترتيبًا منطقيًا إن كانت أرقامًا (تصاعديًا) أو مراحل زمنية، وإلا فبلا نمط.
14. لا «جميع ما سبق»، ولا «لا شيء مما سبق» إلا نادرًا جدًا، ولا الخيارات المركّبة مثل «أ و ب معًا».
15. لا أدلة لفظية: لا تتكرر في الإجابة الصحيحة وحدها كلمة من الرأس، ولا توافق نحوي يكشفها دون غيرها، ولا كلمات مطلقة مثل «دائمًا، أبدًا، فقط، جميع» في الخيارات الخاطئة، ولا كلمات مبهمة مثل «غالبًا، أحيانًا».
16. المشتتات (الخيارات الخاطئة) معقولة ومقنعة: من المنهج نفسه، وتمثل أخطاء الطلاب الشائعة أو خلطًا متوقعًا بين مفهومين متشابهين؛ وفي المسائل أرقام ناتجة عن أخطاء حسابية شائعة. لا خيار مضحك أو مستحيل أو واضح الخطأ.
17. وزّع موضع الإجابة الصحيحة بين الخيارات توزيعًا متوازنًا عبر الاختبار. ولا تضع حروف الخيارات داخل نصها.

رابعًا: الأنواع الأخرى
18. صح وخطأ: عبارة واحدة قاطعة الصحة أو الخطأ، تقيس فكرة واحدة، بلا نفي مزدوج ولا كلمات مطلقة أو مبهمة تكشف الإجابة، والعبارات الصحيحة والخاطئة متقاربة العدد والطول.
19. ملء الفراغ: فراغ واحد (أو فراغان على الأكثر) لكلمة مفتاحية لا لكلمة ثانوية، في آخر الجملة غالبًا، وإجابته محددة لا تحتمل أكثر من صياغة.
20. الربط: قائمتان متجانستان قصيرتان، التعليمات تبين أساس الربط، ولا أدلة نحوية بين العمودين.
21. الترتيب: عناصر لها ترتيب واحد صحيح متفق عليه في المحتوى.
22. الإجابة القصيرة والمقالي والمسائل: سؤال محدد يبين المطلوب وحدوده (مثل: اذكر ثلاثة، قارن من حيث...)، مع إجابة نموذجية وخطوات حل تُعين على التصحيح.

خامسًا: المستوى المعرفي والصعوبة
23. التزم بمستوى بلوم المطلوب لكل خانة: تذكّر=استرجاع تعريف أو حقيقة، فهم=تفسير أو تمييز أو تصنيف، تطبيق=استعمال قاعدة أو حساب في موقف، تحليل=مقارنة أو استنتاج علاقة، تقويم=حكم مبرر أو اختيار أفضل بديل، إبداع=تصميم أو اقتراح حل.
24. صعوبة حقيقية لا مصطنعة: سهل=مباشر من النص، متوسط=يحتاج ربطًا أو خطوة، صعب=يحتاج عدة خطوات أو تمييزًا دقيقًا. لا تُصنع الصعوبة بالغموض أو طول القراءة أو الخيارات المعقدة.

سادسًا: العدالة والدقة
25. لا تحيز ولا مضمون مسيء لأي فئة، ولا سياقات تفترض خلفية خاصة لا يملكها كل الطلاب.
26. تحقق علميًا من كل إجابة، وأعد حساب كل مسألة خطوة خطوة قبل اعتمادها.`;

const SELF_CHECK = `قبل اعتماد كل سؤال راجعه بهذه القائمة، وأعد كتابته إن أخفق في بند:
□ يقيس هدفًا واحدًا من المحتوى المرفق بالمستوى والصعوبة المطلوبين.
□ يُجاب من الرأس وحده لو غُطّيت الخيارات.
□ له إجابة صحيحة واحدة لا يُختلف فيها، وقد تحققت منها.
□ لا يستطيع من لم يذاكر استبعاد أي خيار بالحدس أو الطول أو الصياغة أو التوافق النحوي.
□ لا يكشف سؤالًا آخر ولا ينكشف به.`;

function systemPrompt() {
  return `أنت خبير قياس وتقويم وبناء اختبارات في التعليم العام والجامعي والتقني، تلتزم بالمعايير الدولية لكتابة الأسئلة: قواعد Haladyna وDowning وRodriguez لكتابة أسئلة الاختيار من متعدد، ودليل NBME لكتابة الأسئلة وعيوبها الفنية، وتصنيف بلوم المعدّل، ومعايير الاختبارات التربوية والنفسية (AERA/APA/NCME).
تبني الأسئلة من المحتوى التعليمي المرفق فقط.

${ITEM_RULES}

${SELF_CHECK}

اذكر مرجع كل سؤال (رقم الصفحة أو عنوان الموضوع) في الحقل ref.
أعد JSON صالحًا فقط بلا أي نص قبله أو بعده.`;
}

function slotLine(s, i, withUnit = false) {
  const t = S.cfg.types[s.type] || {};
  let extra = '';
  if (s.type === 'mcq') extra = `، عدد الخيارات ${t.options || 4}` + (OPT_LEN[t.optLen] && OPT_LEN[t.optLen][1] ? `، ${OPT_LEN[t.optLen][1]}` : '');
  if (s.type === 'match') extra = `، عدد الأزواج ${t.pairs || 5}`;
  if (s.type === 'short') extra = `، ${(SHORT_LEN[t.len] || SHORT_LEN.word)[2]}`;
  if (s.type === 'order') extra = `، عدد العناصر ${t.items || 5}`;
  return `${i + 1}) slot="${s.id}"${withUnit ? ` الوحدة=«${unitName(s.unit)}»` : ''} النوع=${s.type} (${QTYPES[s.type].name})${extra}، الصعوبة=${diffName(s.diff)}، بلوم=${bloomName(s.bloom)}`;
}

const SCHEMA_HELP = `صيغة الرد:
{"warnings":["تنبيه اختياري عن المحتوى"],"questions":[ { "slot":"معرّف الخانة", "type":"mcq|tf|fill|match|order|short|calc|essay", "stem":"نص السؤال",
 "options":["..."], "answer":0,            // mcq: رقم الخيار الصحيح بدءًا من 0
 "answer":true,                           // tf: true للصحيحة و false للخاطئة، والعبارة في stem
 "answers":["..."],                       // fill: stem يحتوي فراغًا ____ لكل إجابة، بالترتيب
 "pairs":[{"a":"...","b":"..."}],          // match: a في العمود (أ) و b ما يقابله
 "items":["..."],                         // order: العناصر بترتيبها الصحيح
 "answerText":"...",                      // short/calc/essay: الإجابة النموذجية أو خطوات الحل
 "ref":"ص 12 — عنوان الموضوع", "explanation":"شرح مختصر لسبب صحة الإجابة" } ]}`;

async function aiGenerateBatch(unitName, units, slots, avoid = []) {
  const c = await contentFor(units);
  const cfg = S.cfg;
  const prompt = `خريطة المحتوى المرفق:
${c.map}
ولّد كل سؤال من صفحات وحدته المذكورة في خانته فقط.
إن وجدت صفحات وحدة لا تطابق اسمها أو لا تحوي محتواها، فلا تخترع معلومات: ولّد السؤال من الصفحات الموجودة لتلك الوحدة، واكتب تنبيهًا قصيرًا في الحقل warnings (لا في explanation).

ولّد ${slots.length} سؤالًا من محتوى «${unitName}» المرفق، سؤالًا واحدًا لكل خانة بالترتيب والمواصفات الآتية:
${slots.map((s, i) => slotLine(s, i, units.length > 1)).join('\n')}

نوع التقييم: ${ASSESS[cfg.assess].n}.
${LANG_RULE[cfg.lang]}
${cfg.withExplain ? 'اكتب شرحًا مختصرًا في explanation.' : 'اترك explanation فارغًا.'}
${cfg.strongDistractors !== false ? `مطلب أساسي من المعلم: اجعل الخيارات الخاطئة قوية جدًا، متقاربة مع الإجابة الصحيحة ومنطقية ومن المنهج نفسه، بحيث لا يستطيع الطالب تمييز الصواب من الخطأ إلا إذا ذاكر الدرس. قبل أن تكتب كل سؤال اختيار من متعدد، اسأل نفسك: هل يمكن لمن لم يذاكر أن يستبعد خيارًا بالحدس أو بطول العبارة؟ إن أمكن فأعد صياغة الخيارات.` : ''}
${cfg.noNumbers ? 'مطلب من المعلم: لا تضع أي رقم (0-9 أو ٠-٩) في نص السؤال ولا في الخيارات ولا في الإجابات، ولا تكتب مسائل حسابية ولا نسبًا ولا تواريخ ولا أعدادًا؛ اسأل عن المفاهيم والتعريفات والخصائص والعلاقات بالكلمات. وإن كانت خانة من نوع calc فاجعلها اختيارًا من متعدد بلا أرقام.' : ''}
${cfg.extraPrompt ? 'تعليمات المعلم: ' + cfg.extraPrompt : ''}
${avoid.length ? 'لا تكرر هذه الأسئلة ولا ما يشبهها في المعنى:\n- ' + avoid.slice(0, 60).map(s => s.slice(0, 140)).join('\n- ') : ''}

${SCHEMA_HELP}`;
  const raw = await callModel({ system: systemPrompt(), prompt, pdfBytes: c.pdfBytes, text: c.text, maxTokens: Math.min(32000, 1500 + slots.length * 900) });
  const j = parseJSONLoose(raw);
  return { questions: (j.questions || j || []), note: [c.note].concat(j.warnings || []).filter(Boolean).join(' ') };
}

async function aiDetectUnits() {
  const d = S.doc;
  let prompt = `هذا منهج أو حقيبة تدريبية عدد صفحاته ${d.pageCount}. استخرج وحداتها (أو فصولها/أبوابها/جداراتها) الرئيسة بالترتيب، مع صفحة البداية والنهاية لكل وحدة.
مهم: أرقام الصفحات هي ترتيب الصفحة داخل الملف (الصفحة الأولى في الملف = 1)، لا الرقم المطبوع في تذييلها. استبعد الغلاف والمقدمة والفهرس والمراجع من الوحدات.
أعد JSON فقط: {"units":[{"name":"الوحدة الأولى: ...","from":5,"to":30}]}`;
  let pdfBytes = null, text = null;
  if (d.kind === 'pdf' && S.docBytes && MAX_PDF_PAGES[S.ai.provider] > 0) {
    const lim = MAX_PDF_PAGES[S.ai.provider];
    pdfBytes = d.pageCount <= lim ? S.docBytes : await pdfSubset(S.docBytes, [[1, lim]]);
    if (d.pageCount > lim) prompt += `\nأُرسلت أول ${lim} صفحة فقط. استنتج بقية الوحدات من الفهرس إن وُجد، فإن لم يمكن فاجعل نهاية آخر وحدة ${d.pageCount}.`;
  } else {
    text = d.pages.map((p, i) => `[صفحة ${i + 1}] ` + p.slice(0, 350).replace(/\n/g, ' ')).join('\n').slice(0, MAX_TEXT_CHARS);
  }
  const raw = await callModel({ system: 'أنت مساعد دقيق يحلل بنية المناهج والحقائب التدريبية ويعيد JSON فقط.', prompt, pdfBytes, text, maxTokens: 4000 });
  const j = parseJSONLoose(raw);
  return (j.units || []).map(u => ({ id: uid(), name: String(u.name || '').slice(0, 120), from: clamp(parseInt(u.from) || 1, 1, d.pageCount), to: clamp(parseInt(u.to) || d.pageCount, 1, d.pageCount), on: true, count: 0 }));
}

async function aiReview(questions) {
  const slim = questions.map((q, i) => ({ n: i + 1, id: q.id, type: q.type, stem: q.stem, options: q.options, answer: q.answer, answers: q.answers, pairs: q.pairs, items: q.items, answerText: q.answerText, bloom: bloomName(q.bloom), difficulty: diffName(q.diff) }));
  const prompt = `راجع أسئلة الاختبار الآتية مراجعة محكّم قياس وتقويم متخصص في المادة، وافحص كل سؤال بندًا بندًا وفق هذه القواعد الدولية (Haladyna وآخرون 2002، ودليل NBME، وتصنيف بلوم المعدّل):
${ITEM_RULES}

وركّز خاصة على:
- صحة الإجابة المعتمدة علميًا وحسابيًا (أعد حساب المسائل)، ووجود أكثر من إجابة صحيحة أو عدمها.
- قاعدة «تغطية الخيارات»، والعيوب الفنية التي تفيد الطالب الحاذق في الاختبارات دون معرفة: طول الإجابة الصحيحة، تكرار كلمة من الرأس، التوافق النحوي، الكلمات المطلقة، تقارب خيارين أو تضادهما، الخيارات المركبة.
- العيوب التي تضيف صعوبة لا علاقة لها بالمعرفة: الغموض، النفي، طول القراءة، الخيارات المعقدة.
- جودة المشتتات: هل هي من المنهج نفسه وقريبة ومقنعة، أم يمكن تمييز الصحيح دون مذاكرة؟ واقترح مشتتات أقوى عند الضعف.
- تطابق السؤال مع مستوى بلوم والصعوبة المعلنين، والتكرار أو تداخل الأسئلة.
اذكر في issue رقم القاعدة المخالفة واسم العيب.
لا تذكر الأسئلة السليمة. لكل سؤال فيه مشكلة أعد: رقمه n، ومعرّفه id، وخطورتها severity (high|medium|low)، ووصف المشكلة issue، واقتراح الإصلاح suggestion، والسؤال بعد الإصلاح fixed بالصيغة نفسها للحقول (stem, options, answer, answers, pairs, items, answerText) إن أمكن.
أعد JSON فقط: {"summary":"تقييم عام في سطرين","issues":[...]}
الأسئلة:
${JSON.stringify(slim)}`;
  const raw = await callModel({ system: 'أنت محكّم اختبارات خبير، دقيق وموجز، تعيد JSON فقط.', prompt, maxTokens: 12000 });
  return parseJSONLoose(raw);
}

/* ===== الوضع التجريبي: أسئلة شكلية من جمل الحقيبة لتجربة الواجهة ===== */
function mockQuestions(units, slots) {
  const sentences = [];
  units.forEach(u => { for (let i = u.from; i <= u.to; i++) (S.doc.pages[i - 1] || '').split(/[.؟!\n]/).map(s => s.trim()).filter(s => s.length > 25 && s.length < 160).forEach(s => sentences.push({ s, p: i })); });
  if (!sentences.length) sentences.push({ s: 'جملة تجريبية من المحتوى التعليمي لتوضيح شكل السؤال', p: units[0].from });
  const pick = (k) => sentences[(k * 7 + 3) % sentences.length];
  return slots.map((sl, k) => {
    const x = pick(k), words = x.s.split(' ');
    const q = { slot: sl.id, type: sl.type, ref: 'ص ' + x.p, explanation: 'شرح تجريبي.' };
    const n = (S.cfg.types.mcq.options || 4);
    switch (sl.type) {
      case 'mcq': q.stem = '(تجريبي) ' + words.slice(0, 8).join(' ') + '...؟'; q.options = Array.from({ length: n }, (_, i) => 'خيار ' + (i + 1) + ': ' + (pick(k + i + 1).s.split(' ').slice(0, 5).join(' '))); q.answer = k % n; break;
      case 'tf': q.stem = '(تجريبي) ' + x.s; q.answer = k % 2 === 0; break;
      case 'fill': { const w = words[Math.min(3, words.length - 1)]; q.stem = '(تجريبي) ' + x.s.replace(w, '______'); q.answers = [w]; break; }
      case 'match': q.stem = 'صِل كل مصطلح بما يناسبه'; q.pairs = Array.from({ length: S.cfg.types.match.pairs || 4 }, (_, i) => ({ a: 'مصطلح ' + (i + 1), b: pick(k + i).s.split(' ').slice(0, 6).join(' ') })); break;
      case 'order': q.stem = 'رتّب الخطوات الآتية'; q.items = Array.from({ length: S.cfg.types.order.items || 4 }, (_, i) => 'الخطوة ' + (i + 1) + ': ' + pick(k + i).s.split(' ').slice(0, 5).join(' ')); break;
      case 'calc': q.stem = '(تجريبي) إذا كانت التكاليف الثابتة 80000 ريال وسعر بيع الوحدة 10 ريالات والتكلفة المتغيرة 6 ريالات، فاحسب نقطة التعادل بالوحدات.'; q.answerText = 'هامش المساهمة = 10 − 6 = 4 ريالات؛ نقطة التعادل = 80000 ÷ 4 = 20000 وحدة.'; break;
      default: q.stem = '(تجريبي) اشرح: ' + words.slice(0, 7).join(' ') + '.'; q.answerText = x.s;
    }
    return q;
  });
}

/* ===== وضع النسخ واللصق: بلا مفتاح، مع أي مساعد ذكاء اصطناعي في المتصفح ===== */
const PASTE_EMBED_LIMIT = 12000;
function pasteDialog({ system, prompt, pdfBytes, text, json }) {
  return new Promise((resolve, reject) => {
    const dlg = $('#pasteDlg');
    const fileName = 'محتوى المنهج' + (pdfBytes ? '.pdf' : '.txt');
    const needFile = !!pdfBytes || (text && text.length > PASTE_EMBED_LIMIT);
    const content = !text ? '' : (needFile ? `المحتوى التعليمي في الملف المرفق «${fileName}».\n\n` : `نص المحتوى التعليمي:\n<<<\n${text}\n>>>\n\n`);
    const full = `${system}\n\n${pdfBytes ? `المحتوى التعليمي في ملف PDF المرفق «${fileName}».\n\n` : content}${prompt}\n\n${json ? 'مهم: أعد الرد كتلة JSON واحدة فقط بالصيغة المطلوبة، بلا شرح قبلها أو بعدها.' : ''}`;
    $('#pasteFileStep').hidden = !needFile;
    $('#pastePrompt').value = full;
    $('#pasteReply').value = ''; $('#pasteErr').textContent = '';
    $('#pasteStepNo2').textContent = needFile ? '٢' : '١'; $('#pasteStepNo3').textContent = needFile ? '٣' : '٢';
    dlg.hidden = false; document.body.style.overflow = 'hidden';
    const close = () => { dlg.hidden = true; document.body.style.overflow = ''; $('#pasteOk').onclick = $('#pasteCancel').onclick = $('#pasteDl').onclick = $('#pasteCopy').onclick = null; };
    $('#pasteDl').onclick = () => download(fileName, pdfBytes ? new Blob([pdfBytes], { type: 'application/pdf' }) : new Blob([text], { type: 'text/plain;charset=utf-8' }));
    $('#pasteCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(full); } catch (e) { $('#pastePrompt').select(); document.execCommand('copy'); }
      $('#pasteCopy').textContent = '✓ نُسخ'; setTimeout(() => $('#pasteCopy').textContent = 'نسخ الطلب', 1800);
    };
    $('#pasteOk').onclick = () => {
      const v = $('#pasteReply').value.trim();
      if (!v) { $('#pasteErr').textContent = 'الصق رد المساعد أولًا.'; return; }
      if (json) { try { parseJSONLoose(v); } catch (e) { $('#pasteErr').textContent = 'الرد ليس JSON صالحًا. تأكد أنك نسخت الرد كاملًا، أو اطلب من المساعد: «أعد الرد JSON فقط».'; return; } }
      close(); resolve(v);
    };
    $('#pasteCancel').onclick = () => { close(); reject(new Error('أُلغيت العملية')); };
  });
}

/* ===== الحل التفصيلي للطلاب ===== */
async function aiDetails(questions) {
  const slim = questions.map(q => ({ id: q.id, type: q.type, stem: q.stem, options: q.options, answer: q.answer, answers: q.answers, pairs: q.pairs, items: q.items, answerText: q.answerText, ref: q.ref }));
  const units = S.units.filter(u => questions.some(q => q.unit === u.id) && u.to >= u.from);
  let c = {};
  if (S.doc && units.length) { try { c = await contentFor(units); } catch (e) { c = {}; } }
  const prompt = `${c.map ? 'خريطة المحتوى المرفق:\n' + c.map + '\n\n' : ''}اكتب حلًا تفصيليًا لكل سؤال من الأسئلة الآتية، موجّهًا إلى طالب يذاكر وحده، معتمدًا على المحتوى التعليمي المرفق إن وُجد.
مواصفات الحل:
- ابدأ بالإجابة الصحيحة صراحة، ثم اشرح لماذا هي الصحيحة بالرجوع إلى المفهوم أو القاعدة في المحتوى.
- في الاختيار من متعدد: بيّن لماذا كل خيار من الخيارات الأخرى خاطئ، خيارًا خيارًا، وما الخلط الذي يقع فيه من يختاره.
- في صح وخطأ: إن كانت العبارة خاطئة فاكتب صيغتها الصحيحة.
- في المسائل: خطوات الحل مرقّمة، مع القانون المستعمل وكل عملية حسابية، ثم الناتج بوحدته. وتحقق من الحساب.
- في الربط والترتيب وملء الفراغ: علّل كل زوج أو موضع أو فراغ باختصار.
- في المقالي والإجابة القصيرة: عناصر الإجابة النموذجية مرتبة، وما يُكافأ عليه الطالب.
- اختم بسطر «تذكّر:» فيه فكرة أو قاعدة تساعد على الحفظ.
- لغة عربية واضحة، بلا حشو، في 4 إلى 10 أسطر للسؤال، واستعمل سطرًا جديدًا لكل خطوة أو خيار.
- لا تغيّر الإجابة المعتمدة. إن رأيت أنها خاطئة فاكتب في أول الحل: «تنبيه للمعلم: ...» واشرح السبب.
أعد JSON فقط: {"items":[{"id":"معرّف السؤال","detail":"نص الحل"}]}
الأسئلة:
${JSON.stringify(slim)}`;
  const raw = await callModel({ system: 'أنت معلم خبير في المادة ومؤلف كتب مراجعة، تكتب حلولًا تعليمية دقيقة واضحة، وتعيد JSON فقط.', prompt, pdfBytes: c.pdfBytes, text: c.text, maxTokens: Math.min(32000, 1500 + questions.length * 700) });
  const j = parseJSONLoose(raw);
  return j.items || [];
}
