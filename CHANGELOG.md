# Changelog

Notable changes to the Sump Master 2000 firmware, newest first. Versions refer
to `FIRMWARE_VERSION` in `src/sm2k.ino`.

Sump Master 2000 is a fork of the vibration-monitor project, taken at
`2026-09-22r1`. Entries below that point are the original project's history.

## 2026-12-14r1

- **The "stopped" push gives the water level.** It now waits for the level
  reading taken a few seconds after the run (the same one the level-drop check
  uses) and reads "Stopped at ... (ran 42.0 s, water 18.5 cm, dropped 12.0 cm)".
  If no reading comes, it goes out after a minute without the level, as before.

## 2026-12-13r2

- **No stale high-water state in Home Assistant after a restart.** On
  reconnecting, the board sent "online" before its fresh state, so Home
  Assistant briefly applied the state still kept by the broker from before
  the restart. If high water was on then, an automation on it turning on
  fired, even though the alarm had cleared. The fresh state now goes first.

## 2026-12-13r1

- **A high-water alarm re-checks when its settings change.** Changing the
  alarm depth, the sensor-to-floor distance or the sensor minimum now clears
  an active alarm at once if the water is below the new alarm depth. Before,
  it waited for the usual clearing gap (5 cm below the alarm depth), so an
  alarm raised under the old settings could stay on, repeating "STILL HIGH
  WATER" every 30 minutes, while the water sat just below the new depth.

## 2026-12-12r1

- **The high-water depth can't be set deeper than the sensor can measure.** The
  level sensor can't measure water closer than 25 cm to it; water there reads
  "at least N cm deep (at the sensor's limit)" and always raises the alarm. A
  high-water depth deeper than the sensor-to-floor distance minus 25 cm could
  never be reached, so the alarm came early (at 35 cm with a 60 cm pit and a
  38 cm setting). Saving such a depth is now refused with the largest allowed
  value, and a depth saved by older firmware is lowered to it at boot (logged
  as `[cfg] high-water depth ... using ...`); the other settings are kept.
- **The closest the level sensor can measure is a setting** ("Closest the level
  sensor can measure", 25 cm by default, 15 to 40 allowed), for sensors that
  manage 20 cm. The high-water limit above follows it.
- **Echoes closer than that are logged** (`[level] echoes under 25 cm: ...`, at
  most every 10 s), so a sensor can be tested before the setting is lowered.
  `sump_config` gains `sensor_min_cm`.

## 2026-11-29r1

- **Joins the strongest access point.** On a mesh or multi-AP network the board
  used to join whichever access point with the right name it heard first, and
  stay there however weak it was. It now scans every channel and joins the
  strongest one, at boot, on every retry and on every automatic reconnect.
  Each join takes a second or two longer.

## 2026-11-20r1

- **The web page shows when its readings are stale.** If the board hasn't
  answered for about 6 seconds, the pump state badge turns into a grey dashed
  "last: Idle" (or "last: Pump running"), the high-water badge reads "last: HIGH
  WATER", the reading tiles and chart grey out, and the line under the title
  says how long ago the last update was. Missed polls leave a gap in the
  vibration chart. Everything returns to normal on the next answer.
- Each status request now gives up after 4 seconds, and the next one starts 2
  seconds after the previous one finishes, so requests no longer pile up
  while the board is unreachable.

## 2026-11-19r5

- **The network name follows the device name**, as on the Device Monitor: a
  board answers at `http://<name>.local/` (mDNS, DHCP and OTA), so two boards
  can run side by side once each has its own name. Renaming on the Device card
  restarts the board under the new address (after removing the old name's
  Home Assistant entries).
- The default device name is now `sm2k` (was `sump`), so a new board is still
  at `sm2k.local`. A board that never saved a name on the Device card changes
  its InfluxDB `device` tag and Home Assistant IDs from `sump` to `sm2k`.
- `sump-ota` still uploads to `sm2k.local`; add `--upload-port <name>.local`
  (or an IP) for a renamed board.

## 2026-11-19r4

- **More LED states**, from the Device Monitor: **yellow** while vibration is
  above the stop threshold but not (yet) a run, **cyan blinking** while joining
  Wi-Fi at boot, **cyan alternating** with the normal colour while Wi-Fi is
  down, and **steady red** when the accelerometer isn't answering (the Device
  Monitor blinks red for this, but flashing red already means high water here).
  High-water flashing stays on top of everything except the boot join.

