/*
 * ESP32 + AD8232 ECG Transmitter with 2nd-Order Butterworth Bandpass & Notch Filter
 * 
 * Hardware Connections:
 * - AD8232 OUTPUT  -> ESP32 GPIO 34 (ADC1_CH6)
 * - AD8232 LO+     -> ESP32 GPIO 22 (Digital Input with Pullup)
 * - AD8232 LO-     -> ESP32 GPIO 23 (Digital Input with Pullup)
 * - AD8232 3.3V    -> ESP32 3V3
 * - AD8232 GND     -> ESP32 GND
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// -------------------------------------------------------------
// WiFi & Server Config
// -------------------------------------------------------------
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL    = "http://192.168.1.100:5000/api/ecg-push"; // Change to your Node.js Server IP

// -------------------------------------------------------------
// Pin Definitions
// -------------------------------------------------------------
const int ECG_PIN = 34; // Analog ADC pin
const int LOP_PIN = 22; // Lead Off Positive (LO+)
const int LOM_PIN = 23; // Lead Off Negative (LO-)

// Sampling Config (~130Hz)
const int SAMPLE_RATE_HZ = 130;
const int SAMPLE_INTERVAL_MS = 1000 / SAMPLE_RATE_HZ; // ~7.69 ms
const int BATCH_SIZE = 25;

int sampleBuffer[BATCH_SIZE];
int bufferIndex = 0;
unsigned long lastSampleTime = 0;

// -------------------------------------------------------------
// 2nd-Order Butterworth Bandpass Filter (0.5Hz - 40Hz at 130Hz fs)
// Coefficients pre-calculated for ESP32 ADC
// -------------------------------------------------------------
float xv[5] = {0, 0, 0, 0, 0};
float yv[5] = {0, 0, 0, 0, 0};

float applyButterworthBandpass(float rawVal) {
    xv[0] = xv[1]; xv[1] = xv[2]; xv[2] = xv[3]; xv[3] = xv[4];
    xv[4] = rawVal / 1.624792647e+00;
    
    yv[0] = yv[1]; yv[1] = yv[2]; yv[2] = yv[3]; yv[3] = yv[4];
    yv[4] = (xv[0] + xv[4]) - 2 * xv[2]
          + ( -0.1607567843 * yv[0]) + ( 0.8123288417 * yv[1])
          + ( -1.8213606903 * yv[2]) + ( 2.1587889311 * yv[3]);
          
    return yv[4] + 2048.0; // Re-offset to ADC baseline
}

// -------------------------------------------------------------
// 50Hz Notch Filter (Powerline noise suppression)
// -------------------------------------------------------------
float apply50HzNotch(float input) {
    static float n_x1 = 0, n_x2 = 0, n_y1 = 0, n_y2 = 0;
    // Notch filter coefficients for 50Hz notch @ 130Hz sample rate
    float output = input - 1.3762 * n_x1 + n_x2 + 1.3762 * n_y1 - 0.9025 * n_y2;
    n_x2 = n_x1;
    n_x1 = input;
    n_y2 = n_y1;
    n_y1 = output;
    return output;
}

// -------------------------------------------------------------
// Send Batch JSON Payload to Backend Server
// -------------------------------------------------------------
void sendBatchPayload(bool leadOff) {
    if (WiFi.status() != WL_CONNECTED) {
        Serial.println("[wifi] WiFi disconnected!");
        return;
    }

    HTTPClient http;
    http.begin(SERVER_URL);
    http.addHeader("Content-Type", "application/json");

    StaticJsonDocument<1024> doc;
    doc["deviceId"] = "esp32-01";
    doc["sampleRateHz"] = SAMPLE_RATE_HZ;
    doc["leadOff"] = leadOff;

    JsonArray samplesArray = doc.createNestedArray("val");
    for (int i = 0; i < BATCH_SIZE; i++) {
        samplesArray.add(sampleBuffer[i]);
    }

    String jsonString;
    serializeJson(doc, jsonString);

    int httpResponseCode = http.POST(jsonString);
    if (httpResponseCode > 0) {
        // Serial.printf("[http] POST success code: %d\n", httpResponseCode);
    } else {
        Serial.printf("[http] POST error: %s\n", http.errorToString(httpResponseCode).c_str());
    }
    http.end();
}

void setup() {
    Serial.begin(115200);
    pinMode(LOP_PIN, INPUT_PULLUP);
    pinMode(LOM_PIN, INPUT_PULLUP);
    analogReadResolution(12); // ESP32 12-bit ADC (0 - 4095)

    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    Serial.print("[wifi] Connecting to WiFi");
    while (WiFi.status() != WL_CONNECTED) {
        delay(500);
        Serial.print(".");
    }
    Serial.println("\n[wifi] Connected! IP: " + WiFi.localIP().toString());
}

void loop() {
    unsigned long currentMillis = millis();

    if (currentMillis - lastSampleTime >= SAMPLE_INTERVAL_MS) {
        lastSampleTime = currentMillis;

        // 1. Check Lead-off status (AD8232 LO+ / LO-)
        bool leadOff = (digitalRead(LOP_PIN) == HIGH) || (digitalRead(LOM_PIN) == HIGH);

        // 2. Read raw ECG Analog ADC (0-4095)
        int rawVal = analogRead(ECG_PIN);

        // 3. Apply Butterworth Bandpass + 50Hz Notch Filter
        float bandpassVal = applyButterworthBandpass(rawVal);
        float filteredVal = apply50HzNotch(bandpassVal);

        // Store filtered sample
        sampleBuffer[bufferIndex++] = (int)filteredVal;

        // 4. Batch Transmit when buffer is full
        if (bufferIndex >= BATCH_SIZE) {
            sendBatchPayload(leadOff);
            bufferIndex = 0;
        }
    }
}
