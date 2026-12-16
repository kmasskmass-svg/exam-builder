/* خدمة العمل دون اتصال: تحفظ ملفات التطبيق ومكتباته بعد أول فتح */
const VERSION = 'qgen-v46';
const CORE = [
  './', './index.html', './app.html', './guide.html', './study.html', './study-guide.html', './lms-guide.html', './manifest.webmanifest', './config.js',
  './css/style.css',
  './js/util.js', './js/state.js', './js/extract.js', './js/ai.js', './js/blueprint.js', './js/render.js', './js/exporters.js', './js/import.js', './js/app.js', './assets/logo-tvtc.jpg', './assets/logo-2030.jpg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/favicon-32.png', './icons/apple-touch-icon.png'
];
const CDN = /(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
const AI = /(api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.openai\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (AI.test(url.hostname)) return;                      // طلبات الذكاء الاصطناعي لا تُحفظ
  if (/\.(mp4|webm)$/i.test(url.pathname)) return;             // الفيديو لا يُحفظ في ذاكرة التطبيق
  if (url.origin === self.location.origin) {
    // الشبكة أولًا ليصل كل تحديث فورًا، والمحفوظ عند انقطاع الاتصال
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match(new URL(req.url).pathname.endsWith('guide.html') ? './guide.html' : './app.html'))));
    return;
  }
  if (CDN.test(url.hostname)) {
    // المكتبات والخطوط: المحفوظ أولًا، مع تحديثه في الخلفية
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});
