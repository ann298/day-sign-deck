#!/usr/bin/env node
// гейт колоды по style.md: без модели, одинаково каждый раз.
// node deck-check.mjs deck.html
import fs from 'node:fs';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.log('✗ укажи путь к .html колоды'); process.exit(2); }
const html = fs.readFileSync(file, 'utf8');
const out = [];
const warn = [];

// режим колоды: <meta name="deck-mode" content="…">, без мета – базовая библия
const MODES = {
  base: { light: false, words: 60, tokens: true },
  // style.md: не больше 4 цветов в :root, остальное – color-mix; без градиентов; до 70 слов – с примерами
  personal: { light: true, words: 70, tokens: true, maxColors: 4, noGradient: true },
};
const modeName = (/<meta\s+name="deck-mode"\s+content="([^"]+)"/.exec(html) || [, 'base'])[1];
const mode = MODES[modeName];
if (!mode) { console.log(`✗ неизвестный режим «${modeName}», есть: ${Object.keys(MODES).join(', ')}`); process.exit(1); }

const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;

// оформление страницы
if (!/<title>[^<]{2,}<\/title>/.test(html)) out.push('нет <title>');
if (!/<html[^>]*\blang=/.test(html)) out.push('нет lang у <html>');

// токены: hex, rgb и шрифт – только внутри :root
const style = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const rootBlock = (/:root\s*\{([\s\S]*?)\}/.exec(style) || [, ''])[1];
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const outsideRoot = noComments(style.replace(/:root\s*\{[\s\S]*?\}/, '')) + '\n' + html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
for (const t of mode.need || ['--paper', '--ink', '--muted', '--line', '--accent', '--mono']) if (!rootBlock.includes(t)) out.push(`в :root нет токена ${t}`);
if (mode.tokens) {
  const hex = outsideRoot.match(/#[0-9a-fA-F]{3,8}\b(?![-\w])/g)?.filter((h) => !/^#(ar|[a-z]+-)/.test(h)) || [];
  if (hex.length) out.push(`цвет вне токенов: ${[...new Set(hex)].slice(0, 5).join(' ')}`);
  if (/\b(rgba?|hsla?)\(/.test(outsideRoot)) out.push('rgb/hsl вне токенов');
  for (const m of outsideRoot.matchAll(/font-family\s*:\s*([^;}"]+)/g)) if (!/var\(--(mono|display|f|ar)\)|inherit/.test(m[1])) out.push(`шрифт вне токена: ${m[1].trim()}`);
}
if (!mode.light && /linear-gradient|radial-gradient|box-shadow|text-shadow/.test(outsideRoot)) out.push('градиент или тень – библия запрещает');
if (mode.light && /text-shadow/.test(outsideRoot)) out.push('тень или свечение у текста запрещены');
if (mode.noGradient && /linear-gradient|radial-gradient|conic-gradient/.test(outsideRoot)) out.push('градиент – в этом режиме запрещён');
if (mode.maxColors) {
  const base = [...new Set((rootBlock.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toUpperCase()))];
  if (base.length > mode.maxColors) out.push(`цветов ${base.length} > ${mode.maxColors}: ${base.join(' ')} – остальное только прозрачностью через color-mix`);
}

// внешние скрипты – только разрешённые CDN
for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) if (!/^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net\/npm\/|unpkg\.com)\//.test(m[1])) out.push(`внешний скрипт не из списка: ${m[1]}`);

// слайды
const slideRe = mode.anySection ? /<section\b[^>]*>([\s\S]*?)<\/section>/g : /<section[^>]*class="[^"]*\bslide\b[^"]*"[^>]*>([\s\S]*?)<\/section>/g;
const slides = [...html.matchAll(slideRe)].map((m) => m[1]);
if (!slides.length) out.push(mode.anySection ? 'нет ни одного <section>' : 'нет ни одного <section class="slide">');
slides.forEach((s, i) => {
  const n = i + 1;
  const h = /<h([12])[^>]*>([\s\S]*?)<\/h\1>/.exec(s);
  const soft = mode.soft ? warn : out;
  if (!h) { soft.push(`слайд ${n}: нет h1/h2`); }
  else if (strip(h[2]).length > 60) soft.push(`слайд ${n}: заголовок ${strip(h[2]).length} знаков > 60`);
  const body = s.replace(/<aside[^>]*class="[^"]*\bnotes\b[^"]*"[\s\S]*?<\/aside>/g, '')
    .replace(/<div[^>]*class="[^"]*\btm\b[^"]*"[^>]*>[\s\S]*?<\/div>/g, '') // телеметрия – рамка, не текст
    .replace(/<h[12][\s\S]*?<\/h[12]>/g, '');
  const counted = mode.soft ? body.replace(/<table[\s\S]*?<\/table>/g, '').replace(/<ol[\s\S]*?<\/ol>/g, '') : body; // таблицы и нумерованные строки не в счёт
  const w = words(strip(counted));
  if (w > mode.words) soft.push(`слайд ${n}: ${w} слов > ${mode.words}, унеси в notes`);
});

// конфиденциальность: весь текст, включая заметки
const text = strip(html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, ''));
const money = text.match(/([$€£₽]\s?\d[\d\s.,]*\s?(k|m|млн|тыс|млрд)?|\d[\d\s.,]*\s?(k|m|млн|тыс|млрд)?\s?([$€£₽]|руб|eur|usd|доллар|евро))/gi);
if (money) (mode.soft ? warn : out).push(`суммы с валютой – проверь, можно ли их показывать наружу: ${[...new Set(money.map((x) => x.trim()))].slice(0, 3).join(' · ')}`);
if (/\b\d{1,3}([.,]\d+)?\s?%\s*(дол|акци|equity|share)/i.test(text)) out.push('доли в процентах');
if (/\b(private|T3|T4)\b/.test(text)) out.push('в тексте private / T3 / T4');
if (/\[\[[^\]]+\]\]/.test(text)) out.push('внутренние ссылки [[…]]');

if (warn.length) console.log(warn.map((s) => '⚠ ' + s).join('\n'));
console.log(out.length ? out.map((s) => '✗ ' + s).join('\n') : `✓ ${slides.length} слайдов · режим ${modeName} · по библии`);
process.exit(out.length ? 1 : 0);
