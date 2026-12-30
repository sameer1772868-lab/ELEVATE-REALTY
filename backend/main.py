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
        ("localities", "name_key", {"unique": True}),
        ("infrastructure_events", [("locality_key", 1), ("approved", 1)], {}),
        ("report_requests", "created_at", {}),
        ("leads", "created_at", {}),
        ("leads", "source_enquiry_id", {"unique": True, "sparse": True}),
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

    await seed_forecast_data(datetime.now(timezone.utc))
    await migrate_enquiries_to_leads()
    await seed_test_lead_if_empty(datetime.now(timezone.utc))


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


def lead_from_enquiry_record(enquiry, source_enquiry_id=None):
    status_to_stage = {"new": "New", "contacted": "Contacted", "closed": "Lost"}
    amount = enquiry.get("amount")
    budget = float(amount) / 10_000_000 if amount is not None else None
    lead = {
        "name": str(enquiry.get("name") or "Website enquiry").strip(),
        "phone": str(enquiry.get("phone") or "").strip(),
        "email": str(enquiry.get("email") or "").strip().lower(),
        "area": str(enquiry.get("locality") or enquiry.get("property_title") or "General enquiry").strip(),
        "bhk": str(enquiry.get("bhk") or "").strip(),
        "budget": budget,
        "stage": status_to_stage.get(str(enquiry.get("status", "New")).casefold(), "New"),
        "source": str(enquiry.get("source") or "website"),
        "follow_up_date": enquiry.get("follow_up_date"),
        "assigned_to": str(enquiry.get("assigned_to") or ""),
        "next_step": str(enquiry.get("message") or "Review enquiry"),
        "created_at": enquiry.get("created_at") or datetime.now(timezone.utc),
    }
    if source_enquiry_id:
        lead["source_enquiry_id"] = source_enquiry_id
    return lead


async def migrate_enquiries_to_leads():
    cursor = database["enquiries"].find()
    async for enquiry in cursor:
        source_enquiry_id = str(enquiry["_id"])
        await database["leads"].update_one(
            {"source_enquiry_id": source_enquiry_id},
            {"$setOnInsert": lead_from_enquiry_record(enquiry, source_enquiry_id)},
            upsert=True,
        )


async def seed_test_lead_if_empty(now):
    leads = database["leads"]
    if await leads.count_documents({}) == 0:
        await leads.insert_one({
            "name": "Sales Test Lead",
            "phone": "",
            "email": "",
            "area": "Test lead",
            "bhk": "",
            "budget": 0,
            "stage": "New",
            "source": "test",
            "follow_up_date": None,
            "assigned_to": "Sales Team",
            "next_step": "Review test lead",
            "created_at": now,
        })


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
    location: str = Field(min_length=1)
    type: Literal["Apartment", "Villa", "Plot", "Land", "Commercial"]
    years: int = Field(default=5, gt=0, le=40)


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


class AdminLocalityRequest(BaseModel):
    name: str = Field(min_length=1)
    price_per_sqft: float = Field(gt=0)
    rent_per_sqft: float = Field(ge=0)
    g_city: float = Field(ge=6, le=8)
    locality_3yr_growth: float
    s_supply: float = Field(ge=0, le=2)
    data_points: int = Field(ge=0)


class InfrastructureEventRequest(BaseModel):
    locality: str = Field(min_length=1)
    title: str = Field(min_length=1)
    project_type: Literal[
        "metro_station",
        "it_park",
        "major_road",
        "airport_link",
        "rail",
        "mall",
        "hospital",
        "top_school",
        "large_new_supply",
    ]
    status: Literal["announced", "approved", "under_construction", "opened"]
    expected_year: int = Field(ge=2000, le=2200)
    distance_km: float = Field(ge=0)
    source_name: str = Field(min_length=1)
    source_url: str = ""
    source_date: str = Field(min_length=1)
    verified: bool = False
    approved: bool = False


