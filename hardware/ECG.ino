#include <WiFi.h>
#include <WiFiManager.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const int ECG_OUTPUT_PIN = 36;
const int LO_PLUS = 32;
const int LO_MINUS = 33;


 const char* serverUrl = "http://192.168.0.114:5000/api/ecg-push";


//const char* serverUrl = "https://ecg-monitoring-iot-based.onrender.com/api/ecg-push";/


unsigned long previousMillis = 0;
const long interval = 20; 

void setup() {
  Serial.begin(115200);
  WiFiManager wm;
  
 
  wm.resetSettings(); 

  if (!wm.autoConnect("ECG_Monitor_Setup")) {
    Serial.println("Failed to connect");
    ESP.restart();
  }
}

//void loop() {
//  Serial.println("Loop is running...");
//  unsigned long currentMillis = millis();
////  int ecgValue = analogRead(ECG_OUTPUT_PIN);

//  if (currentMillis - previousMillis >= interval) {
//    previousMillis = currentMillis;
//
//    int loPlus = digitalRead(LO_PLUS);
//    int loMinus = digitalRead(LO_MINUS);
//
//    if ((loPlus == HIGH) || (loMinus == HIGH)) {
//      Serial.println("Leads Off Detected! Check electrodes.");
//    } else {
//      int ecgValue = analogRead(ECG_OUTPUT_PIN);
//      Serial.print("Value: "); 
//      Serial.println(ecgValue); 
//      
//      sendEcgData(ecgValue);
//    }
//  }
//}

void loop() {
  Serial.println("Loop is running...");
  

  int ecgValue = analogRead(ECG_OUTPUT_PIN);
  sendEcgData(ecgValue);
static float filteredValue = 0;
filteredValue = (0.9 * filteredValue) + (0.1 * ecgValue); 
Serial.println(filteredValue);
  
  Serial.print("Raw ECG Value: ");
  Serial.println(ecgValue); 
  

  Serial.print("LO+: "); Serial.print(digitalRead(LO_PLUS));
  Serial.print(" | LO-: "); Serial.println(digitalRead(LO_MINUS));

  delay(500);
}


void sendEcgData(int value) {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");

    
    String jsonPayload = "{\"val\":" + String(value) + ", \"deviceId\":\"esp32-01\"}";
    
    
    int httpResponseCode = http.POST(jsonPayload);
    Serial.print("HTTP Response code: ");
    Serial.println(httpResponseCode);

    if (httpResponseCode > 0) {
    
      Serial.printf("Data sent: %d, Response: %d\n", value, httpResponseCode);
    } else {
      Serial.printf("Error on sending POST: %s\n", http.errorToString(httpResponseCode).c_str());
    }

    http.end();
  } else {
    Serial.println("WiFi Disconnected!");
  }
}
