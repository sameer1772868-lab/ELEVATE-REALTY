# Elevate Realty Backend
Python FastAPI + MongoDB backend for Elevate Realty frontend.

## Setup
- Create `.env` file from `.env.example` and paste your MongoDB Atlas URL
- `pip install -r requirements.txt`
- `python seed_users.py`
- `uvicorn main:app --reload --port 8000`
- Open http://localhost:8000 to check status

## Test Users

| Email | Password | Role |
| --- | --- | --- |
| admin@elevaterealty.in | Admin@123 | admin |
| sales@elevaterealty.in | Sales@123 | sales |
| org@elevaterealty.in | Org@123 | organization |

Note: change passwords before production.

## APIs

| Method | Path | Who can use | Purpose |
| --- | --- | --- | --- |
| GET | `/` | public | health check |
| POST | `/api/login` | public | login, returns token and role |
| GET | `/api/me` | logged in user | current user details |
| POST | `/api/calculate` | public | property calculation |
| GET | `/api/growth-forecast?location=Kokapet` | public | growth forecast percent |
| GET | `/api/forecast` | public | all area forecast percentages |
| GET | `/api/market-feed` | public | latest market price per area |
| POST | `/api/admin/market-feed` | admin only | feed market price, auto growth percent |
| POST | `/api/admin/users` | admin only | create user |
| PUT | `/api/admin/forecast` | admin only | manually update growth percent |

## Deploy on Render
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Environment variables: `MONGO_URI`, `MONGO_DB`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`
- After deploy, run `python seed_users.py` once in Render Shell

## Environment Variables

| Name | Example | Purpose |
| --- | --- | --- |
| `MONGO_URI` | `mongodb+srv://USERNAME:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority` | MongoDB Atlas connection URL |
| `MONGO_DB` | `elevate_realty` | MongoDB database name |
| `JWT_SECRET` | `change-this-to-a-long-random-secret` | Secret used to sign login tokens; replace before production |
| `JWT_EXPIRE_MINUTES` | `480` | Login token lifetime in minutes |
