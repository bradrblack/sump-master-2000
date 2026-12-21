# Sump Pit Home Screen Widget (Scriptable)

Shows the sump pit level in cm from InfluxDB 2 on your iPhone's Home Screen, with a warning at high water and whether the pump is running.

## What you need

- iPhone with the **Scriptable** app (free, App Store)
- Phone on home Wi-Fi, or on Tailscale with the Pi reachable
- InfluxDB 2 API token with read access to the `data` bucket
- Your organization name in InfluxDB (your organization name)

## Step 1: Allow Local Network access

Go to **Settings > Privacy & Security > Local Network** and turn on **Scriptable**. Without this, requests to the Pi fail silently.

## Step 2: Check the connection

Open Safari on the phone and go to `http://<influxdb-host>:8086/health`. If it shows a status page, the phone can reach InfluxDB.

## Step 3: Create the script

1. Open Scriptable and tap **+** to make a new script.
2. Name it `Sump Pit`.
3. Paste the script below.
4. Paste your API token into `TOKEN`, between the quotes. Keep it on this phone only.
5. Tap **Done**.
6. Tap the play button to run it. The widget preview should appear.

```js
// Sump pit widget (Scriptable, InfluxDB 2)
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
```

## Step 4: Add the widget to the Home Screen

1. Long-press an empty spot on the Home Screen and tap **+**.
2. Search for **Scriptable** and add the **Small** widget.
3. Long-press the new widget, choose **Edit Widget**, and set **Script** to `Sump Pit`.
4. Set **When Interacting** to **Run Script**.

## Troubleshooting

- **Blank black widget:** Run the script in the app first. Check the Local Network permission. Remove and re-add the widget.
- **"No data":** The error text under it names the problem. Common causes are an empty `TOKEN`, a wrong `ORG`, or a wrong field name.
- **Stuck or spinning:** The request times out after 10 seconds, so check that the phone is on the home network.
- **"Stale" or old time:** iOS refreshes Scriptable widgets on its own schedule, usually every 15 minutes or more.

## Notes

- The level is in cm. The high-water mark is 38 cm (`HIGH_CM`).
- Pump status comes from the `running` field in the `sump_event` measurement.
- The token is stored only in the Scriptable script on this phone. Don't paste it into chat or share the script.
