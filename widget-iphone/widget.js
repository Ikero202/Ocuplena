const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const DAY = 86400000, MIN = 60000, ZONE = "Europe/Madrid", ES = "es-ES";
const WEB = "https://ocuplena.com/#contacto", PANEL = "https://claude.ai/artifact/K6aAWW4B6kYQavP8Txw7Qr";
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };

// Palette and parts
const ground = { light: "#E2ECF1", dark: "#14212A" }, well = { light: "#FFFFFF", dark: "#20333F" }, ink = { light: "#182630", dark: "#EFF5F8" };
const gray = { light: "#182630B3", dark: "#EFF5F8B3" }, accent = { light: "#24404F", dark: "#9CC3D6" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
const second = (s, font = 13, o = {}) => t(s, font, "regular", { color: gray, ...o });
const base = { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL };

// The agenda works in the time of Spain, wherever the iPhone is. Minutes count from midnight today
const HOURS = ["10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30"];
const AGENDA = { weekdays: [1, 2, 3, 4, 5], hours: HOURS, holidays: ["01-01", "01-06", "05-01", "08-15", "10-12", "11-01", "12-06", "12-08", "12-25"], closed: [], lead: 12 };
const clockNow = now => { const p = {}; for (const { type, value } of formatOf("en-US", { timeZone: ZONE, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(now))) p[type] = +value; return { day: dayAt(p.year, p.month, p.day), min: p.hour * 60 + p.minute }; };
const minOf = h => +h.slice(0, 2) * 60 + +h.slice(3, 5), two = n => String(n).padStart(2, "0");
const isoOf = day => { const p = partsOf(day); return p.year + "-" + two(p.month) + "-" + two(p.n); };
const dayText = day => formatOf(ES, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day * DAY)).replace(",", "");
const euros = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ".") + " €";
const some = (n, one, many) => n + " " + (n === 1 ? one : many);

const callsOf = (s, now) => { const c = clockNow(now);
  return s.calls.map(x => ({ ...x, day: dayAt(+x.date.slice(0, 4), +x.date.slice(5, 7), +x.date.slice(8, 10)) })).map(x => ({ ...x, rel: (x.day - c.day) * 1440 + minOf(x.time) - c.min })).filter(x => x.rel > -30).sort((a, b) => a.rel - b.rel); };
const freeOf = (s, now, days) => { const c = clockNow(now), busy = new Set(s.calls.map(x => x.date + " " + x.time)), out = [];
  for (let day = c.day; day < c.day + 90 && out.length < days; day++) { const iso = isoOf(day);
    if (!AGENDA.weekdays.includes(partsOf(day).weekday) || AGENDA.holidays.includes(iso.slice(5)) || s.closed.includes(iso)) continue;
    const slots = HOURS.map(time => ({ time, rel: (day - c.day) * 1440 + minOf(time) - c.min })).filter(x => x.rel >= AGENDA.lead * 60 && !busy.has(iso + " " + x.time));
    if (slots.length) out.push({ day, slots }); }
  return out; };
const nextOf = (s, now) => { const call = callsOf(s, now)[0]; if (call) return { label: "Próxima cita", day: call.day, time: call.time, who: call.name.split(" ")[0] };
  const free = freeOf(s, now, 1)[0]; return free ? { label: "Primer hueco", day: free.day, time: free.slots[0].time } : null; };

// The motif: 1 doorway arch for each visit
const ARCH = [["M", 0, 1], ["L", 0, 0.42], ["Q", 0, 0, 0.5, 0], ["Q", 1, 0, 1, 0.42], ["L", 1, 1], ["Z"]];
const goalOf = ctx => +settingsOf(ctx).option || 10, visitsOf = ctx => Math.min(ctx.state.visits, goalOf(ctx));
const arches = (ctx, width, height) => { const n = goalOf(ctx), v = visitsOf(ctx), w = Math.floor((width - (n - 1) * 4) / n);
  return HStack({ spacing: 4, width, height, frameAlign: "leading", accentable: true, label: "Visitas de la tarjeta de muestra" }, Array.from({ length: n }, (_, i) => Path({ d: ARCH, width: Math.min(w, height), height, fill: accent, opacity: i < v ? 1 : 0.22 }))); };
