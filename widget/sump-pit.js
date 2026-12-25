// Sump Pit widget, Small (Scriptable, InfluxDB 2)
const HOST = "http://<influxdb-host>:8086"
const ORG = "<your-org>"
const BUCKET = "data"
const DEVICE = "sm2k"
const FIELD = "level_cm"
const HIGH_CM = 38
const TOKEN = ""                // paste the token here, on this phone only

async function getLevel() {
  const flux = `from(bucket: "${BUCKET}")
  |> range(start: -1h)
  |> filter(fn: (r) => r._measurement == "sump" and r.device == "${DEVICE}" and r._field == "${FIELD}")
  |> last()`
  const req = new Request(`${HOST}/api/v2/query?org=${encodeURIComponent(ORG)}`)
  req.method = "POST"
  req.timeoutInterval = 10
  req.headers = {
    "Authorization": `Token ${TOKEN}`,
    "Content-Type": "application/vnd.flux",
    "Accept": "application/csv"
  }
  req.body = flux
  const lines = (await req.loadString()).split("\n").filter(l => l.trim() && !l.startsWith("#"))
  const head = lines[0].split(",")
  const row = lines[1].split(",")
  const time = Date.parse(row[head.indexOf("_time")])
  const level = parseFloat(row[head.indexOf("_value")])
  return { time, level }
}

async function getRunning() {
  const flux = `from(bucket: "${BUCKET}")
  |> range(start: -90d)
  |> filter(fn: (r) => r._measurement == "sump_event" and r._field == "running" and r.device == "${DEVICE}")
  |> last()`
  const req = new Request(`${HOST}/api/v2/query?org=${encodeURIComponent(ORG)}`)
  req.method = "POST"
  req.timeoutInterval = 10
  req.headers = {
    "Authorization": `Token ${TOKEN}`,
    "Content-Type": "application/vnd.flux",
    "Accept": "application/csv"
  }
  req.body = flux
  const lines = (await req.loadString()).split("\n").filter(l => l.trim() && !l.startsWith("#"))
  const head = lines[0].split(",")
  const row = lines[1].split(",")
  const v = row[head.indexOf("_value")].trim().toLowerCase()
  return v === "true" || v === "1"
}

const w = new ListWidget()
w.backgroundColor = new Color("#101418")
try {
  const { time, level } = await getLevel()
  const ageMin = Math.round((Date.now() - time) / 60000)
  const high = level >= HIGH_CM
  const running = await getRunning()

  const t = w.addText("SUMP PIT")
  t.font = Font.semiboldSystemFont(13)
  t.textColor = Color.gray()

  const v = w.addText(`${level.toFixed(1)} cm`)
  v.font = Font.boldSystemFont(32)
  v.textColor = high ? Color.red() : Color.green()
  v.minimumScaleFactor = 0.6

  const s = w.addText(high ? "HIGH WATER" : `${(HIGH_CM - level).toFixed(1)} cm to high`)
  s.font = Font.mediumSystemFont(13)
  s.textColor = high ? Color.red() : Color.white()

  const r = w.addText(running ? "PUMP RUNNING" : "Pump off")
  r.font = Font.semiboldSystemFont(13)
  r.textColor = running ? Color.orange() : Color.gray()

  w.addSpacer()
  const a = w.addText(ageMin > 30 ? `Stale: ${ageMin} min old` : `Updated ${ageMin} min ago`)
  a.font = Font.systemFont(11)
  a.textColor = Color.gray()
} catch (e) {
  const err = w.addText("No data")
  err.font = Font.boldSystemFont(16)
  w.addText(String(e.message)).font = Font.systemFont(10)
}

w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
if (config.runsInWidget) { Script.setWidget(w) } else { w.presentSmall() }
Script.complete()
