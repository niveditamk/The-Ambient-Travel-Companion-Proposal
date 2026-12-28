# ATC Backend & Python ML Service (`:3000` & `:8000`)

Common Fastify server, SQLite + Drizzle ORM database (`database/atc.db`), Google ADK agents (`packages/agents`), event worker, and Python FastAPI ML service (`ml-service/`).

Open this folder directly in Microsoft Visual Studio Code (`File -> Open Folder -> ATC-Backend`).

## Commands
```powershell
npm install
npm run build
npm run dev:server
.\ml-service\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
