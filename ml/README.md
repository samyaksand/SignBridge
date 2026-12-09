# ML pipeline

Code for a future ISL sign-recognition model. Nothing here has been trained on real data yet, everything is tested against synthetic placeholder data to prove the pipeline works end to end.

See `docs/MODEL_CARD.md` for the honest status, and `docs/DATASET.md` for notes on the INCLUDE dataset this is meant to eventually train on.

## What's here

- `config/words.json`: target word list (33 words)
- `src/normalization.py`: landmark normalization (centering, scaling, resampling to 32 frames)
- `src/model.py`: a PyTorch GRU classifier baseline
- `src/splits.py`: signer-independent train/val/test splitting
- `src/augmentation.py`: rotation/scale/translation/time jitter for training data
- `scripts/extract_landmarks.py`: real MediaPipe-based landmark extraction
- `scripts/train_smoke_test.py` / `export_onnx_smoke_test.py`: synthetic smoke tests, not real training
- `artifacts/smoke_test/`: output of the smoke tests only, not a real model
- `models/`: Google's generic pretrained hand/pose detector weights

## Running the tests

```
python -m pytest ml/tests -v
```

## What's left for a real trained model

Download the real INCLUDE dataset, extract real landmarks, train the GRU model for real, then wire a real export into the app. See `docs/MODEL_CARD.md` and `docs/DATASET.md` for the specifics.