class ReportRequest(BaseModel):
    name: str = Field(min_length=1)
    phone: str = Field(min_length=1)
    email: str = Field(min_length=1)
    amount: float = Field(gt=0)
    locality: str = Field(min_length=1)
    type: Literal["Apartment", "Villa", "Plot", "Land", "Commercial"]
    years: int = Field(gt=0, le=40)
    likely_value: float = Field(gt=0)
    value_low: float = Field(gt=0)
    value_high: float = Field(gt=0)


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
    email: str = ""
    property_id: str = ""
    property_title: str = ""
    message: str = ""
    source: str = ""


class EnquiryStatusRequest(BaseModel):
    status: Literal["New", "Contacted", "Closed"]


class LeadCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str = ""
    email: str = ""
    area: str = Field(min_length=1, max_length=120)
    bhk: str = ""
    budget: Optional[float] = Field(default=None, ge=0)
    stage: Literal["New", "Contacted", "Viewing", "Negotiation", "Won", "Lost"] = "New"
    source: str = "sales"
    follow_up_date: Optional[datetime] = None
    assigned_to: str = ""
    next_step: str = ""


class LeadStageRequest(BaseModel):
    stage: Literal["New", "Contacted", "Viewing", "Negotiation", "Won", "Lost"]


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


PROJECT_TYPE_UPLIFT = {
    "metro_station": 1.5,
    "it_park": 1.5,
    "major_road": 1.0,
    "airport_link": 1.0,
    "rail": 1.0,
    "mall": 0.5,
    "hospital": 0.5,
    "top_school": 0.5,
    "large_new_supply": 2.0,
}
STATUS_MULTIPLIER = {
    "announced": 0.25,
    "approved": 0.5,
    "under_construction": 0.8,
    "opened": 1.0,
}
SCENARIO_YEARS = ((0, "Today"), (3, "3y"), (5, "5y"), (7, "7y"), (10, "10y"), (15, "15y"), (20, "20y"))
SEED_LOCALITIES = (
    ("Kokapet", 9500, 0, 7.0, 8.0, 0.0, 1, True),
    ("Tellapur", 7500, 0, 7.0, 4.4, 0.0, 0, False),
    ("Gachibowli", 9200, 0, 7.0, 4.9, 0.0, 0, False),
    ("Financial District", 9000, 0, 7.0, 4.8, 0.0, 0, False),
    ("Narsingi", 8500, 0, 7.0, 4.6, 0.0, 0, False),
    ("HITEC City", 10000, 0, 7.0, 5.1, 0.0, 0, False),
    ("Kondapur", 8800, 0, 7.0, 4.7, 0.0, 0, False),
)


async def seed_forecast_data(now: datetime):
    for name, price, rent, g_city, growth_3yr, supply, data_points, illustrative in SEED_LOCALITIES:
        name_key = name.casefold()
        await database["localities"].update_one(
            {"name_key": name_key},
            {
                "$setOnInsert": {
                    "name": name,
                    "name_key": name_key,
                    "price_per_sqft": price,
                    "rent_per_sqft": rent,
                    "g_city": g_city,
                    "locality_3yr_growth": growth_3yr,
                    "s_supply": supply,
                    "data_points": data_points,
                    "confidence": confidence_for_data_points(data_points),
                    "last_updated": now,
                    "is_illustrative": illustrative,
                }
            },
            upsert=True,
        )

    kokapet_key = "kokapet"
    if not await database["infrastructure_events"].find_one(
        {"locality_key": kokapet_key, "is_illustrative": True},
        {"_id": 1},
    ):
        illustrative_drivers = (
            ("Illustrative metro uplift", "metro_station"),
            ("Illustrative IT park uplift", "it_park"),
            ("Illustrative road uplift", "major_road"),
            ("Illustrative airport link uplift", "airport_link"),
        )
        await database["infrastructure_events"].insert_many([
            {
                "locality": "Kokapet",
                "locality_key": kokapet_key,
                "title": title,
                "project_type": project_type,
                "status": "under_construction",
                "expected_year": now.year + 1,
                "distance_km": 0.5,
                "source_name": "Illustrative test input",
                "source_url": "",
                "source_date": now.date().isoformat(),
                "verified": False,
                "approved": True,
                "is_illustrative": True,
                "created_at": now,
            }
            for title, project_type in illustrative_drivers
        ])