## 2026-11-19r3

- **Maintenance card** on the web page (under "Show more settings"), from the
  Device Monitor: **Upload and install** takes `.pio/build/sump/firmware.bin`
  (`POST /update`, admin login) and **Restart** restarts the board
  (`POST /restart`). A web upload runs the same trial and rollback as
  ArduinoOTA: it must come back with Wi-Fi and every sensor that worked before
  within 10 minutes, or it rolls back. Uploads are refused while the pump runs.
- A restart from the web page is recorded as "Restart from the web page": it
  doesn't count towards the unexpected-reboot number and sends no push.

## 2026-11-19r2

Brings the guided calibration and the device settings over from the Device
Monitor's web page. Both are under "Show more settings".

- **Calibrate card** (replaces "Calibration readings"): **Measure idle (30 s)**
  with the pump off, **Measure running (30 s)** with it running, then **Use
  suggested thresholds** fills the start and stop thresholds into Settings for
  you to check and save. The suggestion is the Device Monitor's: between the
  loudest idle moment and the quietest running moment (60% / 30% of the gap),
  falling back to the running or idle average when the two overlap. Measuring
  changes nothing, so it needs no login; `POST /calibrate` with
  `phase=idle|run|stop` (and optional `secs`, 5-600). The capture shows in
  `/api/status` as `cal`. The passive idle and last-run lines stay on the card.
- **Device card:** the device name (ntfy titles, the InfluxDB `device` tag, the
  Home Assistant device and MQTT topics) and the time zone (POSIX TZ, with a
  list of common ones), saved on the board (`POST /device`, admin login). Both
  take effect at once, with no restart. A rename first removes the old name's
  Home Assistant entries, then reconnects under the new name. `DEVICE_NAME`
  and `TZ_STRING` are now only the defaults. The board stays at `sm2k.local`.
- The nightly restart waits while a calibration capture is running.

## 2026-11-19r1

