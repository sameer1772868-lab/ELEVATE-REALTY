import logging
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from jose import JWTError, jwt
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError, PyMongoError
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.exceptions import HTTPException as StarletteHTTPException

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "elevate_realty")
JWT_SECRET = os.getenv("JWT_SECRET", "change-this-secret")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "480"))

logger = logging.getLogger(__name__)
limiter = Limiter(key_func=get_remote_address)
mongo_client: Optional[AsyncIOMotorClient] = None
database = None
mongo_available = False
password_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

app = FastAPI(title="Elevate Realty API")
app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "https://elevate-realty-c73f.vercel.app",
        "https://elevate-realty-silk.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, error: StarletteHTTPException):
    message = error.detail if isinstance(error.detail, str) else str(error.detail)
    return JSONResponse(status_code=error.status_code, content={"message": message})


@app.exception_handler(RateLimitExceeded)
async def rate_limit_exception_handler(request: Request, error: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"message": "Too many attempts. Please try again after 1 minute."},
    )


@app.exception_handler(PyMongoError)
async def mongo_exception_handler(request: Request, error: PyMongoError):
    global mongo_available
    mongo_available = False
    logger.exception("MongoDB request failed")
    return JSONResponse(status_code=503, content={"message": "MongoDB not reachable"})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, error: Exception):
    logger.exception("Unhandled API error")
    return JSONResponse(
        status_code=500,
        content={"message": "Something went wrong. Please try again."},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, error: RequestValidationError):
    message = (
        "Email and password are required."
        if request.url.path == "/api/login"
        else "Invalid input. Please check and try again."
    )
    return JSONResponse(status_code=400, content={"message": message})


@app.on_event("startup")
async def startup():
    global mongo_client, database, mongo_available
    mongo_client = AsyncIOMotorClient(MONGO_URI, serverSelectionTimeoutMS=2000)
    database = mongo_client[MONGO_DB]
    try:
        await database.command("ping")
    except PyMongoError:
        mongo_available = False
        logger.exception("MongoDB is not reachable at startup")
        return

    mongo_available = True
    indexes = (
        ("users", "email", {"unique": True}),
        ("market_feed", [("area", 1), ("date", -1)], {}),
        ("area_forecasts", "area", {}),
    )
    for collection, keys, options in indexes:
        try:
            await database[collection].create_index(keys, **options)
        except PyMongoError:
            logger.exception("Unable to create MongoDB index on %s", collection)


@app.on_event("shutdown")
async def shutdown():
    if mongo_client:
        mongo_client.close()


def require_mongodb():
    if not mongo_available:
        raise HTTPException(status_code=503, detail="MongoDB not reachable")


def escaped_area_regex(area: str):
    return {"$regex": f"^{re.escape(area.strip())}$", "$options": "i"}


def create_access_token(user_id: str, role: str):
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def get_current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Session expired, please login again")

    token = authorization.removeprefix("Bearer ").strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        role = payload.get("role")
        if not user_id or role not in {"admin", "sales", "organization"}:
            raise HTTPException(status_code=401, detail="Session expired, please login again")
        return {"id": user_id, "role": role}
    except JWTError as error:
        raise HTTPException(status_code=401, detail="Session expired, please login again") from error