const visitButton = (ctx, size) => { const full = visitsOf(ctx) >= goalOf(ctx);
  return Button({ action: full ? "redeem" : "add" }, Icon(full ? "gift" : "plus", { font: 17, weight: "semibold", color: ground, width: size, height: size, background: ink, clip: "circle", label: full ? "Canjear el premio y empezar otra tarjeta" : "Añadir una visita" })); };
// 1 large doorway that fills from the ground with the visits. The curve is that of ARCH
const door = (ctx, width, height) => { const part = visitsOf(ctx) / goalOf(ctx), y = 1 - part, top = y < 0.42 ? 1 - Math.sqrt(y / 0.42) : 0;
  const left = y < 0.42 ? Array.from({ length: 9 }, (_, i) => { const u = top * i / 8; return [0.5 * u * u, 0.42 * (1 - u) ** 2]; }) : [[0, y]];
  const fill = [["M", 0, 1], ...left.map(q => ["L", ...q]), ...left.map(q => ["L", 1 - q[0], q[1]]).reverse(), ["L", 1, 1], ["Z"]];
  return ZStack({ align: "bottom", width, height, label: "Visitas de la tarjeta de muestra" }, Path({ d: ARCH, width, height, fill: well }), part > 0 ? Path({ d: fill, width, height, fill: "#7FA6B8", accentable: true }) : null, VStack({ padding: { bottom: 10 } }, visitButton(ctx, 36))); };
const book = o => Link(WEB, HStack({ height: 36, clip: "capsule", background: ink, ...o }, t("Reservar", 15, "semibold", { color: ground })));

const hero = ctx => { const it = nextOf(ctx.state, ctx.now), P = { privacy: !!it?.who };
  return VStack({ align: "leading", spacing: 2, ...LEFT }, second(it ? it.label : "Agenda", 15),
    t(it ? it.time : "Cerrada", 34, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.7, ...P }),
    second(it ? (it.who ? dayText(it.day).split(" ").slice(0, 2).join(" ") : dayText(it.day)) + (it.who ? " · " + it.who : "") : "Sin huecos libres", 15, P)); };
const stat = (n, name, secret) => HStack({ spacing: 8, maxWidth: "infinity" }, second(name, 13, LEFT), t(n, 13, "semibold", { fixedSize: true, contentTransition: "numericText", privacy: secret }));
const stats = (s, extra) => Link(PANEL, VStack({ spacing: 6, maxWidth: "infinity" }, stat(s.fresh, "Nuevas"), stat(euros(s.due), extra ? "Cobrar" : "A cobrar", true), stat(s.tasks.length, "Tareas"), extra));
const top = ctx => HStack({ align: "top", spacing: 16, height: 100, maxWidth: "infinity" }, hero(ctx), VStack({ width: 132, spacing: 0, height: 100 }, stats(ctx.state), Spacer({ minLength: 0 }), book({ maxWidth: "infinity", margin: { trailing: -4 } })));

const card = (ctx, width, tall = 80) => { const v = visitsOf(ctx), n = goalOf(ctx), full = v >= n;
  return HStack({ spacing: 8, padding: 12, height: tall, maxWidth: "infinity", background: well, cornerRadius: "concentric", margin: { horizontal: -4, bottom: -4 } },
    VStack({ align: "leading", spacing: 8, ...LEFT }, t(full ? "Premio conseguido" : "Tarjeta: " + v + " de " + n + " visitas", 13, "semibold"), arches(ctx, width - 104, tall - 54)),
    Button({ action: "undo", hidden: v === 0 }, Icon("arrow-bend-up-left", { font: 17, color: gray, width: 32, height: 32, label: "Quitar la última visita" })), visitButton(ctx, 36)); };
const goal = s => VStack({ align: "leading", spacing: 8, ...LEFT }, HStack({ maxWidth: "infinity" }, second("Cuotas al mes", 13, LEFT), t(euros(s.monthly) + " de " + euros(s.target), 13, "semibold", { privacy: true, fixedSize: true })),
  ZStack({ align: "leading", height: 10, maxWidth: "infinity", clip: "capsule", background: { color: ink, opacity: 0.15 } }, Progress({ value: Math.min(s.monthly, s.target), total: Math.max(1, s.target), style: "linear", tint: accent, privacy: true })));

