"""Standalone database seed script. Run with: python seed_db.py [--force]"""
import asyncio
import sys

from app.config.database import close_mongo_connection, connect_to_mongo
from app.services.seed import seed_database


async def main() -> None:
    force = "--force" in sys.argv
    db = await connect_to_mongo()
    result = await seed_database(db, force=force)
    print("Seed result:", result)
    await close_mongo_connection()


if __name__ == "__main__":
    asyncio.run(main())
