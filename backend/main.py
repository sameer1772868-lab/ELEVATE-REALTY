import logging
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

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

    if await database["properties"].count_documents({}) == 0:
        now = datetime.now(timezone.utc)
        await database["properties"].insert_many([
            {
                "title": "Skyline Residences",
                "location": "Kokapet",
                "type": "Apartment",
                "bhk": "3 BHK",
                "listing": "Buy",
                "price": 14500000,
                "area_sqft": 1850,
                "image_url": "",
                "description": "",
                "status": "Live",
                "created_at": now,
                "updated_at": now,
            },
            {
                "title": "Olive Park Living",
                "location": "Kondapur",
                "type": "Apartment",
                "bhk": "2 BHK",
                "listing": "Rent",
                "price": 38000,
                "area_sqft": 1180,
                "image_url": "",
                "description": "",
                "status": "Live",
                "created_at": now,
                "updated_at": now,
            },
        ])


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
        if not user_id or not isinstance(role, str) or not role:
            raise HTTPException(status_code=401, detail="Session expired, please login again")
        return {"id": user_id, "role": role}
    except JWTError as error:
        raise HTTPException(status_code=401, detail="Session expired, please login again") from error


def require_admin(user=Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Session expired, please login again")
    return user


def require_property_staff(user=Depends(get_current_user)):
    if user["role"] not in {"admin", "sales", "organization", "organisation"}:
        raise HTTPException(status_code=403, detail="Not authorized")
    return user


def serialize_document(document):
    result = {key: value for key, value in document.items() if key != "_id"}
    result["id"] = str(document["_id"])
    for key in ("created_at", "updated_at"):
        if isinstance(result.get(key), datetime):
            result[key] = result[key].isoformat()
    return result


def format_indian_number(value: float) -> str:
    integer = str(int(round(value)))
    if len(integer) <= 3:
        return integer
    groups = [integer[-3:]]
    remaining = integer[:-3]
    while remaining:
        groups.insert(0, remaining[-2:])
        remaining = remaining[:-2]
    return ",".join(groups)


def serialize_property(document):
    result = serialize_document(document)
    price = float(document["price"])
    if document["listing"] == "Buy":
        result["price_label"] = (
            f"₹{price / 10000000:.2f} Cr"
            if price >= 10000000
            else f"₹{price / 100000:.1f} L"
        )
    else:
        result["price_label"] = f"₹{format_indian_number(price)}"
    return result


def object_id_or_404(document_id: str):
    try:
        return ObjectId(document_id)
    except InvalidId as error:
        raise HTTPException(status_code=404, detail="Record not found") from error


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


class PropertyRequest(BaseModel):
    title: str = Field(min_length=1)
    location: str = Field(min_length=1)
    type: str = Field(min_length=1)
    bhk: str = Field(min_length=1)
    listing: Literal["Buy", "Rent"]
    price: float = Field(gt=0)
    area_sqft: float = Field(gt=0)
    image_url: str = ""
    description: str = ""
    status: Literal["Live", "Archived", "Draft"] = "Live"


class PropertyStatusRequest(BaseModel):
    status: Literal["Live", "Archived", "Draft"]


class EnquiryRequest(BaseModel):
    name: str = Field(min_length=1)
    phone: str = Field(min_length=1)
    email: str = Field(min_length=1)
    property_id: Optional[str] = None
    property_title: Optional[str] = None
    message: str = ""
    source: str = Field(min_length=1)


class EnquiryStatusRequest(BaseModel):
    status: Literal["New", "Contacted", "Closed"]


class OwnerSubmissionRequest(BaseModel):
    owner_name: str = Field(min_length=1)
    phone: str = Field(min_length=1)
    email: str = Field(min_length=1)
    location: str = Field(min_length=1)
    type: str = Field(min_length=1)
    area_sqft: float = Field(gt=0)
    expected_price: float = Field(gt=0)
    message: str = ""


class OwnerSubmissionStatusRequest(BaseModel):
    status: Literal["New", "Contacted", "Approved", "Rejected"]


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


@app.get("/api/properties")
async def get_properties(
    listing: Optional[Literal["Buy", "Rent"]] = Query(default=None),
    status: Literal["Live"] = Query(default="Live"),
    location: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    require_mongodb()
    filters = {"status": status}
    if listing:
        filters["listing"] = listing
    if location and location.strip():
        filters["location"] = {"$regex": re.escape(location.strip()), "$options": "i"}
    if search and search.strip():
        term = {"$regex": re.escape(search.strip()), "$options": "i"}
        filters["$or"] = [
            {"title": term},
            {"location": term},
            {"type": term},
            {"bhk": term},
        ]
    records = await database["properties"].find(filters).sort("created_at", -1).to_list(length=None)
    return [serialize_property(record) for record in records]


@app.get("/api/admin/properties")
async def get_admin_properties(user=Depends(require_property_staff)):
    require_mongodb()
    records = await database["properties"].find().sort("created_at", -1).to_list(length=None)
    return [serialize_property(record) for record in records]


@app.post("/api/admin/properties")
async def create_property(request: PropertyRequest, user=Depends(require_property_staff)):
    require_mongodb()
    now = datetime.now(timezone.utc)
    document = request.dict()
    document["created_at"] = now
    document["updated_at"] = now
    result = await database["properties"].insert_one(document)
    document["_id"] = result.inserted_id
    return serialize_property(document)


@app.put("/api/admin/properties/{property_id}")
async def update_property(
    property_id: str,
    request: PropertyRequest,
    user=Depends(require_property_staff),
):
    require_mongodb()
    document_id = object_id_or_404(property_id)
    document = request.dict()
    document["updated_at"] = datetime.now(timezone.utc)
    result = await database["properties"].find_one_and_update(
        {"_id": document_id},
        {"$set": document},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Property not found")
    return serialize_property(result)


@app.patch("/api/admin/properties/{property_id}/status")
async def update_property_status(
    property_id: str,
    request: PropertyStatusRequest,
    user=Depends(require_property_staff),
):
    require_mongodb()
    document_id = object_id_or_404(property_id)
    result = await database["properties"].find_one_and_update(
        {"_id": document_id},
        {"$set": {"status": request.status, "updated_at": datetime.now(timezone.utc)}},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Property not found")
    return serialize_property(result)


@app.delete("/api/admin/properties/{property_id}")
async def delete_property(property_id: str, user=Depends(require_admin)):
    require_mongodb()
    document_id = object_id_or_404(property_id)
    result = await database["properties"].delete_one({"_id": document_id})
    if not result.deleted_count:
        raise HTTPException(status_code=404, detail="Property not found")
    return {"id": property_id, "message": "Property deleted"}


@app.post("/api/enquiries")
async def create_enquiry(request: EnquiryRequest):
    require_mongodb()
    document = request.dict()
    document.update(status="New", created_at=datetime.now(timezone.utc))
    result = await database["enquiries"].insert_one(document)
    document["_id"] = result.inserted_id
    return serialize_document(document)


@app.get("/api/admin/enquiries")
async def get_admin_enquiries(user=Depends(require_property_staff)):
    require_mongodb()
    records = await database["enquiries"].find().sort("created_at", -1).to_list(length=None)
    return [serialize_document(record) for record in records]


@app.patch("/api/admin/enquiries/{enquiry_id}/status")
async def update_enquiry_status(
    enquiry_id: str,
    request: EnquiryStatusRequest,
    user=Depends(require_property_staff),
):
    require_mongodb()
    document_id = object_id_or_404(enquiry_id)
    result = await database["enquiries"].find_one_and_update(
        {"_id": document_id},
        {"$set": {"status": request.status}},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    return serialize_document(result)


@app.post("/api/owner-submissions")
async def create_owner_submission(request: OwnerSubmissionRequest):
    require_mongodb()
    document = request.dict()
    document.update(status="New", created_at=datetime.now(timezone.utc))
    result = await database["owner_submissions"].insert_one(document)
    document["_id"] = result.inserted_id
    return serialize_document(document)


@app.get("/api/admin/owner-submissions")
async def get_admin_owner_submissions(user=Depends(require_property_staff)):
    require_mongodb()
    records = await database["owner_submissions"].find().sort("created_at", -1).to_list(length=None)
    return [serialize_document(record) for record in records]


@app.patch("/api/admin/owner-submissions/{submission_id}/status")
async def update_owner_submission_status(
    submission_id: str,
    request: OwnerSubmissionStatusRequest,
    user=Depends(require_property_staff),
):
    require_mongodb()
    document_id = object_id_or_404(submission_id)
    result = await database["owner_submissions"].find_one_and_update(
        {"_id": document_id},
        {"$set": {"status": request.status}},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Owner submission not found")
    return serialize_document(result)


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
