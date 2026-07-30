Smart ECG Monitoring System

A full-stack IoT-based real-time ECG monitoring dashboard:

    client/ — React (Vite) + Tailwind CSS + Firebase Authentication + React Router

    server/ — Express + Socket.IO + MongoDB Atlas

    ai-service/ — FastAPI + TensorFlow/Keras (CNN Model with 98.4% Accuracy)

    hardware/ — ESP32 + AD8232 ECG Sensor

1. System Architecture

The end-to-end data flow of our IoT-based ECG monitoring system, from signal acquisition at the patient side to cloud storage, backend processing, and real-time web dashboard visualization:

(Note: Make sure to place your system architecture image in your repository and name it system-architecture.png, or link it accordingly).
2. Project Implementation & Live Setup

Here is the practical implementation of our system showing the hardware setup (ESP32 + AD8232 connected to a user) and the live web dashboard rendering real-time ECG waveforms:

(Note: Save your live project photos in your repository as live-implementation-1.png and live-implementation-2.png).
3. Testing & Signal Validation (MATLAB)

To ensure high-precision data before feeding it into our backend peak-detection and AI models, raw signals acquired from the AD8232 sensor were processed and filtered using MATLAB:

    Filtering Techniques: Applied a 0.5 Hz – 40 Hz Bandpass filter combined with a 50 Hz Notch filter to successfully eliminate power-line interference and baseline wander.

    Waveform Accuracy: The cleaned waveform successfully preserves all essential clinical R-peaks while completely removing high-frequency background noise.

(Note: Save your MATLAB validation graph as matlab-validation.png).
4. AI Model Performance

    Model Type: Convolutional Neural Network (CNN)

    Training Dataset: Trained on 87,000+ clean ECG records.

    Validation Accuracy: Achieved an impressive 98.4% Accuracy across training epochs, serving as a reliable clinical support tool for detecting cardiac abnormalities.

Prerequisites & Quick Setup

    Node.js 18+ and npm installed (node -v, npm -v)

    Python 3.10+ installed (python3 --version)

    Free MongoDB Atlas account

    Free Firebase account
