# Elevate Realty Backend
Python FastAPI + MongoDB backend for Elevate Realty frontend.

## Setup
- Create `.env` file from `.env.example` and paste your MongoDB Atlas URL
- `pip install -r requirements.txt`
- `py seed_users.py`
- `uvicorn main:app --reload --port 8000`
- Open http://localhost:8000 to check status

## Workspace users

| Email | Role | Sign-in destination |
| --- | --- | --- |
| admin@elevaterealty.in | admin | `/admin` |
| sales@elevaterealty.in | sales | `/sales` |
| organisation@elevaterealty.in | organisation | `/organisation` |

From the repository root, run `py backend\seed_users.py` to create or update the Sales and Organisation accounts. Their bcrypt password hashes are stored in `seed_users.py`; the seed does not modify the existing admin account or its password.

## APIs

| Method | Path | Who can use | Purpose |
| --- | --- | --- | --- |
| GET | `/` | public | health check |
| POST | `/api/login` | public | login, returns token and role |
| GET | `/api/me` | logged in user | current user details |
| GET | `/api/leads` | admin, sales, organisation | list shared sales leads |
| POST | `/api/leads` | admin, sales, organisation | add a sales lead |
| PATCH | `/api/leads/{id}` | admin, sales, organisation | update a lead's pipeline stage |
| POST | `/api/enquiries` | public | save a website enquiry and add it to the sales leads |
| POST | `/api/calculate` | public | shared locality forecast calculation |
| GET | `/api/growth-forecast?location=Kokapet` | public | growth forecast percent |
| GET | `/api/localities` | public | locality dropdown and current forecast metadata |
| GET | `/api/forecast?locality=Kokapet&amount=10000000&type=Apartment&years=5` | public | forecast values, scenarios, and approved drivers |
| GET | `/api/forecast-drivers?locality=Kokapet` | public | top approved locality drivers |
| GET | `/api/forecast` | public | legacy area forecast configuration |
| GET | `/api/market-feed` | public | latest market price per area |
| POST | `/api/admin/market-feed` | admin only | feed market price, auto growth percent |
| POST | `/api/admin/users` | admin only | create user |
| PUT | `/api/admin/forecast` | admin only | manually update growth percent |
| POST, PUT | `/api/admin/localities` | admin only | create or update locality forecast inputs |
| GET | `/api/admin/infrastructure-events` | admin only | list pending and approved drivers |
| POST | `/api/admin/infrastructure-events` | admin only | add a locality driver |
| PATCH | `/api/admin/infrastructure-events/{id}/approve` | admin only | approve a driver for forecast use |
| DELETE | `/api/admin/infrastructure-events/{id}` | admin only | remove a driver |
| POST | `/api/report-requests` | public | save a report request and create an admin enquiry |

Forecasts use locality-specific infrastructure, momentum, and supply inputs. Likely values compound locality growth for five years, then fade to the city baseline; low/high cases use the configured margins. Forecasts are unavailable when a locality has zero data points. Kokapet's seeded inputs and drivers are explicitly marked illustrative and exist to verify the sample calculation; replace them with reviewed data before relying on production outputs. Report requests do not generate a PDF.

On startup, existing enquiries are migrated to leads idempotently. A single lead with `source: "test"` is added only when both collections have no data. Forecast report requests also appear in the sales leads list.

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
