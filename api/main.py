
import os
import json
import time
import hmac
import base64
import hashlib
from datetime import date
from typing import Optional

import psycopg
from fastapi import FastAPI, Header, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


# Configuration

DATABASE_URL = os.environ.get("DATABASE_URL")
API_KEY = os.environ.get("API_KEY")
PLANNER_PASSWORD = os.environ.get("PLANNER_PASSWORD")

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is not configured")

if not API_KEY:
    raise RuntimeError("API_KEY is not configured")

if not PLANNER_PASSWORD:
    raise RuntimeError("PLANNER_PASSWORD is not configured")

# API_KEY is used server-side to sign temporary access tokens.
TOKEN_SECRET = API_KEY.encode("utf-8")
TOKEN_LIFETIME = 24 * 60 * 60


# Application

app = FastAPI(title="Planner API")

origins = os.environ.get("CORS_ORIGINS", "*").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins],
    allow_credentials=False,
    allow_methods=["GET", "PUT", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-API-Key"],
)


# Database

def get_connection():
    return psycopg.connect(DATABASE_URL)


def initialize_database():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS planner_tasks (
                task_date DATE NOT NULL,
                task_id TEXT NOT NULL,
                title TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                description TEXT DEFAULT '',
                category TEXT DEFAULT 'other',
                done BOOLEAN DEFAULT FALSE,
                PRIMARY KEY (task_date, task_id)
            )
        """)


@app.on_event("startup")
def startup():
    initialize_database()


# Security: token helpers

def encode_token(payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":")).encode()
    encoded = base64.urlsafe_b64encode(raw).decode().rstrip("=")

    signature = hmac.new(
        TOKEN_SECRET,
        encoded.encode(),
        hashlib.sha256
    ).digest()

    signature_encoded = (
        base64.urlsafe_b64encode(signature)
        .decode()
        .rstrip("=")
    )

    return encoded + "." + signature_encoded


def verify_token(token: str) -> bool:
    try:
        encoded, signature = token.split(".", 1)

        expected = hmac.new(
            TOKEN_SECRET,
            encoded.encode(),
            hashlib.sha256
        ).digest()

        padding = "=" * (-len(signature) % 4)
        supplied = base64.urlsafe_b64decode(signature + padding)

        if not hmac.compare_digest(expected, supplied):
            return False

        padding = "=" * (-len(encoded) % 4)
        payload_raw = base64.urlsafe_b64decode(encoded + padding)
        payload = json.loads(payload_raw)

        return (
            isinstance(payload.get("exp"), int)
            and payload["exp"] > int(time.time())
        )

    except Exception:
        return False


# Data models

class LoginRequest(BaseModel):
    password: str


class Task(BaseModel):
    id: str
    title: str = Field(min_length=1, max_length=200)
    startTime: str
    endTime: str
    description: str = ""
    category: str = "other"
    done: bool = False


# Login

@app.post("/api/login")
def login(data: LoginRequest):
    if not hmac.compare_digest(data.password, PLANNER_PASSWORD):
        raise HTTPException(
            status_code=401,
            detail="Incorrect password"
        )

    token = encode_token({
        "exp": int(time.time()) + TOKEN_LIFETIME
    })

    return {
        "success": True,
        "token": token,
        "expiresIn": TOKEN_LIFETIME
    }


# Authentication

def verify_access(
    authorization: Optional[str] = Header(default=None),
    x_api_key: Optional[str] = Header(default=None)
):
    # Temporary server-to-server compatibility
    if x_api_key and hmac.compare_digest(x_api_key, API_KEY):
        return

    # Browser authentication
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]

        if verify_token(token):
            return

    raise HTTPException(
        status_code=401,
        detail="Unauthorized"
    )


# Health check

@app.get("/health")
def health():
    return {"status": "ok"}


# Read tasks

@app.get("/api/tasks")
def read_tasks(
    start_date: date,
    end_date: date,
    _: None = Depends(verify_access)
):
    if end_date < start_date:
        raise HTTPException(400, "Invalid date range")

    if (end_date - start_date).days > 800:
        raise HTTPException(400, "Date range is too large")

    with get_connection() as conn:
        rows = conn.execute("""
            SELECT task_date, task_id, title,
                   start_time, end_time, description,
                   category, done
            FROM planner_tasks
            WHERE task_date BETWEEN %s AND %s
            ORDER BY task_date, start_time
        """, (start_date, end_date)).fetchall()

    result = {}

    for row in rows:
        day = row[0].isoformat()

        result.setdefault(day, []).append({
            "id": row[1],
            "title": row[2],
            "startTime": row[3],
            "endTime": row[4],
            "description": row[5],
            "category": row[6],
            "done": row[7]
        })

    return result


# Save or replace tasks for one day

@app.put("/api/tasks/{task_date}")
def save_tasks(
    task_date: date,
    tasks: list[Task],
    _: None = Depends(verify_access)
):
    if len(tasks) > 100:
        raise HTTPException(400, "Too many tasks")

    ids = [task.id for task in tasks]

    if len(ids) != len(set(ids)):
        raise HTTPException(400, "Duplicate task IDs")

    for task in tasks:
        if task.category not in {
            "study", "work", "sport", "fun", "other"
        }:
            raise HTTPException(400, "Invalid category")

        if len(task.startTime) != 5 or len(task.endTime) != 5:
            raise HTTPException(400, "Invalid time format")

    with get_connection() as conn:
        conn.execute(
            "DELETE FROM planner_tasks WHERE task_date = %s",
            (task_date,)
        )

        for task in tasks:
            conn.execute("""
                INSERT INTO planner_tasks (
                    task_date, task_id, title,
                    start_time, end_time, description,
                    category, done
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                task_date,
                task.id,
                task.title,
                task.startTime,
                task.endTime,
                task.description,
                task.category,
                task.done
            ))

    return {
        "success": True,
        "date": task_date.isoformat(),
        "count": len(tasks)
    }
