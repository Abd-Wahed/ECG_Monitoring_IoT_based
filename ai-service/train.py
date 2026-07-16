import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
import joblib
import os

def train():
    csv_path = "mitbih_train.csv"
    if not os.path.exists(csv_path):
        print(f"Error: {csv_path} not found.")
        return

    print("Loading mitbih_train.csv dataset... (this may take 10-15 seconds)")
    # Since the CSV is 400MB+, we load it directly
    data = pd.read_csv(csv_path, header=None)
    print("Dataset loaded successfully.")

    X = data.iloc[:, :187].values
    y = data.iloc[:, 187].values.astype(int)

    # Class mappings:
    # 0: Normal
    # 1: Supraventricular
    # 2: Ventricular
    # 3: Fusion
    # 4: Unclassifiable/Arrhythmia

    print("Initial class distribution:", np.bincount(y))

    # Balanced sampling to avoid model predicting 0 for all classes
    unique_classes = np.unique(y)
    indices_to_keep = []
    for c in unique_classes:
        class_indices = np.where(y == c)[0]
        # Keep up to 6000 samples per class
        n_samples = min(len(class_indices), 6000)
        np.random.seed(42)
        sampled = np.random.choice(class_indices, n_samples, replace=False)
        indices_to_keep.extend(sampled)

    X_balanced = X[indices_to_keep]
    y_balanced = y[indices_to_keep]

    print(f"Balanced dataset size: {len(y_balanced)}")
    print("Balanced class distribution:", np.bincount(y_balanced))

    X_train, X_test, y_train, y_test = train_test_split(
        X_balanced, y_balanced, test_size=0.2, random_state=42, stratify=y_balanced
    )

    print("Training Random Forest Classifier on balanced data...")
    # Use max_depth=12 and n_estimators=60 to keep the model fast and small file size (~10MB)
    clf = RandomForestClassifier(n_estimators=60, max_depth=12, random_state=42, n_jobs=-1)
    clf.fit(X_train, y_train)

    score = clf.score(X_test, y_test)
    print(f"Model validation accuracy: {score:.4f}")

    os.makedirs("model", exist_ok=True)
    model_path = "model/ecg_model.pkl"
    joblib.dump(clf, model_path)
    print(f"Model successfully saved to {model_path}")

if __name__ == "__main__":
    train()