def confidence_for_data_points(data_points: int) -> str:
    if data_points >= 20:
        return "High"
    if data_points >= 8:
        return "Medium"
    return "Low"


def locality_key(name: str) -> str:
    return name.strip().casefold()


def distance_multiplier(distance_km: float) -> float:
    if distance_km <= 1:
        return 1.0
    if distance_km <= 2:
        return 0.75
    if distance_km <= 3:
        return 0.5
    if distance_km <= 5:
        return 0.25
    return 0.0


def verification_weight(driver: dict) -> float:
    if re.search(r"\brumou?r\b", str(driver.get("source_name", "")), re.IGNORECASE):
        return 0.0
    return 1.0 if driver.get("verified") else 0.5


def driver_uplift(driver: dict, year_offset: int, current_year: int) -> float:
    project_type = driver.get("project_type")
    max_uplift = PROJECT_TYPE_UPLIFT.get(project_type, 0.0)
    status = driver.get("status")
    status_factor = STATUS_MULTIPLIER.get(status, 0.0)
    if status == "opened":
        opening_year = int(driver.get("expected_year") or current_year)
        years_since_opening = current_year + year_offset - opening_year + 1
        status_factor = {
            1: 1.0,
            2: 0.66,
            3: 0.33,
        }.get(years_since_opening, 1.0 if years_since_opening <= 0 else 0.0)
    uplift = (
        max_uplift
        * status_factor
        * distance_multiplier(float(driver.get("distance_km", 0)))
        * verification_weight(driver)
    )
    return -uplift if project_type == "large_new_supply" else uplift


