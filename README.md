# Interview Prep — Senior Manager (IT)

Interactive study app with animated/interactive diagrams, missions, flashcards, quizzes and explain-in-your-own-words practice across all 8 modules (Days 1–5).

## Use on your phone via GitHub Pages

1. Create a new repository on GitHub (e.g. `grameen-prep` — can be Public or Private if your GitHub plan supports Pages on private repos).
2. From inside this `study/` folder, push to GitHub:
   ```powershell
   git remote add origin https://github.com/Pain351/grameen-prep.git
   git branch -M main
   git push -u origin main
   ```
3. In your GitHub repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Open `https://pain351.github.io/grameen-prep/` on your phone. Progress automatically saves in your phone's browser (`localStorage`).

## Run locally on PC

Double-click `start.bat` or run `python server.py --open`, then open `http://127.0.0.1:8765`.
