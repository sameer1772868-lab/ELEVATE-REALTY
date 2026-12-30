import os
from datetime import datetime, timezone

from dotenv import load_dotenv
from pymongo import MongoClient


load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "elevate_realty")

SEED_USERS = [
    {
        "email": "sales@elevaterealty.in",
        "password_hash": "$2b$12$dC44T8b0eJntuBxbrgMie.7EOQf7ueToSjOqVw24/BXzUx/38W96y",
        "role": "sales",
        "name": "Sales Team",
    },
    {
        "email": "organisation@elevaterealty.in",
        "password_hash": "$2b$12$6mml/k8Of9p7oTvVNwEKzOaPaNomdIGyzVXXCef5Yz5azyGHN.ihC",
        "role": "organisation",
        "name": "Organisation",
    },
]


def main():
    with MongoClient(MONGO_URI) as client:
        users = client[MONGO_DB]["users"]
        for seed_user in SEED_USERS:
            email = seed_user["email"]
            users.update_one(
                {"email": email},
                {
                    "$set": {
                        "password_hash": seed_user["password_hash"],
                        "role": seed_user["role"],
                        "name": seed_user["name"],
                        "is_active": True,
                    },
                    "$setOnInsert": {
                        "email": email,
                        "created_at": datetime.now(timezone.utc),
                    },
                },
                upsert=True,
            )
            print(f"{email} {seed_user['role']}")

    print("Done - users saved in MongoDB")


if __name__ == "__main__":
    main()
