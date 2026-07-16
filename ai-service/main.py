# pyrefly: ignore [missing-import]
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional
import numpy as np
# pyrefly: ignore [missing-import]
import joblib
import os
import uvicorn

app = FastAPI(title="Smart ECG AI Service")

LABELS = ["normal", "supraventricular", "ventricular", "fusion", "arrhythmia"]

# Load model
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "model", "ecg_model.pkl")
model = None
if os.path.exists(MODEL_PATH):
    try:
        model = joblib.load(MODEL_PATH)
        print(f"Loaded trained ECG model from {MODEL_PATH}")
    except Exception as e:
        print(f"Error loading model: {e}")
else:
    print(f"Warning: Model file not found at {MODEL_PATH}. Using mock predictions.")



class EcgWindow(BaseModel):
    deviceId: str
    samples: List[float]
    sampleRateHz: Optional[float] = 130
    bpm: Optional[float] = None


class Prediction(BaseModel):
    label: str
    confidence: float


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": model is not None}


@app.post("/predict", response_model=Prediction)
def predict(window: EcgWindow):
    return run_inference(window)


def resample_signal(samples, target_len=187):
    if len(samples) == target_len:
        return samples
    original_indices = np.linspace(0, len(samples) - 1, len(samples))
    target_indices = np.linspace(0, len(samples) - 1, target_len)
    return np.interp(target_indices, original_indices, samples)


def run_inference(window: EcgWindow) -> Prediction:
    if model is None or not window.samples:
        bpm = window.bpm or 75
        if bpm > 100 or bpm < 60:
            return Prediction(label="arrhythmia", confidence=0.80)
        return Prediction(label="normal", confidence=0.90)

    try:
        # 1. Normalization & Resampling
        samples = np.array(window.samples)
        min_val = np.min(samples)
        max_val = np.max(samples)
        if max_val - min_val > 0:
            samples = (samples - min_val) / (max_val - min_val)
        else:
            samples = np.zeros_like(samples)

        resampled = resample_signal(samples, target_len=187)

        # 2. Reshape for prediction
        input_data = resampled.reshape(1, -1)

        # 3. Predict class probabilities
        probs = model.predict_proba(input_data)[0]
        pred_idx = int(np.argmax(probs))
        confidence = float(probs[pred_idx])

        return Prediction(label=LABELS[pred_idx], confidence=round(confidence, 2))
    except Exception as e:
        print(f"Inference error: {e}")
        return Prediction(label="unknown", confidence=0.0)
if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=int(os.environ.get("PORT", 8000)))