# SceneSheet

Script → breakdown sheet, AD schedule / stripboard, call sheet, storyboard (with sketch tool) and moodboard. Myanmar + English.

- `public/index.html` — the whole app (static)
- `netlify/functions/ai.mjs` — `/api/ai`: Gemini free tier when `GEMINI_FREE_KEY` is set (model: `GEMINI_MODEL`, default gemini-4-hydrogen), otherwise Claude via Netlify AI Gateway
- Optional env var `APP_PASSCODE` locks the AI endpoint; `AI_MODEL` overrides the model.
