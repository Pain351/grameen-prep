# Interview Prep — Senior Manager (IT)

Interactive study app for the Grameen Bikas Laghubitta interview, in four tracks:

- **GBLBS**: history, scale, structure, numbers, branch operations, the interview drill
- **Microfinance**: the model, Nepal's crisis and NRB rules, the numbers, the 10-slide paper
- **IT**: computers, networks, core banking, security and AI, IT management, the 19-slide IT deck
- **Economics**: micro, macro and monetary policy, the economics of microfinance

Each module has lessons, flashcards, a quiz and explain-in-your-own-words practice. Each track also has a narrated explainer that plays in the page: animated scenes synced to voice-over clips in `audio/`, made with the Kokoro TTS model. If a clip is missing, the browser's own voice reads the script.

## Progress

- **Hosted (GitHub Pages):** progress is kept only in that browser (`localStorage`). It starts empty and is never shared with the local copy.
- **Local:** `start.bat` (or `python server.py`) → http://127.0.0.1:8765. Progress is saved to `progress.json`, which is git-ignored.

Site: https://pain351.github.io/grameen-prep/
