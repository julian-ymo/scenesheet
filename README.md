# SceneSheet

Script → breakdown sheet, AD schedule / stripboard, call sheet, storyboard (with sketch tool) and moodboard. Myanmar + English.

- `public/index.html` — the whole app (static)
- `netlify/functions/ai.mjs` — `/api/ai`, streams Claude via Netlify AI Gateway (no API key needed)
- Optional env var `APP_PASSCODE` locks the AI endpoint; `AI_MODEL` overrides the model.
