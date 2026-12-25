// Sump Chart widget, Medium or Large (Scriptable, InfluxDB 2)
const HOST = "http://<influxdb-host>:8086"
const ORG = "<your-org>"
const BUCKET = "data"
const DEVICE = "sm2k"
const FIELD = "level_cm"
const HIGH_CM = 38
const HOURS = 24
const TOKEN = ""   // paste the token here, on this phone only

async function query(flux) {
  const req = new Request(`${HOST}/api/v2/query?org=${encodeURIComponent(ORG)}`)
  req.method = "POST"
  req.timeoutInterval = 15
  req.headers = {
    "Authorization": `Token ${TOKEN}`,
    "Content-Type": "application/vnd.flux",
    "Accept": "application/csv"
  }
  req.body = flux
  return parseCsv(await req.loadString())
}

function parseCsv(text) {
  const rows = []
  let head = null
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const cols = line.split(",")
    if (cols.includes("_time")) { head = cols; continue }
    if (!head) continue
    const o = {}
    head.forEach((h, i) => o[h] = cols[i])
    rows.push(o)
  }
  return rows
}

function toMs(s) { return Date.parse(s.replace(/(\.\d{3})\d+/, "$1")) }

async function getHistory() {
  const base = `from(bucket: "${BUCKET}") |> range(start: -${HOURS}h)`
  const levelRows = await query(`${base}
  |> filter(fn: (r) => r._measurement == "sump" and r.device == "${DEVICE}" and r._field == "${FIELD}")
  |> aggregateWindow(every: 10m, fn: mean, createEmpty: false)`)
  const evRows = await query(`${base}
  |> filter(fn: (r) => r._measurement == "sump_event" and r.device == "${DEVICE}" and r._field == "running")`)

  const levels = levelRows.map(r => ({ t: toMs(r._time), v: parseFloat(r._value) })).sort((a, b) => a.t - b.t)
  const events = evRows.map(r => ({ t: toMs(r._time), on: /^(true|1)$/i.test(r._value.trim()) })).sort((a, b) => a.t - b.t)

  const runs = []
  let start = null
  for (const e of events) {
    if (e.on && start === null) start = e.t
    if (!e.on && start !== null) { runs.push({ s: start, e: e.t }); start = null }
  }
  if (start !== null) runs.push({ s: start, e: Date.now() })
  const running = events.length ? events[events.length - 1].on : false
  return { levels, runs, running }
}

function drawChart(h, W, H, nowMs) {
  const dc = new DrawContext()
  dc.size = new Size(W, H)
  dc.opaque = false
  dc.respectScreenScale = true

  const span = HOURS * 3600e3
  const t0 = nowMs - span
  const top = 6, bottom = H - 14
  const maxV = Math.max(HIGH_CM + 4, ...h.levels.map(p => p.v))
  const X = t => (t - t0) / span * W
  const Y = v => bottom - (v / maxV) * (bottom - top)

  // pump run bars along the top
  dc.setFillColor(new Color("#F5A524"))
  for (const r of h.runs) {
    const s = Math.max(r.s, t0), e = Math.min(r.e, nowMs)
    dc.fill(new Rect(X(s), 0, Math.max(2, X(e) - X(s)), 3))
  }

  // high-water line, dashed
  dc.setFillColor(new Color("#E5484D"))
  for (let x = 0; x < W; x += 6) dc.fill(new Rect(x, Y(HIGH_CM), 3, 1))
  dc.setTextColor(new Color("#E5484D"))
  dc.setFont(Font.systemFont(9))
  dc.drawTextInRect(`${HIGH_CM} cm`, new Rect(W - 50, Y(HIGH_CM) - 12, 50, 11))

  // level area and line
  for (const p of h.levels) {
    const x = X(p.t)
    dc.setFillColor(new Color("#7FBF7F", 0.22))
    dc.fill(new Rect(x, Y(p.v), 2, bottom - Y(p.v)))
    dc.setFillColor(new Color("#A8DB8A"))
    dc.fill(new Rect(x, Y(p.v) - 1, 2, 2))
  }

  // pump start and stop markers
  const nearest = t => h.levels.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)
  for (const r of h.runs) {
    if (r.s < t0) continue
    const x = X(r.s)
    const lv = nearest(r.s).v
    dc.setFillColor(new Color("#F5A524", 0.7))
    for (let y = 0; y < bottom; y += 4) dc.fill(new Rect(x, y, 1, 2))
    dc.setFillColor(new Color("#F5A524"))
    dc.fillEllipse(new Rect(x - 3, Y(lv) - 3, 6, 6))
    if (r.e < nowMs) {
      dc.setFillColor(new Color("#A8DB8A"))
      dc.fillEllipse(new Rect(X(r.e) - 3, Y(nearest(r.e).v) - 3, 6, 6))
    }
  }

  // time labels every 6 hours, on the clock
  const first = new Date(t0)
  first.setMinutes(0, 0, 0)
  while (first.getHours() % 6 !== 0) first.setHours(first.getHours() + 1)
  const df = new DateFormatter()
  df.dateFormat = "HH:mm"
  dc.setTextColor(Color.gray())
  dc.setFont(Font.systemFont(9))
  for (let t = first.getTime(); t < nowMs; t += 6 * 3600e3) {
    dc.drawTextInRect(df.string(new Date(t)), new Rect(X(t) - 15, H - 12, 30, 11))
  }
  return dc.getImage()
}

const fam = config.widgetFamily || "medium"
const W = 314
const H = fam === "large" ? 250 : 96

const w = new ListWidget()
w.backgroundColor = new Color("#101418")
w.setPadding(12, 14, 12, 14)
try {
  const h = await getHistory()
  const latest = h.levels[h.levels.length - 1]
  const level = latest.v
  const ageMin = Math.round((Date.now() - latest.t) / 60000)
  const high = level >= HIGH_CM

  const head = w.addStack()
  head.layoutHorizontally()
  const t = head.addText("SUMP PIT")
  t.font = Font.semiboldSystemFont(12)
  t.textColor = Color.gray()
  head.addSpacer()
  const p = head.addText(h.running ? "PUMP RUNNING" : "Pump off")
  p.font = Font.semiboldSystemFont(12)
  p.textColor = h.running ? Color.orange() : Color.gray()

  const row = w.addStack()
  row.layoutHorizontally()
  row.centerAlignContent()
  const lv = row.addText(`${level.toFixed(1)} cm`)
  lv.font = Font.boldSystemFont(fam === "large" ? 30 : 24)
  lv.textColor = high ? Color.red() : Color.green()
  row.addSpacer(8)
  const st = row.addText(high ? "HIGH WATER" : `${(HIGH_CM - level).toFixed(1)} cm to high`)
  st.font = Font.mediumSystemFont(12)
  st.textColor = high ? Color.red() : Color.white()

  w.addSpacer(4)
  const img = w.addImage(drawChart(h, W, H, Date.now()))
  img.imageSize = new Size(W, H)

  w.addSpacer()
  const f = w.addText(`Last ${HOURS} h · ${ageMin > 30 ? "stale: " : "updated "}${ageMin} min ago`)
  f.font = Font.systemFont(10)
  f.textColor = Color.gray()
} catch (e) {
  const err = w.addText("No data")
  err.font = Font.boldSystemFont(16)
  w.addText(String(e.message)).font = Font.systemFont(10)
}

w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
if (config.runsInWidget) { Script.setWidget(w) } else { w.presentMedium() }
Script.complete()
