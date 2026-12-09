# SoundSigns speech-to-ISL service (experimental)

A separate Flask service that turns confirmed speech text into ISL gloss. It lives under `backend/services/` for folder organization, but runs as its own process, independent from `backend/app/`.

## Permission

The translation logic here was adapted with the original SoundSigns project author's permission to reuse the code.

## How it works

`transcription.py` exposes `POST /translate` and `GET /health`. It calls Requesty's OpenAI-compatible router (the same integration used in `backend/app/suggestions.py`) to turn text into ISL gloss, sharing the same Requesty key as the rest of SignBridge.

This service only returns gloss text, it never touches the video files.

## Requires a Requesty API key

Without `REQUESTY_API_KEY` set, `/health` still responds normally, but `/translate` returns a clear error instead of a fake translation. Copy `.env.example` to `.env` and fill in your key to enable real translations.

## Running it

```
cd backend/services/soundsigns
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python transcription.py
# listens on http://127.0.0.1:8122
```

Or run `npm run dev:all` from the repo root to start it alongside everything else.