// With calls or tasks: those. With none: the days that can still be booked
const itemsOf = ctx => [...callsOf(ctx.state, ctx.now).map(c => ({ day: dayText(c.day), when: dayText(c.day).split(" ").slice(0, 2).join(" ") + " " + c.time, time: c.time, what: c.name })), ...ctx.state.tasks.map(what => ({ day: "Tarea", when: "Tarea", what }))];
const pending = (items, height, n, row, small) => List({ id: "agenda", spacing: 0 }, Header({ height: 32 }, t(small ? "Agenda" : some(items.length, "pendiente", "pendientes"), 15, "semibold", { ...LEFT, minScale: 0.87 })), items.map(x => { const node = row(x, Math.floor((height - 32) / n)); return small ? node : Link(PANEL, node); }));
const what = (x, o) => t(x.what, 13, "semibold", { ...LEFT, lineLimit: 2, textAlign: "leading", privacy: true, ...o });
const rowLine = (x, h) => HStack({ height: h, spacing: 8, maxWidth: "infinity" }, second(x.when, 13, { width: 84, frameAlign: "leading" }), what(x));
const rowTall = (x, h) => VStack({ align: "leading", spacing: 4, height: h, maxWidth: "infinity", frameAlign: "topLeading" }, second(x.day, 13), x.time ? t(x.time, 28, "bold", { accentable: true, privacy: true }) : null, what(x, { lineLimit: x.time ? 2 : 4 }));
const agenda = (ctx, height, rows) => { const items = itemsOf(ctx), h = Math.floor(height / rows);
  if (items.length) return pending(items, height, Math.max(2, rows - 1), rowLine);
  return VStack({ spacing: 0, maxWidth: "infinity" }, freeOf(ctx.state, ctx.now, rows).map(d => HStack({ height: h, spacing: 8, maxWidth: "infinity" }, t(dayText(d.day), 13, "semibold", { width: 96, frameAlign: "leading" }),
    second(some(d.slots.length, "hueco", "huecos") + " desde las " + d.slots[0].time, 13, { maxWidth: "infinity", frameAlign: "trailing" })))); };

const lockNext = ctx => { const it = nextOf(ctx.state, ctx.now); return it ? { ...it, on: dayText(it.day) } : { label: "Agenda", on: "Sin huecos", time: "" }; };

