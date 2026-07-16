# Hardware (ESP32 + AD8232)

You said you'll handle this part yourself, so it's left empty on purpose.

When you write `esp32_ecg_transmitter.ino`, the socket contract it needs to
match is in `server/src/socket/socketHandler.js`:

- Connect to the server's Socket.IO endpoint (same URL as `CLIENT_URL`'s
  backend, e.g. `http://<server-ip>:5000`).
- Emit an event named `device:ecg-data` with a payload shaped like:

```json
{
  "deviceId": "esp32-01",
  "samples": [512, 515, 520, 498, ...],
  "sampleRateHz": 130,
  "leadOff": false
}
```

- `samples`: raw analog readings from the AD8232 OUTPUT pin (`analogRead`).
- `leadOff`: true if either LO+ or LO- pin on the AD8232 reads HIGH
  (electrode detached).
- Send small batches (e.g. every 20-50 samples) rather than one sample at
  a time, to avoid flooding the socket connection.
