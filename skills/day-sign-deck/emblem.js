/* Знак дня – эмблема дня.

   ФОРМА – случайная, но рождается один раз: генератор засеян датой, поэтому знак дня
   не меняется при каждом открытии, а у каждого из 365 дней года своя форма.
   МАТЕРИАЛ – из данных дня: чем системнее день, тем знак легче, прозрачнее и масштабнее.

   AnnEmblem.draw(canvas, { date: '2026-12-05', done, planned, meetings, overdue, focus }, opts)
   AnnEmblem.form('2026-12-05')     → параметры формы {a, b, c, d}
   AnnEmblem.system(day)            → системность дня 0…1
   Полей дня нет – материал средний (0.5). */
(function (root) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // генератор, засеянный строкой даты: одна дата → одна последовательность
  function seeded(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // орбита и рамка по 1–99 перцентилю: редкие выбросы не сжимают знак в бледную пыль
  function orbit(p, n) {
    const xs = new Float32Array(n), ys = new Float32Array(n);
    let x = 0.1, y = 0.1;
    for (let i = -60; i < n; i++) {
      const nx = Math.sin(p.a * y) + p.c * Math.cos(p.a * x), ny = Math.sin(p.b * x) + p.d * Math.cos(p.b * y);
      x = nx; y = ny; if (i < 0) continue; xs[i] = x; ys[i] = y;
    }
    const step = Math.max(1, Math.floor(n / 4000)), sx = [], sy = [];
    for (let i = 0; i < n; i += step) { sx.push(xs[i]); sy.push(ys[i]); }
    sx.sort((u, v) => u - v); sy.sort((u, v) => u - v);
    const q = (arr, f) => arr[Math.floor(f * (arr.length - 1))];
    return { xs, ys, x0: q(sx, 0.01), x1: q(sx, 0.99), y0: q(sy, 0.01), y1: q(sy, 0.99) };
  }

  // фильтр красоты: знак не схлопнут в точки, не залит пятном, не вытянут в нитку
  // и не рассыпан в пыль (почти периодическая орбита – вся масса в нескольких точках)
  function score(p) {
    const N = 12000, o = orbit(p, N), G = 64, cells = new Map();
    const w = o.x1 - o.x0, h = o.y1 - o.y0;
    if (!(w > 0.4 && h > 0.4) || w / h > 3 || h / w > 3) return 0;
    for (let i = 0; i < N; i++) {
      const u = (o.xs[i] - o.x0) / w, v = (o.ys[i] - o.y0) / h;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const k = Math.floor(u * (G - 1)) * G + Math.floor(v * (G - 1)); cells.set(k, (cells.get(k) || 0) + 1);
    }
    const cover = cells.size / (G * G), hits = [...cells.values()].sort((x, y) => y - x);
    const top = hits.slice(0, Math.ceil(hits.length * 0.05)).reduce((x, y) => x + y, 0) / N;
    return cover > 0.1 && cover < 0.6 && top < 0.45 ? 1 : 0;
  }

  // форма дня: случайная из широкого пространства, засеяна датой, проходит фильтр
  function form(date) {
    const r = seeded('ann-os:' + (date || 'none'));
    for (let t = 0; t < 400; t++) {
      const p = { a: -2.2 + 4.4 * r(), b: -2.2 + 4.4 * r(), c: -1.6 + 3.2 * r(), d: -1.6 + 3.2 * r() };
      if (Math.abs(p.a) < 0.6 || Math.abs(p.b) < 0.6) continue;
      if (score(p)) return p;
    }
    return { a: -1.4, b: 1.6, c: 1.0, d: 0.7 };
  }

  // системность дня 0…1: сделано к запланированному, без просрочек, без перегруза встречами, фокус
  function system(day) {
    const d = day || {};
    if (d.planned == null && d.overdue == null && d.meetings == null && d.focus == null) return 0.5;
    const progress = d.planned > 0 ? clamp((d.done || 0) / d.planned, 0, 1) : 0.5;
    const calm = 1 - clamp((d.overdue || 0) / 4, 0, 1);
    const air = 1 - clamp(((d.meetings || 0) - 3) / 5, 0, 1);
    const focus = clamp((d.focus || 0) / 6, 0, 1);
    return clamp(0.35 * progress + 0.3 * calm + 0.15 * air + 0.2 * focus, 0, 1);
  }

  // материал из системности: хаос – плотный и тесный, система – лёгкий, прозрачный, масштабный
  function material(s) {
    return { alpha: 0.18 - 0.13 * s, dot: 1.9 - 1.1 * s, fill: 0.52 + 0.4 * s, points: Math.round(280000 - 150000 * s) };
  }

  function draw(canvas, day, opts) {
    const dd = day || {};
    const o = Object.assign({ color: [97, 94, 80], ground: null, box: null }, opts || {});
    const p = o.form || form(dd.date), s = o.system != null ? o.system : system(dd), m = Object.assign(material(s), o.material || {});
    const g = canvas.getContext('2d'), [X, Y, W, H] = o.box || [0, 0, canvas.width, canvas.height];
    if (o.ground) { g.fillStyle = o.ground; g.fillRect(X, Y, W, H); }
    const ob = orbit(p, m.points), k = Math.min(W / (ob.x1 - ob.x0), H / (ob.y1 - ob.y0)) * m.fill;
    const cx = (ob.x0 + ob.x1) / 2, cy = (ob.y0 + ob.y1) / 2, dot = m.dot * Math.max(1, W / 600);
    g.fillStyle = `rgba(${o.color.join(',')},${m.alpha})`;
    for (let i = 0; i < m.points; i++) g.fillRect(X + W / 2 + (ob.xs[i] - cx) * k, Y + H / 2 - (ob.ys[i] - cy) * k, dot, dot);
    return { form: p, system: s, material: m };
  }

  root.DaySign = root.AnnEmblem = { form, system, material, draw, seeded };
})(typeof window !== 'undefined' ? window : globalThis);