widget = {
  layout: 2,
  settings: { option: { title: "Visitas para el premio", type: "list", choices: ["5", "8", "10", "12"], default: "10" } },
  initialState: { calls: [], tasks: [], closed: [], fresh: 0, due: 0, monthly: 0, target: 3000, visits: 0 },
  refreshMinutes: 60,
  leftOut: { small: ["add", "undo", "redeem"], medium: ["undo"] },
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state; if (!d || typeof d !== "object") return;
    const num = (x, other) => (Number.isFinite(x) && x >= 0 ? x : other), list = x => (Array.isArray(x) ? x : []);
    s.calls = list(d.calls).filter(c => c && /^\d{4}-\d\d-\d\d$/.test(c.date) && /^\d\d:\d\d$/.test(c.time)).slice(0, 12).map(c => ({ date: c.date, time: c.time, name: String(c.name || "Sin nombre").slice(0, 60) }));
    s.tasks = list(d.tasks).filter(x => typeof x === "string" && x).slice(0, 12).map(x => x.slice(0, 100));
    s.closed = list(d.closed).filter(x => typeof x === "string").slice(0, 60);
    s.fresh = num(d.fresh, 0); s.due = num(d.due, 0); s.monthly = num(d.monthly, 0); s.target = num(d.target, 3000);
  },
  // The first free slot goes 12 h before it begins, a call 30 min after it began
  timeline(ctx) { const s = ctx.state, start = ctx.now - ctx.now % MIN, c = clockNow(ctx.now), night = start + (1440 - c.min) * MIN;
    const at = [...freeOf(s, ctx.now, 2).flatMap(d => d.slots).slice(0, 8).map(x => start + (x.rel - AGENDA.lead * 60 + 1) * MIN), ...callsOf(s, ctx.now).slice(0, 4).flatMap(x => [start + (x.rel - 15) * MIN, start + (x.rel + 10) * MIN, start + (x.rel + 30) * MIN]), night, night + DAY];
    return [...new Set(at)].filter(x => x > ctx.now).sort((a, b) => a - b).map(at => ({ at, state: {} })); },
  relevantNow(ctx) { return callsOf(ctx.state, ctx.now).some(x => x.rel <= 15 && x.rel > -10); },
  actions: {
    async add(ctx) { ctx.state.visits = Math.min(goalOf(ctx), visitsOf(ctx) + 1); },
    async undo(ctx) { ctx.state.visits = Math.max(0, visitsOf(ctx) - 1); },
    async redeem(ctx) { ctx.state.visits = 0; },
  },
  render(ctx) {
    const f = ctx.family, s = ctx.state, out = { maxWidth: "infinity", margin: { horizontal: -4 } };
    const items = itemsOf(ctx);
    if (f === "small" && items.length) return VStack({ ...base, padding: { horizontal: 4 } }, pending(items, ctx.height - 32, 1, rowTall, true));
    if (f === "medium" && items.length) return HStack({ ...base, align: "top", spacing: 12 },
      VStack({ align: "leading", spacing: 0, ...FULL }, second(some(s.fresh, "nueva", "nuevas") + " · " + euros(s.due) + " a cobrar", 13, { privacy: true }), pending(items, 106, 2, rowLine)), door(ctx, 56, 122));
    if (f === "small") return VStack({ ...base, align: "leading", spacing: 0 }, hero(ctx), Spacer({ minLength: 0 }), book(out));
    if (f === "medium") return HStack({ ...base, align: "top", spacing: 12 },
      VStack({ align: "leading", spacing: 0, width: 118, maxHeight: "infinity" }, hero(ctx), Spacer({ minLength: 0 }), book(out)),
      door(ctx, 56, 122),
      VStack({ spacing: 0, maxWidth: "infinity", padding: { top: 2 } }, stats(s, stat(visitsOf(ctx) + "/" + goalOf(ctx), "Tarjeta"))));
    if (f === "extraWide") return HStack({ ...base, align: "top", spacing: 32 },
      VStack({ align: "leading", spacing: 0, ...FULL }, top(ctx), Spacer({ minLength: 0 }), goal(s), Spacer({ minLength: 0 }), card(ctx, 335, 128)),
      VStack({ align: "leading", spacing: 0, ...FULL }, agenda(ctx, 318, 8)));
    const xl = f === "extraLarge";
    return VStack({ ...base, align: "leading", spacing: 0 }, top(ctx), Spacer({ minLength: 0 }), VStack({ spacing: 0, height: xl ? 252 : 102, maxWidth: "infinity" }, agenda(ctx, xl ? 252 : 102, xl ? 7 : 3)), Spacer({ minLength: 0 }), xl ? goal(s) : null, xl ? Spacer({ minLength: 0 }) : null, card(ctx, 302));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const it = lockNext(ctx); return VStack({ spacing: 0 }, Text(it.on.split(" ").slice(0, 2).join(" "), { font: 13, lineLimit: 1, minScale: 0.6 }), Text(it.time || "–", { font: 17, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const it = lockNext(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT }, Text(it.label, { font: 15, weight: "semibold", lineLimit: 1 }), Text((it.on + " " + it.time).trim(), { font: 15, lineLimit: 1 }), Text(it.who || some(ctx.state.fresh, "nueva", "nuevas") + " · " + some(ctx.state.tasks.length, "tarea", "tareas"), { font: 15, lineLimit: 1, color: "secondary", privacy: !!it.who })); },
    inline: ctx => { const it = lockNext(ctx); return Text((it.who ? "Cita " : it.time ? "Hueco " : "") + it.on.split(" ").slice(0, 2).join(" ") + " " + it.time, { lineLimit: 1 }); },
  },
};