def calculate_forecast(
    locality: dict,
    drivers: list[dict],
    amount: float,
    property_type: str,
    years: int,
    now: Optional[datetime] = None,
    area_sqft: Optional[float] = None,
) -> dict:
    now = now or datetime.now(timezone.utc)
    g_city = float(locality["g_city"])
    locality_3yr_growth = float(locality["locality_3yr_growth"])
    momentum = min(max((locality_3yr_growth - g_city) / 2, -2.0), 2.0)
    data_points = int(locality.get("data_points", 0))
    approved_drivers = [driver for driver in drivers if driver.get("approved")]
    current_uplifts = [
        (driver, driver_uplift(driver, 0, now.year))
        for driver in approved_drivers
    ]
    u_infra = min(sum(max(uplift, 0.0) for _, uplift in current_uplifts), 4.0)
    driver_supply = min(
        sum(-min(uplift, 0.0) for _, uplift in current_uplifts),
        2.0,
    )
    s_supply = min(max(float(locality.get("s_supply", 0)), driver_supply), 2.0)
    annual_growth = g_city + u_infra + momentum - s_supply
    rental_yield = 3.0 if property_type.casefold() in {"apartment", "villa"} else 0.0
    monthly_rent = amount * rental_yield / 100 / 12

    def value_at(target_years: int, case: str) -> float:
        value = amount
        for year_offset in range(target_years):
            if year_offset < 5:
                year_uplifts = [
                    (driver, driver_uplift(driver, year_offset, now.year))
                    for driver in approved_drivers
                ]
                infra_growth = min(
                    sum(max(uplift, 0.0) for _, uplift in year_uplifts),
                    4.0,
                )
                supply_growth = min(
                    sum(-min(uplift, 0.0) for _, uplift in year_uplifts),
                    2.0,
                )
                supply = min(max(float(locality.get("s_supply", 0)), supply_growth), 2.0)
                likely_rate = g_city + infra_growth + momentum - supply
                rate = (
                    max(likely_rate - 3.5, 0.0)
                    if case == "low"
                    else likely_rate + 3.5
                    if case == "high"
                    else likely_rate
                )
            else:
                rate = (
                    max(g_city - 2.0, 0.0)
                    if case == "low"
                    else g_city + 2.0
                    if case == "high"
                    else g_city
                )
            value *= 1 + rate / 100
        return round(value, 2)

    scenarios = [
        {
            "years": scenario_years,
            "label": label,
            "likely_value": value_at(scenario_years, "likely"),
            "value_low": value_at(scenario_years, "low"),
            "value_high": value_at(scenario_years, "high"),
        }
        for scenario_years, label in SCENARIO_YEARS
    ]
    selected_likely = value_at(years, "likely")
    selected_low = value_at(years, "low")
    selected_high = value_at(years, "high")
    top_drivers = sorted(current_uplifts, key=lambda item: abs(item[1]), reverse=True)[:5]
    drivers_result = [
        {
            "title": driver.get("title", ""),
            "expected_year": driver.get("expected_year"),
            "uplift_percent": round(uplift, 2),
            "source_name": driver.get("source_name", ""),
            "source_url": driver.get("source_url", ""),
            "source_date": driver.get("source_date", ""),
            "is_illustrative": bool(driver.get("is_illustrative")),
        }
        for driver, uplift in top_drivers
    ]
    last_updated = locality.get("last_updated")
    if isinstance(last_updated, datetime):
        last_updated = last_updated.isoformat()

    return {
        "available": data_points > 0,
        "message": "" if data_points > 0 else "Locality data is being updated.",
        "locality": locality["name"],
        "amount": round(amount, 2),
        "total_price": round(amount, 2),
        "type": property_type,
        "years": years,
        "g_city": round(g_city, 2),
        "u_infra": round(u_infra, 2),
        "m_momentum": round(momentum, 2),
        "s_supply": round(s_supply, 2),
        "annual_growth_percent": round(annual_growth, 2),
        "confidence": confidence_for_data_points(data_points),
        "data_points": data_points,
        "last_updated": last_updated,
        "likely_value": selected_likely,
        "value_low": selected_low,
        "value_high": selected_high,
        "growth_amount": round(selected_likely - amount, 2),
        "forecast_percent": round((selected_likely / amount - 1) * 100, 2),
        "monthly_rent": round(monthly_rent, 2),
        "rental_yield_percent": rental_yield,
        "total_rent": round(monthly_rent * 12 * years, 2),
        "value_plus_rent": round(selected_likely + monthly_rent * 12 * years, 2),
        "price_per_sqft": round(amount / float(area_sqft or locality.get("area_sqft")), 2)
        if area_sqft or locality.get("area_sqft")
        else None,
        "stamp_duty": round(amount * 0.06, 2),
        "registration": round(amount * 0.01, 2),
        "grand_total": round(amount * 1.07, 2),
        "growth_1yr": round((value_at(1, "likely") / amount - 1) * 100, 2),
        "growth_3yr": round((value_at(3, "likely") / amount - 1) * 100, 2),
        "growth_5yr": round((value_at(5, "likely") / amount - 1) * 100, 2),
        "scenarios": scenarios,
        "drivers": drivers_result,
        "is_illustrative": bool(locality.get("is_illustrative")),
    }