- Web page: calibration readings, settings, connections and the log now sit
  under one "Show more settings" / "Hide more settings" divider below the
  chart (the same control as the QRK Board's settings page). It starts closed,
  so the page opens on the live readings; after a save it opens by itself so
  the confirmation shows.

## 2026-11-11r4

- **Home Assistant over MQTT.** With an MQTT broker set, the board publishes
  its state to `sm2k/<device>/state` (retained JSON, every 30 s and at once on
  a pump or high-water change), `online`/`offline` to `sm2k/<device>/status`
  (last will), and Home Assistant MQTT Discovery messages for 13 entities under
  one device: pump, high water, water depth, air temperature, humidity,
  vibration, last pump run, pump cycles, level-sensor and pump-sensor problem,
  Wi-Fi signal, uptime and firmware. One message per 250 ms window; a broker
  that's down costs one short connection attempt every 30 s. PubSubClient.
- **Connections changeable on the web page** (new "Connections" form, saved in
  NVS as `n_*`): Telegraf address, ntfy topic, MQTT broker/port/user/password
  and the admin password. An empty Telegraf address or MQTT broker turns that
  output off, and ntfy has an off box, so InfluxDB, ntfy and MQTT are each
  optional. Changes apply at once, with no restart. The ntfy topic and the
  passwords are never sent back to the browser.
- `secrets.h` is now optional and only supplies starting values (Wi-Fi,
  Telegraf, ntfy, MQTT). The admin password for the web page starts as the OTA
  password and can be changed; OTA uploads still use the build-time password.
- Not yet: setting Wi-Fi itself from the page / a setup hotspot (next step).

## 2026-11-11r3

- Web page: the HIGH WATER badge stayed visible after the alarm cleared (its
  CSS `display` rule overrode the `hidden` attribute). The board's state and
  the LED were right; only the page was wrong.

## 2026-11-11r2

- **Web page on the board** (`http://sm2k.local/`, port 80): live pump state,
  vibration (with a chart against the thresholds), water depth, temperature,
  humidity and Wi-Fi; calibration readings (idle average and peak since boot,
  the last run's average and lowest, suggested thresholds); the last 120 log
  lines; and a settings form. `GET /api/status` (JSON), `GET /api/log?since=N`.
  Requests are served once per 250 ms window, between vibration samples.
- **Calibration settings changeable without reflashing:** both vibration
  thresholds, both confirm times, sensor-to-floor distance, high-water depth
  and its clear distance, and the expected drop. Saved in NVS (`c_*` keys);
  the `platformio.ini` flags are now the defaults. Saving needs HTTP digest
  authentication (`admin` / the OTA password). Values are range-checked; a
  change is logged and recorded as a `sump_config` point. Changing the
  sensor-to-floor distance shifts the current depth instead of making it jump.
- **Vibration reported to InfluxDB:** the 10-minute `sump` point adds
  `rms_idle_avg`, `rms_idle_max`, `rms_run_avg`, `rms_run_min` (each only if
  there were such windows) and the thresholds in force, `rms_on` / `rms_off`.
  A `stop` event adds that run's `rms_avg` and `rms_min`. Windows seen while a
  start or stop is being confirmed are counted once the outcome is known.
  `TG_LINE_LEN` 224 -> 320 for the longer line.
- Dashboard: new panel "Vibration: idle and running, against the thresholds"
  and a "Settings changed" annotation.
- The once-a-second status line stays on serial only (not in the web log).
- (r2) The page shows the pump state and HIGH WATER as two badges; in r1 the
  alarm replaced the pump state.

## 2026-11-10r3

- Vibration thresholds raised to ON 0.50 / OFF 0.30 m/s^2 RMS (were 0.40 /
  0.20), in `platformio.ini` (its `-D` flags override the sketch defaults; r1
  changed only the sketch, so it had no effect). The ADXL346's idle noise floor
  on the bench is ~0.21 (louder windows up to ~0.37 with typing on the same
  desk), right on the old OFF threshold, so after a bump started a "run" it
  never saw 3 s of continuous quiet and stayed RUNNING indefinitely.
  Provisional until calibrated against the real pump.
- Status line adds `max=` (loudest 250 ms window in that second) and `loud=`
  (windows at or above OFF_RMS_THRESHOLD), since `rms=` shows only one window
  in four.

## 2026-11-08r5

- Accelerometer: a failed 400 Hz read now counts as "no signal" (never as
  vibration), and 200 in a row (0.5 s) marks the accelerometer lost, instead of
  waiting for the 30 s watchdog. Samples are read in one 6-byte burst.
- Accelerometer watchdog also checks the measure-mode bit, and an exactly
  constant signal for 10 s marks it lost (it answered its ID but had stopped
  measuring, so the pump looked idle forever).
- AHT20: after a failed read it retries every 2 s (five times) before backing
  off to once a minute, so `air=--` no longer lasts a minute after a cold boot.
- Level: the first reading after boot must be confirmed by a second burst, so
  one bad echo (e.g. a loose contact) can't raise the high-water alarm.

## 2026-11-08r4

- NeoPixel status LED on GPIO 8 (replaces the on/off LED): green = all clear,
  blue = pump running, flashing red = high water with the pump off, flashing
  purple = high water with the pump running.
- I2C runs at 100 kHz (400 kHz was unreliable on the bench). The accelerometer
  is looked for up to three times at boot, restarting the bus between tries.
- The JSN-SR04T Echo pin has a weak pull-down so a disconnected Echo can't fire
  the interrupt from radio noise. The level sensor runs from 3.3 V with no
  Echo divider.
- Hardware note: 470 uF across 3V3/GND at each I2C sensor fixed the intermittent
  bus failures and boot crashes seen on the bench (5 of 5 cold power-ups clean).

## 2026-09-24r3

- Quieter logs while sensors are missing: the AHT20 is retried once a minute
  (not every 10 s) while it isn't answering, and "no reliable echo" is logged
  at most once a minute.
- Telegraf send failures log the error name (e.g. "connection refused").

## 2026-09-24r2

- Run without the accelerometer instead of waiting for it at boot (and
  rebooting every 30 minutes). If it's missing at boot or stops answering,
  pump detection pauses, everything else carries on, one push says so, and it's
  retried every 30 s with I2C bus recovery. It no longer reboots the board.
- New `pump_sensor` field in the 10-minute reading.

## 2026-09-24r1

First Sump Master 2000 firmware (not yet tested on hardware).

- Fork from vibration-monitor as a separate project. Rename the sketch
  `src/vibration-monitor.ino` to `src/sm2k.ino`.
- Remove Adafruit IO. Pump events and 10-minute readings go to Telegraf on the
  LAN as InfluxDB line protocol over HTTP, queued on the board if Telegraf is
  down (`telegraf/sump.conf` replaces the Adafruit IO config).
- Add JSN-SR04T water level (median of 5-ping bursts, speed of sound corrected
  for temperature, blind-zone handling, suspect-jump filter) and AHT20
  temperature/humidity (CRC-checked).
- Support the GY-346 (ADXL346) accelerometer (device ID 0xE6) as well as the
  ADXL345.
- ntfy: real-time pump on/off (no one-minute window; the stop includes the
  run time), high-water alarm repeated every 30 minutes with an all clear,
  "pump ran but the level didn't drop" alarm, daily report before the 3 AM
  reboot (replaces the nightly reboot push), sensor and Telegraf outage alerts.
  Pushes are queued and retried.
- OTA updates pushed from the Mac (`pio run -e sump-ota -t upload`), accepted
  only while the pump is idle, with automatic rollback if the new firmware isn't
  healthy. Partition table changed to `min_spiffs.csv`: the first flash must be
  over USB.

## Inherited from vibration-monitor

## 2026-09-22r1

- Cap the Adafruit IO client's network timeout at 5 s. A stalled DNS lookup,
  TCP connect, or TLS handshake could chain across the library's default 3 s
  per-call timeout and exceed the 30 s task watchdog before failing — this
  happened at least once in the field (task watchdog reboot on the pump
  device).

## 2026-09-21r12

- Make serial logging non-blocking (`Serial.setTxTimeoutMs(0)`), so a USB
  host that's attached but not reading can no longer stall the main loop.
  Excess output is dropped instead of blocking.

## 2026-09-21r10

- Add a 30 s hardware task watchdog as a backstop for a hung main loop
  (stuck I2C, network, or USB call) that the existing in-loop watchdogs
  can't see. A hang now resets the board and is reported via ntfy as an
  unexpected reset.
- Add the `[env:dryer]` PlatformIO build environment.

## 2026-09-20r9

- Publish JSON events via MQTT (Adafruit IO) and add I2C boot diagnostics.
- Fix banner formatting.
- Pin the PlatformIO platform release to work around an upload bug in the
  unpinned "stable" zip.

## 2026-09-20r3

- Generalize from a single sump-pump monitor to a multi-device appliance
  monitor with JSON events.

## 2026-09-20r1

- Add source files, update README, add Telegraf/Grafana setup for an
  InfluxDB appliance timeline (non-firmware, tooling only).

## 2026-09-19r1

- Add reliability hardening (WiFi/Adafruit IO watchdogs, scheduled nightly
  reboot, boot-state correction) and ntfy.sh reboot notifications.

## Initial version

- Add the ESP32-C3 sump pump vibration monitor.