def require_admin(user=Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Session expired, please login again")
    return user


class CalculationRequest(BaseModel):
    property_price: float = Field(gt=0)
    area_sqft: Optional[float] = Field(default=None, gt=0)
    location: str
    type: str
    years: int = Field(default=5, gt=0)


class ValuationRequest(BaseModel):
    location: str = Field(min_length=1)
    type: str = Field(min_length=1)
    area_sqft: float = Field(gt=0)


class LoginRequest(BaseModel):
    email: str
    password: str


class MarketFeedRequest(BaseModel):
    area: str = Field(min_length=1)
    price_per_sqft: float = Field(gt=0)
    source: str = Field(min_length=1)


class AdminUserRequest(BaseModel):
    email: str
    password: str
    role: str


class AdminForecastRequest(BaseModel):
    area: str = Field(min_length=1)
    growth_percent: float


LOCATION_GROWTH = {
    "kokapet": 5.0,
    "financial district": 4.8,
    "narsingi": 4.6,
    "tellapur": 4.4,
    "hitec city": 5.1,
    "gachibowli": 4.9,
    "kondapur": 4.7,
}

LOCATION_PRICE_PER_SQFT = {
    "kokapet": 9500,
    "financial district": 9000,
    "narsingi": 8500,
    "tellapur": 7500,
    "hitec city": 10000,
    "gachibowli": 9200,
    "kondapur": 8800,
}


async def get_annual_growth_percent(location: str) -> float:
    forecast = None
    if mongo_available:
        forecast = await database["area_forecasts"].find_one(
            {"area": escaped_area_regex(location)}
        )

    return (
        float(forecast["growth_percent"])
        if forecast and forecast.get("growth_percent") is not None
        else float(LOCATION_GROWTH.get(location.strip().lower(), 4.5))
    )


@app.get("/")
async def health_check():
    return {"status": "ok", "database": "mongodb" if mongo_available else "not connected"}


@app.post("/api/login")
@limiter.limit("10/minute")
async def login(request: Request, credentials: LoginRequest):
    require_mongodb()
    email = credentials.email.strip().lower()
    user = await database["users"].find_one({"email": email})
    if (
        not user
        or user.get("is_active") is False
        or not (user.get("password_hash") or user.get("password"))
    ):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    stored_password = user.get("password_hash") or user.get("password")
    try:
        password_valid = password_context.verify(credentials.password, stored_password)
    except (TypeError, ValueError):
        password_valid = False

    role = user.get("role")
    if not password_valid or role not in {"admin", "sales", "organization"}:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    user_id = str(user["_id"])
    return {"token": create_access_token(user_id, role), "role": role}


@app.get("/api/me")
async def get_me(user=Depends(get_current_user)):
    require_mongodb()
    try:
        user_id = ObjectId(user["id"])
    except InvalidId as error:
        raise HTTPException(status_code=401, detail="Session expired, please login again") from error

    user_document = await database["users"].find_one({"_id": user_id})
    if not user_document:
        raise HTTPException(status_code=401, detail="Session expired, please login again")

    return {
        "id": str(user_document["_id"]),
        "email": user_document["email"],
        "role": user_document["role"],
    }


@app.post("/api/calculate")
async def calculate(request: CalculationRequest):
    total_price = round(request.property_price, 2)
    price_per_sqft = (
        round(total_price / request.area_sqft, 2)
        if request.area_sqft
        else None
    )
    stamp_duty = round(total_price * 0.06, 2)
    registration = round(total_price * 0.01, 2)
    grand_total = round(total_price + stamp_duty + registration, 2)
    annual_growth_percent = round(
        await get_annual_growth_percent(request.location), 2
    )
    years = request.years
    likely_value = total_price * (1 + annual_growth_percent / 100) ** years
    value_low = total_price * (1 + (annual_growth_percent - 2) / 100) ** years
    value_high = total_price * (1 + (annual_growth_percent + 2) / 100) ** years
    monthly_rent = total_price * 0.03 / 12
    scenarios = []
    for scenario_years, label in (
        (0, "Today"),
        (3, "3y"),
        (5, "5y"),
        (7, "7y"),
        (10, "10y"),
        (15, "15y"),
        (20, "20y"),
    ):
        scenarios.append({
            "years": scenario_years,
            "label": label,
            "likely_value": round(
                total_price * (1 + annual_growth_percent / 100) ** scenario_years, 2
            ),
            "value_low": round(
                total_price * (1 + (annual_growth_percent - 2) / 100) ** scenario_years, 2
            ),
            "value_high": round(
                total_price * (1 + (annual_growth_percent + 2) / 100) ** scenario_years, 2
            ),
        })

    return {
        "total_price": total_price,
        "price_per_sqft": price_per_sqft,
        "stamp_duty": stamp_duty,
        "registration": registration,
        "grand_total": grand_total,
        "years": years,
        "annual_growth_percent": annual_growth_percent,
        "likely_value": round(likely_value, 2),
        "value_low": round(value_low, 2),
        "value_high": round(value_high, 2),
        "monthly_rent": round(monthly_rent, 2),
        "rental_yield_percent": 3.0,
        "value_plus_rent": round(likely_value + monthly_rent * 12 * years, 2),
        "growth_amount": round(likely_value - total_price, 2),
        "forecast_percent": round((likely_value / total_price - 1) * 100, 2),
        "growth_1yr": round(annual_growth_percent, 2),
        "growth_3yr": round(((1 + annual_growth_percent / 100) ** 3 - 1) * 100, 2),
        "growth_5yr": round(((1 + annual_growth_percent / 100) ** 5 - 1) * 100, 2),
        "scenarios": scenarios,
    }


@app.post("/api/valuation")
async def valuation(request: ValuationRequest):
    location = request.location.strip()
    price_per_sqft = None
    if mongo_available:
        latest_market_feed = await database["market_feed"].find_one(
            {"area": escaped_area_regex(location)},
            sort=[("date", -1)],
        )
        if latest_market_feed and latest_market_feed.get("price_per_sqft") is not None:
            price_per_sqft = float(latest_market_feed["price_per_sqft"])

    if price_per_sqft is None:
        price_per_sqft = float(LOCATION_PRICE_PER_SQFT.get(location.lower(), 8000))

    estimated_value = price_per_sqft * request.area_sqft
    annual_growth_percent = round(await get_annual_growth_percent(location), 2)

    return {
        "estimated_value": round(estimated_value, 2),
        "value_low": round(estimated_value * 0.94, 2),
        "value_high": round(estimated_value * 1.06, 2),
        "price_per_sqft": round(price_per_sqft, 2),
        "annual_growth_percent": annual_growth_percent,
        "value_1yr": round(estimated_value * (1 + annual_growth_percent / 100), 2),
        "value_3yr": round(estimated_value * (1 + annual_growth_percent / 100) ** 3, 2),
        "value_5yr": round(estimated_value * (1 + annual_growth_percent / 100) ** 5, 2),
    }


@app.get("/api/growth-forecast")
async def growth_forecast(location: str = Query(..., min_length=1)):
    location = location.strip()
    annual_growth = await get_annual_growth_percent(location)

    return {
        "annual_growth_percent": round(annual_growth, 2),
        "growth_1yr": round(annual_growth, 2),
        "growth_3yr": round(((1 + annual_growth / 100) ** 3 - 1) * 100, 2),
        "growth_5yr": round(((1 + annual_growth / 100) ** 5 - 1) * 100, 2),
    }


@app.post("/api/admin/market-feed")
async def save_market_feed(request: MarketFeedRequest, user=Depends(require_admin)):
    require_mongodb()
    area = request.area.strip()
    latest = await database["market_feed"].find_one(
        {"area": escaped_area_regex(area)},
        sort=[("date", -1)],
    )
    new_price = float(request.price_per_sqft)
    now = datetime.now(timezone.utc)

    if not latest:
        await database["market_feed"].insert_one(
            {
                "area": area,
                "price_per_sqft": new_price,
                "source": request.source.strip(),
                "date": now,
                "created_by": user["id"],
            }
        )
        return {
            "old_price": None,
            "new_price": round(new_price, 2),
            "days_gap": None,
            "growth_percent": None,
            "message": "First price saved. Feed again later to auto-calculate growth %",
        }

    old_price = float(latest["price_per_sqft"])
    previous_date = latest["date"]
    if previous_date.tzinfo is None:
        previous_date = previous_date.replace(tzinfo=timezone.utc)
    days_gap = max((now - previous_date).days, 1)

    if days_gap >= 30:
        growth_percent = ((new_price / old_price) ** (365 / days_gap) - 1) * 100
    else:
        growth_percent = ((new_price - old_price) / old_price) * 100
    growth_percent = round(min(max(growth_percent, -50), 100), 2)

    await database["market_feed"].insert_one(
        {
            "area": area,
            "price_per_sqft": new_price,
            "source": request.source.strip(),
            "date": now,
            "growth_percent": growth_percent,
            "created_by": user["id"],
        }
    )
    await database["area_forecasts"].update_one(
        {"area": escaped_area_regex(area)},
        {"$set": {"area": area, "growth_percent": growth_percent, "updated_at": now}},
        upsert=True,
    )
    return {
        "old_price": round(old_price, 2),
        "new_price": round(new_price, 2),
        "days_gap": days_gap,
        "growth_percent": growth_percent,
        "message": "Market price saved and growth forecast updated",
    }


@app.get("/api/market-feed")
async def get_market_feed():
    require_mongodb()
    cursor = database["market_feed"].find().sort("date", -1)
    records = await cursor.to_list(length=500)

    latest_by_area = {}
    for record in records:
        area_key = str(record["area"]).strip().lower()
        if area_key not in latest_by_area:
            latest_by_area[area_key] = record

    return [
        {
            "area": record["area"],
            "price_per_sqft": record["price_per_sqft"],
            "source": record["source"],
            "date": record["date"].isoformat() if hasattr(record["date"], "isoformat") else str(record["date"]),
        }
        for record in latest_by_area.values()
    ]


@app.post("/api/admin/users")
async def create_admin_user(request: AdminUserRequest, user=Depends(require_admin)):
    require_mongodb()
    email = request.email.strip().lower()
    if not email or not request.password:
        raise HTTPException(status_code=400, detail="Email and password are required.")
    if request.role not in {"admin", "sales", "organization"}:
        raise HTTPException(status_code=400, detail="Invalid role")
    if await database["users"].find_one({"email": email}, {"_id": 1}):
        raise HTTPException(status_code=400, detail="Email already exists")

    now = datetime.now(timezone.utc)
    user_document = {
        "email": email,
        "password_hash": password_context.hash(request.password),
        "role": request.role,
        "is_active": True,
        "created_at": now,
    }
    try:
        result = await database["users"].insert_one(user_document)
    except DuplicateKeyError as error:
        raise HTTPException(status_code=400, detail="Email already exists") from error

    return {"id": str(result.inserted_id), "email": email, "role": request.role}


@app.put("/api/admin/forecast")
async def update_admin_forecast(request: AdminForecastRequest, user=Depends(require_admin)):
    require_mongodb()
    area = request.area.strip()
    growth_percent = float(request.growth_percent)
    if not area:
        raise HTTPException(status_code=400, detail="Area is required")
    if not -50 <= growth_percent <= 100:
        raise HTTPException(status_code=400, detail="Growth percent must be between -50 and 100")

    await database["area_forecasts"].update_one(
        {"area": escaped_area_regex(area)},
        {"$set": {"area": area, "growth_percent": growth_percent, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    return {
        "area": area,
        "growth_percent": growth_percent,
        "message": "Growth forecast updated",
    }


@app.get("/api/forecast")
async def get_forecast():
    require_mongodb()
    config = await database["forecast_config"].find_one({"key": "default_growth"})
    default_growth = float(config["growth_percent"]) if config and config.get("growth_percent") is not None else 5.0
    cursor = database["area_forecasts"].find(
        {},
        {"_id": 0, "area": 1, "growth_percent": 1},
    ).sort("area", 1)
    areas = await cursor.to_list(length=500)

    return {
        "default_growth_percent": round(default_growth, 2),
        "areas": [
            {"area": area["area"], "growth_percent": round(float(area["growth_percent"]), 2)}
            for area in areas
            if area.get("area") and area.get("growth_percent") is not None
        ],
    }
