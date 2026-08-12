# IoT-Based Real-Time ECG Monitoring & AI-Driven Anomaly Detection System

A full-stack, real-time IoT and AI-powered health monitoring platform designed to capture, stream, process, and analyze electrocardiogram (ECG) data remotely. This system bridges wearable hardware with cloud intelligence to assist doctors and users in tracking cardiac health efficiently.

---
 
## 🌟 Key Features
- **Real-Time Signal Acquisition:** Streams live ECG signals via ESP32 and AD8232 sensor .
- **Web-Based Live Dashboard:** Interactive React & Tailwind CSS dashboard with real-time waveform streaming using Socket.IO.
- **Advanced Signal Processing:** MATLAB-based filtering (0.5–40 Hz Bandpass and 50 Hz Notch filters) to eliminate power-line interference and noise.
- **AI-Powered Diagnostics:** Convolutional Neural Network (CNN) trained on over 87,000+ records to classify normal and abnormal cardiac conditions with high precision.
- **Instant Emergency Alerts:** Detects out-of-range heart rates (BPM) and triggers instant anomaly notifications.
- **Automated Reports & History:** Secure cloud storage with MongoDB Atlas and downloadable session reports.

---

## 📐 System Architecture

The end-to-end data flow of our platform—from signal acquisition at the patient side to backend processing, cloud logging,and AI prediction:

![System Architecture Diagram](image/system-architecture.png)

---

## 📸 Project Implementation & Live Setup

Here is the practical deployment showing the hardware prototype (ESP32 + AD8232 connected to a user or patient) and the web interface rendering live ECG waveforms:

<p align="center">
  <img src="image/live-implementation-1.jpeg" width="48%" alt="Live Implementation Setup">
  <img src="image/live-implementation-2.jpeg" width="48%" alt="Web Dashboard Live View">
</p>

---

## 📊 Testing & Signal Validation (MATLAB)

Raw signals acquired from physical sensors often contain baseline wander and high-frequency noise. We applied precise digital filters to ensure high-fidelity data before feeding it into our backend and AI models:

![MATLAB Filtering and Validation](image/matlab-validation.png)

- **Filters Applied:** 0.5–40 Hz Bandpass filter + 50 Hz Notch filter.
- **Result:** Successfully removes power-line interference while completely preserving crucial clinical R-peaks.

---

## 🤖 AI Model Performance

- **Model Architecture:** Convolutional Neural Network (CNN)
- **Training Dataset:** 87,000+ clean ECG records.
- **Validation Accuracy:** Achieved an impressive **98.4% Validation Accuracy** across training epochs, serving as a robust clinical support tool for anomaly detection.
<p align="center">
  <img src="image/Ai-performance.png" width="80%" alt="Live Implementation Setup">
</p>

---

## 🛠️ Tech Stack

* **Hardware:** ESP32 Microcontroller, AD8232 ECG Sensor
* **Frontend:** React (Vite), Tailwind CSS, Firebase Authentication, React Router
* **Backend:** Node.js, Express.js, Socket.IO
* **Database:** MongoDB Atlas
* **AI & Signal Processing:** Python, FastAPI, TensorFlow/Keras, MATLAB

---

---

## 🚀 Getting Started (Quick Setup)

### Prerequisites
- Node.js 18+ and npm installed (`node -v`, `npm -v`)
- Python 3.10+ installed (`python3 --version`)
- A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) account
- A free [Firebase](https://console.firebase.google.com/) account

### 1. Server Setup
```bash
cd server
npm install
# Configure your MONGO_URI in .env
npm run dev
```

### 3. AI Service Setup
```bash
cd ai-service
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
### 2. Client Setup
```bash
cd client
npm install
# Configure your Firebase keys and VITE_SERVER_URL in .env
npm run dev
```