async def load_locality_forecast(
    locality_name: str,
    amount: float,
    property_type: str,
    years: int,
    area_sqft: Optional[float] = None,
) -> dict:
    require_mongodb()
    key = locality_key(locality_name)
    locality = await database["localities"].find_one({"name_key": key})
    if not locality:
        raise HTTPException(status_code=404, detail="Locality not found")
    drivers = await database["infrastructure_events"].find(
        {"locality_key": key, "approved": True}
    ).to_list(length=500)
    return calculate_forecast(
        locality,
        drivers,
        amount,
        property_type,
        years,
        area_sqft=area_sqft,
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
    if not password_valid or role not in {"admin", "sales", "organization", "organisation"}:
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


@app.get("/api/leads")
async def get_sales_leads(user=Depends(require_property_staff)):
    require_mongodb()
    records = await database["leads"].find().sort("created_at", -1).to_list(length=None)
    return [serialize_document(record) for record in records]


@app.post("/api/leads")
async def create_sales_lead(request: LeadCreateRequest, user=Depends(require_property_staff)):
    require_mongodb()
    document = request.dict()
    document.update(
        name=request.name.strip(),
        email=request.email.strip().lower(),
        phone=request.phone.strip(),
        area=request.area.strip(),
        source=request.source.strip() or "sales",
        created_at=datetime.now(timezone.utc),
    )
    result = await database["leads"].insert_one(document)
    document["_id"] = result.inserted_id
    return serialize_document(document)


@app.patch("/api/leads/{lead_id}")
async def update_sales_lead_stage(
    lead_id: str,
    request: LeadStageRequest,
    user=Depends(require_property_staff),
):
    require_mongodb()
    document_id = object_id_or_404(lead_id)
    result = await database["leads"].find_one_and_update(
        {"_id": document_id},
        {"$set": {"stage": request.stage, "updated_at": datetime.now(timezone.utc)}},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Lead not found")
    return serialize_document(result)


@app.post("/api/enquiries")
async def create_enquiry(request: EnquiryRequest):
    require_mongodb()
    document = request.dict()
    document.update(status="New", created_at=datetime.now(timezone.utc))
    result = await database["enquiries"].insert_one(document)
    try:
        await database["leads"].insert_one(
            lead_from_enquiry_record(document, str(result.inserted_id))
        )
    except PyMongoError:
        await database["leads"].delete_one({"source_enquiry_id": str(result.inserted_id)})
        await database["enquiries"].delete_one({"_id": result.inserted_id})
        raise
    document["_id"] = result.inserted_id
    return serialize_document(document)


@app.post("/api/report-requests")
async def create_report_request(request: ReportRequest):
    require_mongodb()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", request.email.strip()):
        raise HTTPException(status_code=400, detail="Enter a valid email address")
    now = datetime.now(timezone.utc)
    report = request.dict()
    report.update(email=request.email.strip(), created_at=now)
    report_result = await database["report_requests"].insert_one(report)
    enquiry = {
        "name": request.name.strip(),
        "phone": request.phone.strip(),
        "email": request.email.strip(),
        "property_id": "",
        "property_title": "Forecast report request",
        "message": (
            f"Requested an illustrative forecast report for {request.locality}, "
            f"{request.type}, ₹{request.amount:,.2f}, over {request.years} years. "
            f"Likely value ₹{request.likely_value:,.2f}; range "
            f"₹{request.value_low:,.2f} to ₹{request.value_high:,.2f}."
        ),
        "source": "forecast-report",
        "status": "New",
        "created_at": now,
    }
    enquiry_result = None
    try:
        enquiry_result = await database["enquiries"].insert_one(enquiry)
        lead = lead_from_enquiry_record(enquiry, str(enquiry_result.inserted_id))
        lead.update(
            area=request.locality,
            budget=request.amount / 10_000_000,
            next_step="Respond to forecast report request",
        )
        await database["leads"].insert_one(lead)
    except PyMongoError:
        if enquiry_result:
            await database["leads"].delete_one(
                {"source_enquiry_id": str(enquiry_result.inserted_id)}
            )
            await database["enquiries"].delete_one({"_id": enquiry_result.inserted_id})
        await database["report_requests"].delete_one({"_id": report_result.inserted_id})
        raise
    return {
        "id": str(report_result.inserted_id),
        "message": "Forecast report request submitted.",
    }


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


@app.get("/api/localities")
async def get_localities():
    require_mongodb()
    localities = await database["localities"].find().sort("name", 1).to_list(length=500)
    result = []
    for locality in localities:
        drivers = await database["infrastructure_events"].find(
            {"locality_key": locality["name_key"], "approved": True}
        ).to_list(length=500)
        forecast = calculate_forecast(locality, drivers, 1, "Apartment", 1)
        result.append({
            "name": locality["name"],
            "price_per_sqft": float(locality.get("price_per_sqft", 0)),
            "rent_per_sqft": float(locality.get("rent_per_sqft", 0)),
            "g_city": float(locality["g_city"]),
            "locality_3yr_growth": float(locality["locality_3yr_growth"]),
            "s_supply": float(locality.get("s_supply", 0)),
            "confidence": forecast["confidence"],
            "annual_growth_percent": forecast["annual_growth_percent"],
            "data_points": forecast["data_points"],
            "last_updated": locality.get("last_updated").isoformat()
            if isinstance(locality.get("last_updated"), datetime)
            else locality.get("last_updated"),
            "is_illustrative": bool(locality.get("is_illustrative")),
        })
    return result


@app.post("/api/calculate")
async def calculate(request: CalculationRequest):
    return await load_locality_forecast(
        request.location,
        request.property_price,
        request.type,
        request.years,
        area_sqft=request.area_sqft,
    )


@app.post("/api/valuation")
async def valuation(request: ValuationRequest):
    location = request.location.strip()
    require_mongodb()
    locality = await database["localities"].find_one({"name_key": locality_key(location)})
    if not locality:
        raise HTTPException(status_code=404, detail="Locality not found")
    price_per_sqft = float(locality.get("price_per_sqft", 0))

    estimated_value = price_per_sqft * request.area_sqft
    forecast = await load_locality_forecast(location, estimated_value, request.type, 5)

    return {
        "available": forecast["available"],
        "estimated_value": round(estimated_value, 2),
        "value_low": round(estimated_value * 0.94, 2),
        "value_high": round(estimated_value * 1.06, 2),
        "price_per_sqft": round(price_per_sqft, 2),
        "annual_growth_percent": forecast["annual_growth_percent"] if forecast["available"] else None,
        "value_1yr": forecast["scenarios"][1]["likely_value"] if forecast["available"] else None,
        "value_3yr": forecast["scenarios"][2]["likely_value"] if forecast["available"] else None,
        "value_5yr": forecast["scenarios"][2]["likely_value"] if forecast["available"] else None,
    }


@app.get("/api/growth-forecast")
async def growth_forecast(location: str = Query(..., min_length=1)):
    forecast = await load_locality_forecast(location, 1, "Apartment", 5)
    if not forecast["available"]:
        return {
            **forecast,
            "growth_1yr": None,
            "growth_3yr": None,
            "growth_5yr": None,
        }

    return {
        **forecast,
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
        await database["localities"].update_one(
            {"name_key": locality_key(area)},
            {"$set": {"price_per_sqft": new_price, "last_updated": now}},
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
    await database["localities"].update_one(
        {"name_key": locality_key(area)},
        {"$set": {"price_per_sqft": new_price, "last_updated": now}},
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
    if request.role not in {"admin", "sales", "organization", "organisation"}:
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
async def get_forecast(
    locality: Optional[str] = Query(default=None, min_length=1),
    amount: Optional[float] = Query(default=None, gt=0),
    property_type: Optional[Literal["Apartment", "Villa", "Plot", "Land", "Commercial"]] = Query(
        default=None, alias="type"
    ),
    years: Optional[int] = Query(default=None, gt=0, le=40),
):
    if any(value is not None for value in (locality, amount, property_type, years)):
        if locality is None or amount is None or property_type is None or years is None:
            raise HTTPException(
                status_code=400,
                detail="Locality, amount, type, and years are required for a forecast.",
            )
        return await load_locality_forecast(locality, amount, property_type, years)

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


@app.post("/api/admin/localities")
async def create_admin_locality(request: AdminLocalityRequest, user=Depends(require_admin)):
    require_mongodb()
    now = datetime.now(timezone.utc)
    name = request.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Locality name is required")
    document = {
        **request.dict(),
        "name": name,
        "name_key": locality_key(name),
        "confidence": confidence_for_data_points(request.data_points),
        "last_updated": now,
        "is_illustrative": False,
    }
    try:
        result = await database["localities"].insert_one(document)
    except DuplicateKeyError as error:
        raise HTTPException(status_code=409, detail="Locality already exists") from error
    document["_id"] = result.inserted_id
    return serialize_document(document)


@app.put("/api/admin/localities")
async def update_admin_locality(request: AdminLocalityRequest, user=Depends(require_admin)):
    require_mongodb()
    now = datetime.now(timezone.utc)
    name = request.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Locality name is required")
    document = {
        **request.dict(),
        "name": name,
        "name_key": locality_key(name),
        "confidence": confidence_for_data_points(request.data_points),
        "last_updated": now,
        "is_illustrative": False,
    }
    await database["localities"].update_one(
        {"name_key": locality_key(name)},
        {"$set": document},
        upsert=True,
    )
    result = await database["localities"].find_one({"name_key": locality_key(name)})
    return serialize_document(result)


@app.get("/api/admin/infrastructure-events")
async def get_admin_infrastructure_events(
    locality: Optional[str] = Query(default=None, min_length=1),
    user=Depends(require_admin),
):
    require_mongodb()
    filters = {}
    if locality:
        filters["locality_key"] = locality_key(locality)
    records = await database["infrastructure_events"].find(filters).sort(
        [("approved", 1), ("created_at", -1)]
    ).to_list(length=1000)
    return [serialize_document(record) for record in records]


@app.post("/api/admin/infrastructure-events")
async def create_admin_infrastructure_event(
    request: InfrastructureEventRequest,
    user=Depends(require_admin),
):
    require_mongodb()
    locality = await database["localities"].find_one(
        {"name_key": locality_key(request.locality)},
        {"_id": 0, "name": 1, "name_key": 1},
    )
    if not locality:
        raise HTTPException(status_code=404, detail="Locality not found")
    source_url = request.source_url.strip()
    if source_url and not re.match(r"^https?://", source_url, re.IGNORECASE):
        raise HTTPException(status_code=400, detail="Source URL must start with http:// or https://")
    now = datetime.now(timezone.utc)
    document = {
        **request.dict(),
        "locality": locality["name"],
        "locality_key": locality["name_key"],
        "source_url": source_url,
        "source_date": request.source_date.strip(),
        "created_at": now,
        "is_illustrative": False,
    }
    result = await database["infrastructure_events"].insert_one(document)
    document["_id"] = result.inserted_id
    await database["localities"].update_one(
        {"name_key": locality["name_key"]},
        {"$set": {"last_updated": now}},
    )
    return serialize_document(document)


@app.patch("/api/admin/infrastructure-events/{event_id}/approve")
async def approve_admin_infrastructure_event(event_id: str, user=Depends(require_admin)):
    require_mongodb()
    document_id = object_id_or_404(event_id)
    now = datetime.now(timezone.utc)
    result = await database["infrastructure_events"].find_one_and_update(
        {"_id": document_id},
        {"$set": {"approved": True, "updated_at": now}},
        return_document=True,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Infrastructure event not found")
    await database["localities"].update_one(
        {"name_key": result["locality_key"]},
        {"$set": {"last_updated": now}},
    )
    return serialize_document(result)


@app.delete("/api/admin/infrastructure-events/{event_id}")
async def delete_admin_infrastructure_event(event_id: str, user=Depends(require_admin)):
    require_mongodb()
    document_id = object_id_or_404(event_id)
    result = await database["infrastructure_events"].find_one_and_delete({"_id": document_id})
    if not result:
        raise HTTPException(status_code=404, detail="Infrastructure event not found")
    await database["localities"].update_one(
        {"name_key": result["locality_key"]},
        {"$set": {"last_updated": datetime.now(timezone.utc)}},
    )
    return {"id": event_id, "message": "Infrastructure event deleted"}


@app.get("/api/forecast-drivers")
async def get_forecast_drivers(locality: str = Query(..., min_length=1)):
    forecast = await load_locality_forecast(locality, 1, "Apartment", 1)
    return forecast["drivers"]
