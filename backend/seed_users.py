import os
from datetime import datetime, timezone

import bcrypt
from dotenv import load_dotenv
from pymongo import MongoClient


load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "elevate_realty")

SEED_USERS = [
    ("admin@elevaterealty.in", "Admin@123", "admin"),
    ("sales@elevaterealty.in", "Sales@123", "sales"),
    ("org@elevaterealty.in", "Org@123", "organization"),
]


def main():
    with MongoClient(MONGO_URI) as client:
        users = client[MONGO_DB]["users"]
        for email, password, role in SEED_USERS:
            password_hash = bcrypt.hashpw(
                password.encode("utf-8"),
                bcrypt.gensalt(),
            ).decode("utf-8")
            users.update_one(
                {"email": email},
                {
                    "$set": {
                        "password_hash": password_hash,
                        "role": role,
                        "is_active": True,
                    },
                    "$setOnInsert": {
                        "email": email,
                        "created_at": datetime.now(timezone.utc),
                    },
                },
                upsert=True,
            )
            print(f"{email} {role}")

    print("Done - users saved in MongoDB")


if __name__ == "__main__":
    main()
