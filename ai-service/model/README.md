# Model folder

Put your trained model here, e.g. `ecg_trained_brain.h5`.

Then in `main.py`:

```python
import tensorflow as tf
model = tf.keras.models.load_model("model/ecg_trained_brain.h5")
```

and replace the mock logic in `run_inference()` with real preprocessing
+ `model.predict(...)`.
