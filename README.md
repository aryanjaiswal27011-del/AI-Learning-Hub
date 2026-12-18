# AI Learning Hub

A beginner-friendly full-stack website for learning AI basics. The frontend is a responsive single page. The backend uses Node.js built-in HTTP and SQLite modules, so there are no third-party dependencies to install.

## Run it

1. Install Node.js 24 or newer.
2. Open a terminal in this folder.
3. Run `node server.mjs`.
4. Open `http://127.0.0.1:3000` in a browser.

The server creates `data/ai_learning_hub.db` automatically the first time it runs and adds the sample lessons and quiz questions. Lesson completion and quiz attempts are stored in SQLite, so they remain after a server restart.

## What is included

- Six short AI lessons with category filters and search.
- Readable lesson detail, with mark complete and undo controls.
- Four multiple-choice quiz questions with explanations and a running score.
- A REST API served by the same local server.
- SQLite tables for lessons, progress, quiz questions, and quiz attempts.

The app listens on `127.0.0.1` so it is available on your own computer. It does not include accounts or remote hosting.


