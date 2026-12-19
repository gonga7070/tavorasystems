import os
import re
import uuid
import secrets
import logging
import asyncio
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Literal

import bcrypt
import jwt
import requests
from dotenv import load_dotenv
from diagnose import explain
from pgdb import db, close_db, purge_expired
from fastapi import (FastAPI, APIRouter, HTTPException, Depends, UploadFile, File,
                     WebSocket, WebSocketDisconnect, Response, Request)
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from cryptography.fernet import Fernet, InvalidToken

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

JWT_SECRET = None
APP_NAME = os.environ.get("APP_NAME", "tavora")
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("tavora")

app = FastAPI(title="Tavora Systems")
api = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)

OPEN_STATUSES = ["pending", "accepted", "in_progress"]


def now():
    return datetime.now(timezone.utc)


def iso(dt=None):
    return (dt or now()).isoformat()


def new_id():
    return str(uuid.uuid4())


def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except ValueError:
        return False


def make_token(payload: dict, days: int) -> str:
    return jwt.encode({**payload, "exp": now() + timedelta(days=days)}, JWT_SECRET, algorithm="HS256")


def gen_password() -> str:
    return "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(10))


NO_ID = {"_id": 0}
REQ_FIELDS = {"_id": 0, "expires_at": 0}
HISTORY_KEEP_DAYS = 45
ADMIN_PUBLIC = {"_id": 0, "password_hash": 0, "password_enc": 0, "username_key": 0}
RESTAURANT_PUBLIC = {"_id": 0, "password_hash": 0, "password_version": 0, "password_enc": 0}
fernet = None


async def load_keys():
    global JWT_SECRET, fernet
    saved = await db.meta.find_one({"id": "app_keys"})
    if not saved:
        saved = {"id": "app_keys", "jwt_secret": os.environ.get("JWT_SECRET") or secrets.token_urlsafe(48),
                 "password_enc_key": os.environ.get("PASSWORD_ENC_KEY") or Fernet.generate_key().decode()}
        await db.meta.insert_one(saved)
    JWT_SECRET = saved["jwt_secret"]
    fernet = Fernet(saved["password_enc_key"].encode())


def enc_pw(pw: str) -> str:
    return fernet.encrypt(pw.encode()).decode()


def dec_pw(token: Optional[str]) -> Optional[str]:
    if not token:
        return None
    try:
        return fernet.decrypt(token.encode()).decode()
    except InvalidToken:
        return None


# ---------- Object storage ----------
_storage_key = None


def init_storage(force=False):
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ.get("EMERGENT_LLM_KEY")}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key


def put_object(path, data, content_type):
    resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": init_storage(), "Content-Type": content_type},
                        data=data, timeout=120)
    if resp.status_code == 404:
        resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                            headers={"X-Storage-Key": init_storage(True), "Content-Type": content_type},
                            data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path):
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
    if resp.status_code == 404:
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(True)}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ---------- Realtime hub ----------
class Hub:
    def __init__(self):
        self.conns = {}  # restaurant_id -> {ws: scope}

    def add(self, rid, ws, scope, role):
        self.conns.setdefault(rid, {})[ws] = [scope, role, None]

    def set_table(self, rid, ws, table_id):
        conn = self.conns.get(rid, {}).get(ws)
        if not conn or conn[2] == table_id:
            return False
        conn[2] = table_id
        return True

    def table_of(self, rid, ws):
        conn = self.conns.get(rid, {}).get(ws)
        return conn[2] if conn else None

    def active_tables(self, rid):
        return sorted({c[2] for c in self.conns.get(rid, {}).values() if c[2]})

    async def kick(self, rid, role=None):
        for ws, (_, r, _) in list(self.conns.get(rid, {}).items()):
            if role and r != role:
                continue
            self.remove(rid, ws)
            try:
                await ws.close(code=4401)
            except Exception:
                pass

    def remove(self, rid, ws):
        self.conns.get(rid, {}).pop(ws, None)

    async def broadcast(self, rid, message, table_id=None):
        for ws, (scope, _, _) in list(self.conns.get(rid, {}).items()):
            if scope != "staff" and table_id != "*" and scope != table_id:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                self.remove(rid, ws)


hub = Hub()


# ---------- Auth / principals ----------
async def principal_from_token(token: str) -> dict:
    try:
        data = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired. Please sign in again.")
    role = data.get("role")
    if role == "admin":
        admin = await db.admins.find_one({"id": data["sub"]}, ADMIN_PUBLIC)
        if not admin:
            raise HTTPException(401, "Invalid session")
        return {"role": "admin", "admin": admin}
    if role == "restaurant":
        r = await db.restaurants.find_one({"id": data["sub"]}, {"_id": 0})
        if not r:
            raise HTTPException(401, "Invalid session")
        if r["status"] != "active":
            raise HTTPException(403, "This restaurant account is not active.")
        return {"role": "restaurant", "restaurant_id": r["id"], "scope": "staff"}
    raise HTTPException(401, "Invalid session")


async def get_principal(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    if not creds:
        raise HTTPException(401, "Not authenticated")
    return await principal_from_token(creds.credentials)


async def require_admin(p=Depends(get_principal)):
    if p["role"] != "admin":
        raise HTTPException(403, "Owner access only")
    return p


async def require_staff(p=Depends(get_principal)):
    if p["role"] == "restaurant":
        return p
    raise HTTPException(403, "Staff access only")


# ---------- Models ----------
class AdminLogin(BaseModel):
    password: str


class RestaurantLogin(BaseModel):
    restaurant_code: str
    password: str


class RestaurantIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    tagline: str = ""
    address: str = ""
    phone: str = ""
    contact_email: str = ""
    currency: str = "CAD"
    brand_color: str = "#C2410C"
    logo_url: str = ""
    menu_theme: Literal["light", "dark"] = "light"


class RestaurantUpdate(BaseModel):
    name: Optional[str] = None
    tagline: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    contact_email: Optional[str] = None
    currency: Optional[str] = None
    brand_color: Optional[str] = None
    logo_url: Optional[str] = None
    menu_theme: Optional[Literal["light", "dark"]] = None
    status: Optional[Literal["active", "inactive", "suspended"]] = None


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    kind: Literal["food", "kids", "drink"]
    sort_order: int = 0


class ItemIn(BaseModel):
    category_id: str
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    price: float = Field(ge=0)
    image_url: str = ""
    available: bool = True
    vegan: bool = False
    sort_order: int = 0


class TablesIn(BaseModel):
    numbers: List[str] = Field(min_length=1, max_length=200)


class OrderLine(BaseModel):
    item_id: str
    quantity: int = Field(ge=1, le=50)


RequestType = Literal["order", "water", "condiments", "napkins", "cutlery", "waiter", "bill", "container", "custom"]


class ServiceRequestIn(BaseModel):
    type: RequestType
    items: List[OrderLine] = []
    details: str = Field("", max_length=300)
    note: str = Field("", max_length=300)


class StatusIn(BaseModel):
    status: Literal["pending", "accepted", "in_progress", "completed", "cancelled"]


# ---------- Auth routes ----------
@api.post("/auth/admin/login")
async def admin_login(body: AdminLogin):
    admin = await db.admins.find_one({})
    if not admin or not verify_pw(body.password, admin["password_hash"]):
        logger.warning("Owner sign-in refused (password length %d)", len(body.password))
        raise HTTPException(401, "Incorrect password")
    return {"token": make_token({"sub": admin["id"], "role": "admin"}, 7),
            "admin": {"id": admin["id"], "name": admin.get("name", "Owner")}}


@api.post("/auth/restaurant/login")
async def restaurant_login(body: RestaurantLogin):
    code = body.restaurant_code.strip().upper()
    r = await db.restaurants.find_one({"code": code})
    if not r or not verify_pw(body.password, r["password_hash"]):
        logger.warning("Restaurant sign-in refused for ID %r (exists: %s, password length %d)", code, bool(r), len(body.password))
        raise HTTPException(401, "Incorrect restaurant ID or password")
    if r["status"] != "active":
        raise HTTPException(403, f"This restaurant account is {r['status']}. Contact your platform provider.")
    return {"token": make_token({"sub": r["id"], "role": "restaurant"}, 365),
            "restaurant": {"id": r["id"], "name": r["name"], "code": r["code"]}}


@api.get("/auth/me")
async def me(p=Depends(get_principal)):
    if p["role"] == "admin":
        return {"role": "admin", "admin": p["admin"]}
    r = await db.restaurants.find_one({"id": p["restaurant_id"]}, RESTAURANT_PUBLIC)
    return {"role": p["role"], "restaurant": r}


# ---------- Files ----------
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif", "svg": "image/svg+xml"}


@api.post("/admin/upload")
async def upload(file: UploadFile = File(...), p=Depends(require_admin)):
    return await save_upload(file)


@api.post("/staff/upload")
async def staff_upload(file: UploadFile = File(...), p=Depends(require_staff)):
    return await save_upload(file)


async def save_upload(file: UploadFile):
    ext = (file.filename.rsplit(".", 1)[-1] if "." in file.filename else "").lower()
    if ext not in MIME:
        raise HTTPException(400, "Please upload a JPG, PNG, WEBP, GIF or SVG image.")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(400, "Image must be under 8 MB.")
    path = f"{APP_NAME}/uploads/{uuid.uuid4()}.{ext}"
    result = await asyncio.to_thread(put_object, path, data, MIME[ext])
    await db.files.insert_one({"id": new_id(), "storage_path": result["path"], "original_filename": file.filename,
                               "content_type": MIME[ext], "size": result.get("size"), "is_deleted": False,
                               "created_at": iso()})
    return {"url": f"/api/files/{result['path']}"}


@api.get("/files/{path:path}")
async def get_file(path: str):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record:
        raise HTTPException(404, "File not found")
    data, ctype = await asyncio.to_thread(get_object, path)
    return Response(content=data, media_type=record.get("content_type", ctype),
                    headers={"Cache-Control": "public, max-age=86400"})


# ---------- Admin: restaurants ----------
async def unique_code() -> str:
    while True:
        code = str(secrets.randbelow(900000) + 100000)
        if not await db.restaurants.find_one({"code": code}):
            return code


async def get_restaurant_or_404(rid: str) -> dict:
    r = await db.restaurants.find_one({"id": rid}, RESTAURANT_PUBLIC)
    if not r:
        raise HTTPException(404, "Restaurant not found")
    return r


async def counts_by_restaurant(coll, match=None):
    counts = {}
    async for d in db[coll].find(match or {}, {"restaurant_id": 1}):
        counts[d.get("restaurant_id")] = counts.get(d.get("restaurant_id"), 0) + 1
    return counts


class AdminMeIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class AdminCredentialsIn(BaseModel):
    password: str = Field(min_length=8, max_length=128)


@api.put("/admin/me")
async def update_admin_me(body: AdminMeIn, p=Depends(require_admin)):
    await db.admins.update_one({"id": p["admin"]["id"]}, {"$set": {"name": body.name.strip()}})
    return await db.admins.find_one({"id": p["admin"]["id"]}, ADMIN_PUBLIC)


@api.get("/admin/credentials")
async def get_admin_credentials(p=Depends(require_admin)):
    admin = await db.admins.find_one({"id": p["admin"]["id"]})
    return {"password": dec_pw(admin.get("password_enc"))}


@api.put("/admin/credentials")
async def update_admin_credentials(body: AdminCredentialsIn, p=Depends(require_admin)):
    await db.admins.update_one({"id": p["admin"]["id"]}, {"$set": {
        "password_hash": hash_pw(body.password), "password_enc": enc_pw(body.password)}})
    return {"password": body.password}


@api.get("/admin/stats")
async def admin_stats(p=Depends(require_admin)):
    return {
        "restaurants": await db.restaurants.count_documents({}),
        "active_restaurants": await db.restaurants.count_documents({"status": "active"}),
        "open_requests": await db.requests.count_documents({"status": {"$in": OPEN_STATUSES}}),
    }


@api.get("/admin/restaurants")
async def list_restaurants(p=Depends(require_admin)):
    items = await db.restaurants.find({}, {"_id": 0, "password_hash": 0, "password_version": 0}).sort("created_at", -1).to_list(5000)
    tables = await counts_by_restaurant("tables")
    menu = await counts_by_restaurant("menu_items")
    open_req = await counts_by_restaurant("requests", {"status": {"$in": OPEN_STATUSES}})
    for r in items:
        r["password"] = dec_pw(r.pop("password_enc", None))
        r.update(tables=tables.get(r["id"], 0),
                 menu_items=menu.get(r["id"], 0), open_requests=open_req.get(r["id"], 0))
    return items


class NewRestaurantIn(RestaurantIn):
    categories: List[CategoryIn] = Field(default=[], max_length=50)
    table_count: int = Field(default=0, ge=0, le=300)


@api.post("/admin/restaurants")
async def create_restaurant(body: NewRestaurantIn, p=Depends(require_admin)):
    password = gen_password()
    doc = {**body.model_dump(exclude={"categories", "table_count"}), "id": new_id(), "code": await unique_code(), "status": "active",
           "password_hash": hash_pw(password), "password_enc": enc_pw(password), "created_at": iso(), "updated_at": iso()}
    doc["currency"] = doc["currency"].upper()
    await db.restaurants.insert_one(doc)
    seen = set()
    if body.table_count:
        await db.tables.insert_many([{"id": new_id(), "restaurant_id": doc["id"], "number": str(n), "created_at": iso()}
                                     for n in range(1, body.table_count + 1)])
    for i, c in enumerate(body.categories):
        name = c.name.strip()
        if not name or name.lower() in seen:
            continue
        seen.add(name.lower())
        await db.categories.insert_one({"id": new_id(), "restaurant_id": doc["id"], "name": name, "kind": c.kind,
                                        "sort_order": i, "created_at": iso()})
    r = await get_restaurant_or_404(doc["id"])
    return {"restaurant": r, "credentials": {"restaurant_code": doc["code"], "password": password}}


@api.get("/admin/restaurants/{rid}")
async def get_restaurant(rid: str, p=Depends(require_admin)):
    return await get_restaurant_or_404(rid)


@api.put("/admin/restaurants/{rid}")
async def update_restaurant(rid: str, body: RestaurantUpdate, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    changes = {k: v for k, v in body.model_dump().items() if v is not None}
    if "currency" in changes:
        changes["currency"] = changes["currency"].upper()
    changes["updated_at"] = iso()
    await db.restaurants.update_one({"id": rid}, {"$set": changes})
    if changes.get("status") in ("inactive", "suspended"):
        await hub.kick(rid)
    return await get_restaurant_or_404(rid)


class DeleteRestaurantIn(BaseModel):
    restaurant_code: str


@api.post("/admin/restaurants/{rid}/delete")
async def delete_restaurant(rid: str, body: DeleteRestaurantIn, p=Depends(require_admin)):
    r = await get_restaurant_or_404(rid)
    if body.restaurant_code.strip() != r["code"]:
        raise HTTPException(400, "Restaurant ID does not match. Nothing was deleted.")
    await hub.kick(rid)
    for coll in ("categories", "menu_items", "tables", "requests", "waiters", "sessions"):
        await db[coll].delete_many({"restaurant_id": rid})
    await db.restaurants.delete_one({"id": rid})
    return {"ok": True}


@api.post("/admin/restaurants/{rid}/reset-password")
async def reset_password(rid: str, p=Depends(require_admin)):
    r = await get_restaurant_or_404(rid)
    password = gen_password()
    await db.restaurants.update_one({"id": rid}, {"$set": {"password_hash": hash_pw(password), "password_enc": enc_pw(password), "updated_at": iso()}})
    return {"restaurant_code": r["code"], "password": password}


class CredentialsIn(BaseModel):
    code: Optional[str] = Field(default=None, pattern=r"^\d{6}$")
    password: Optional[str] = Field(default=None, min_length=10, max_length=128)


@api.get("/admin/restaurants/{rid}/random-code")
async def random_code(rid: str, p=Depends(require_admin)):
    return {"code": await unique_code()}


@api.get("/admin/restaurants/{rid}/code-available")
async def code_available(rid: str, code: str, p=Depends(require_admin)):
    return {"available": not await db.restaurants.find_one({"code": code, "id": {"$ne": rid}}, {"_id": 1})}


@api.put("/admin/restaurants/{rid}/credentials")
async def update_credentials(rid: str, body: CredentialsIn, p=Depends(require_admin)):
    r = await get_restaurant_or_404(rid)
    upd = {"updated_at": iso()}
    if body.code and body.code != r["code"]:
        if await db.restaurants.find_one({"code": body.code, "id": {"$ne": rid}}):
            raise HTTPException(409, "That ID number is already used by another restaurant")
        upd["code"] = body.code
    if body.password:
        upd.update(password_hash=hash_pw(body.password), password_enc=enc_pw(body.password))
    await db.restaurants.update_one({"id": rid}, {"$set": upd})
    return await get_restaurant_or_404(rid)


# ---------- Admin: menu ----------
@api.get("/admin/restaurants/{rid}/menu")
async def admin_menu(rid: str, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    return await load_menu(rid, only_available=False)


async def load_menu(rid: str, only_available: bool):
    cats = await db.categories.find({"restaurant_id": rid}, NO_ID).sort([("sort_order", 1), ("created_at", 1)]).to_list(500)
    q = {"restaurant_id": rid}
    if only_available:
        q["available"] = True
    items = await db.menu_items.find(q, NO_ID).sort([("sort_order", 1), ("created_at", 1)]).to_list(5000)
    return {"categories": cats, "items": items}


@api.post("/admin/restaurants/{rid}/categories")
async def create_category(rid: str, body: CategoryIn, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    doc = {**body.model_dump(), "id": new_id(), "restaurant_id": rid, "created_at": iso()}
    if "sort_order" not in body.model_fields_set:
        last = await db.categories.find_one({"restaurant_id": rid}, sort=[("sort_order", -1)])
        doc["sort_order"] = (last.get("sort_order", 0) + 1) if last else 0
    await db.categories.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/admin/categories/{cid}")
async def update_category(cid: str, body: CategoryIn, p=Depends(require_admin)):
    res = await db.categories.update_one({"id": cid}, {"$set": body.model_dump()})
    if not res.matched_count:
        raise HTTPException(404, "Category not found")
    return await db.categories.find_one({"id": cid}, NO_ID)


@api.delete("/admin/categories/{cid}")
async def delete_category(cid: str, p=Depends(require_admin)):
    res = await db.categories.delete_one({"id": cid})
    if not res.deleted_count:
        raise HTTPException(404, "Category not found")
    await db.menu_items.delete_many({"category_id": cid})
    return {"ok": True}


async def check_category(rid: str, cid: str):
    if not await db.categories.find_one({"id": cid, "restaurant_id": rid}):
        raise HTTPException(400, "Category does not belong to this restaurant")


@api.post("/admin/restaurants/{rid}/items")
async def create_item(rid: str, body: ItemIn, p=Depends(require_admin)):
    await check_category(rid, body.category_id)
    doc = {**body.model_dump(), "id": new_id(), "restaurant_id": rid, "created_at": iso()}
    await db.menu_items.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/admin/items/{iid}")
async def update_item(iid: str, body: ItemIn, p=Depends(require_admin)):
    item = await db.menu_items.find_one({"id": iid})
    if not item:
        raise HTTPException(404, "Item not found")
    await check_category(item["restaurant_id"], body.category_id)
    await db.menu_items.update_one({"id": iid}, {"$set": body.model_dump()})
    return await db.menu_items.find_one({"id": iid}, NO_ID)


@api.delete("/admin/items/{iid}")
async def delete_item(iid: str, p=Depends(require_admin)):
    res = await db.menu_items.delete_one({"id": iid})
    if not res.deleted_count:
        raise HTTPException(404, "Item not found")
    return {"ok": True}


# ---------- Admin: tables ----------
async def restaurant_tables(rid: str):
    tables = await db.tables.find({"restaurant_id": rid}, NO_ID).to_list(2000)
    tables.sort(key=lambda t: (len(t["number"]), t["number"]))
    return {"tables": tables}


@api.get("/admin/restaurants/{rid}/setup")
async def admin_setup(rid: str, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    return await restaurant_tables(rid)


@api.post("/admin/restaurants/{rid}/tables")
async def create_tables(rid: str, body: TablesIn, p=Depends(require_admin)):
    await get_restaurant_or_404(rid)
    existing = {t["number"] async for t in db.tables.find({"restaurant_id": rid}, {"number": 1})}
    created = []
    for n in body.numbers:
        n = n.strip()
        if not n or n in existing:
            continue
        existing.add(n)
        doc = {"id": new_id(), "restaurant_id": rid, "number": n, "created_at": iso()}
        await db.tables.insert_one(doc)
        created.append(n)
    return {"created": created}


@api.delete("/admin/tables/{tid}")
async def delete_table(tid: str, p=Depends(require_admin)):
    res = await db.tables.delete_one({"id": tid})
    if not res.deleted_count:
        raise HTTPException(404, "Table not found")
    await db.waiters.update_many({}, {"$pull": {"table_ids": tid}})
    return {"ok": True}


# ---------- Restaurant staff (menu + Order Desk) ----------
@api.get("/staff/overview")
async def staff_overview(p=Depends(require_staff)):
    rid = p["restaurant_id"]
    r = await db.restaurants.find_one({"id": rid}, RESTAURANT_PUBLIC)
    return {"restaurant": r, "menu": await load_menu(rid, only_available=False),
            "waiters": await db.waiters.find({"restaurant_id": rid}, NO_ID).sort("created_at", 1).to_list(200),
            "active_table_ids": hub.active_tables(rid),
            **(await restaurant_tables(rid))}


class WaiterIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    table_ids: List[str] = Field(default=[], max_length=500)


async def save_waiter(rid: str, wid: str, body: WaiterIn):
    if not body.name.strip():
        raise HTTPException(422, "Enter the waiter's name")
    valid = {t["id"] for t in await db.tables.find({"restaurant_id": rid, "id": {"$in": body.table_ids}}, {"id": 1}).to_list(500)}
    tids = [t for t in dict.fromkeys(body.table_ids) if t in valid]
    await db.waiters.update_many({"restaurant_id": rid, "id": {"$ne": wid}, "table_ids": {"$in": tids}},
                                 {"$pull": {"table_ids": {"$in": tids}}, "$set": {"updated_at": iso()}})
    await db.waiters.update_one({"id": wid, "restaurant_id": rid},
                                {"$set": {"name": body.name.strip(), "table_ids": tids, "updated_at": iso()},
                                 "$setOnInsert": {"created_at": iso()}}, upsert=True)
    await hub.broadcast(rid, {"type": "waiters.updated"}, "*")
    return await db.waiters.find_one({"id": wid}, NO_ID)


@api.post("/staff/waiters")
async def create_waiter(body: WaiterIn, p=Depends(require_staff)):
    return await save_waiter(p["restaurant_id"], new_id(), body)


@api.put("/staff/waiters/{wid}")
async def update_waiter(wid: str, body: WaiterIn, p=Depends(require_staff)):
    if not await db.waiters.find_one({"id": wid, "restaurant_id": p["restaurant_id"]}):
        raise HTTPException(404, "Waiter not found")
    return await save_waiter(p["restaurant_id"], wid, body)


@api.delete("/staff/waiters/{wid}")
async def delete_waiter(wid: str, p=Depends(require_staff)):
    res = await db.waiters.delete_one({"id": wid, "restaurant_id": p["restaurant_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Waiter not found")
    await hub.broadcast(p["restaurant_id"], {"type": "waiters.updated"}, "*")
    return {"ok": True}


@api.get("/staff/requests")
async def staff_requests(scope: Literal["open", "in_progress", "completed", "cancelled", "all"] = "open",
                         table_id: Optional[str] = None, category: Optional[str] = None,
                         p=Depends(require_staff)):
    q = {"restaurant_id": p["restaurant_id"]}
    if scope == "open":
        q["status"] = {"$in": OPEN_STATUSES}
    elif scope != "all":
        q["status"] = scope
    if table_id:
        q["table_id"] = table_id
    if category:
        q["category"] = category
    sort_dir = 1 if scope in ("open", "in_progress") else -1
    return await db.requests.find(q, REQ_FIELDS).sort("created_at", sort_dir).to_list(300)


@api.get("/staff/history")
async def staff_history(days: int = 30, p=Depends(require_staff)):
    days = max(1, min(days, HISTORY_KEEP_DAYS))
    since = iso(now() - timedelta(days=days))
    q = {"restaurant_id": p["restaurant_id"], "created_at": {"$gte": since}}
    return await db.requests.find(q, REQ_FIELDS).sort("created_at", -1).to_list(5000)


class VerifyCodeIn(BaseModel):
    restaurant_code: str


@api.post("/staff/verify-code")
async def verify_code(body: VerifyCodeIn, p=Depends(require_staff)):
    r = await db.restaurants.find_one({"id": p["restaurant_id"]}, {"code": 1})
    if body.restaurant_code.strip() != r["code"]:
        raise HTTPException(400, "Incorrect Restaurant ID")
    return {"ok": True}


class MenuThemeIn(BaseModel):
    menu_theme: Literal["light", "dark"]


@api.put("/staff/menu-theme")
async def staff_menu_theme(body: MenuThemeIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    await db.restaurants.update_one({"id": rid}, {"$set": {"menu_theme": body.menu_theme, "updated_at": iso()}})
    await hub.broadcast(rid, {"type": "menu.updated"}, "*")
    return {"menu_theme": body.menu_theme}


@api.post("/staff/items")
async def staff_create_item(body: ItemIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    await check_category(rid, body.category_id)
    doc = {**body.model_dump(), "id": new_id(), "restaurant_id": rid, "created_at": iso()}
    await db.menu_items.insert_one(doc)
    doc.pop("_id", None)
    await hub.broadcast(rid, {"type": "menu.updated", "item": doc}, "*")
    return doc


@api.put("/staff/items/{iid}")
async def staff_update_item(iid: str, body: ItemIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    if not await db.menu_items.find_one({"id": iid, "restaurant_id": rid}):
        raise HTTPException(404, "Item not found")
    await check_category(rid, body.category_id)
    await db.menu_items.update_one({"id": iid}, {"$set": body.model_dump()})
    item = await db.menu_items.find_one({"id": iid}, NO_ID)
    await hub.broadcast(rid, {"type": "menu.updated", "item": item}, "*")
    return item


class SoldOutIn(BaseModel):
    sold_out: bool


@api.patch("/staff/items/{iid}")
async def set_sold_out(iid: str, body: SoldOutIn, p=Depends(require_staff)):
    res = await db.menu_items.update_one({"id": iid, "restaurant_id": p["restaurant_id"]}, {"$set": {"sold_out": body.sold_out}})
    if not res.matched_count:
        raise HTTPException(404, "Item not found")
    item = await db.menu_items.find_one({"id": iid}, NO_ID)
    await hub.broadcast(p["restaurant_id"], {"type": "menu.updated", "item": item}, "*")
    return item


@api.post("/staff/items/all-available")
async def mark_all_available(p=Depends(require_staff)):
    rid = p["restaurant_id"]
    items = await db.menu_items.find({"restaurant_id": rid, "sold_out": True}, NO_ID).to_list(500)
    if items:
        await db.menu_items.update_many({"restaurant_id": rid, "sold_out": True}, {"$set": {"sold_out": False}})
        for item in items:
            await hub.broadcast(rid, {"type": "menu.updated", "item": {**item, "sold_out": False}}, "*")
    return {"updated": len(items)}



@api.patch("/staff/requests/{req_id}")
async def update_request_status(req_id: str, body: StatusIn, p=Depends(require_staff)):
    req = await db.requests.find_one({"id": req_id, "restaurant_id": p["restaurant_id"]}, REQ_FIELDS)
    if not req:
        raise HTTPException(404, "Request not found")
    if req["status"] in ("completed", "cancelled"):
        raise HTTPException(400, "This request is already closed.")
    t = iso()
    await db.requests.update_one({"id": req_id}, {"$set": {"status": body.status, "updated_at": t},
                                                  "$push": {"history": {"status": body.status, "at": t}}})
    req = await db.requests.find_one({"id": req_id}, REQ_FIELDS)
    await hub.broadcast(req["restaurant_id"], {"type": "request.updated", "request": req}, req["table_id"])
    return req


async def open_request(req_id: str, rid: str):
    req = await db.requests.find_one({"id": req_id, "restaurant_id": rid}, REQ_FIELDS)
    if not req:
        raise HTTPException(404, "Request not found")
    if req["status"] not in OPEN_STATUSES:
        raise HTTPException(400, "This request is already closed.")
    return req


async def save_request(req: dict, change: dict):
    await db.requests.update_one({"id": req["id"]}, change)
    req = await db.requests.find_one({"id": req["id"]}, REQ_FIELDS)
    await hub.broadcast(req["restaurant_id"], {"type": "request.updated", "request": req}, req["table_id"])
    return req


@api.post("/staff/requests/{req_id}/cancel")
async def table_cancel_request(req_id: str, p=Depends(require_staff)):
    req = await open_request(req_id, p["restaurant_id"])
    t = iso()
    if req["type"] == "order":
        return await save_request(req, {"$set": {"cancel_requested": True, "updated_at": t}})
    return await save_request(req, {"$set": {"status": "cancelled", "updated_at": t},
                                    "$push": {"history": {"status": "cancelled", "at": t}}})


@api.post("/staff/requests/{req_id}/keep")
async def decline_cancel_request(req_id: str, p=Depends(require_staff)):
    req = await open_request(req_id, p["restaurant_id"])
    return await save_request(req, {"$set": {"cancel_requested": False, "updated_at": iso()}})


REQUEST_LABELS = {"container": "Takeout container", "water": "Water", "condiments": "Condiments", "napkins": "Napkins", "cutlery": "Cutlery",
                  "waiter": "Call waiter", "bill": "Bill requested", "custom": "Custom request"}


class StaffRequestIn(ServiceRequestIn):
    table_id: str
    person_ids: List[str] = Field(default=[], max_length=1)


class SessionIn(BaseModel):
    table_id: str
    mode: Literal["person", "together"]
    people_count: int = Field(ge=1, le=30)


class PersonIn(BaseModel):
    id: str = ""
    name: str = Field(min_length=1, max_length=40)


class SessionUpdateIn(BaseModel):
    mode: Literal["person", "together"]
    people: List[PersonIn] = Field(min_length=1, max_length=30)


async def close_sessions(rid: str, table_id: str):
    await db.sessions.update_many({"restaurant_id": rid, "table_id": table_id, "ended_at": None}, {"$set": {"ended_at": iso()}})


@api.get("/staff/sessions/current")
async def current_session(table_id: str, p=Depends(require_staff)):
    return await db.sessions.find_one({"restaurant_id": p["restaurant_id"], "table_id": table_id, "ended_at": None}, REQ_FIELDS)


@api.post("/staff/sessions")
async def start_session(body: SessionIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    table = await db.tables.find_one({"id": body.table_id, "restaurant_id": rid}, NO_ID)
    if not table:
        raise HTTPException(400, "Choose a table of this restaurant.")
    await close_sessions(rid, table["id"])
    doc = {"id": new_id(), "restaurant_id": rid, "table_id": table["id"], "table_number": table["number"], "mode": body.mode,
           "people": [{"id": new_id(), "name": f"Person {n + 1}"} for n in range(body.people_count)],
           "started_at": iso(), "ended_at": None}
    await db.sessions.insert_one({**doc, "expires_at": now() + timedelta(days=HISTORY_KEEP_DAYS)})
    await hub.broadcast(rid, {"type": "session.updated"})
    return doc


@api.put("/staff/sessions/{sid}")
async def update_session(sid: str, body: SessionUpdateIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    if not await db.sessions.find_one({"id": sid, "restaurant_id": rid}):
        raise HTTPException(404, "Session not found")
    people = [{"id": x.id or new_id(), "name": x.name.strip()} for x in body.people]
    await db.sessions.update_one({"id": sid}, {"$set": {"mode": body.mode, "people": people}})
    names = {x["id"]: x["name"] for x in people}
    async for o in db.requests.find({"restaurant_id": rid, "session_id": sid}, {"id": 1, "people": 1}):
        renamed = [{**x, "name": names.get(x["id"], x["name"])} for x in o.get("people") or []]
        if renamed != (o.get("people") or []):
            await db.requests.update_one({"id": o["id"]}, {"$set": {"people": renamed}})
    await hub.broadcast(rid, {"type": "session.updated"})
    return await db.sessions.find_one({"id": sid}, REQ_FIELDS)


class OrderPeopleIn(BaseModel):
    person_ids: List[str] = Field(max_length=1)


@api.put("/staff/requests/{req_id}/people")
async def set_order_people(req_id: str, body: OrderPeopleIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    req = await db.requests.find_one({"id": req_id, "restaurant_id": rid}, REQ_FIELDS)
    session = req and await db.sessions.find_one({"id": req.get("session_id"), "restaurant_id": rid})
    if not session:
        raise HTTPException(404, "Order not found in a session")
    return await save_request(req, {"$set": {"people": [x for x in session["people"] if x["id"] in body.person_ids], "updated_at": iso()}})


class SessionEndIn(BaseModel):
    table_id: str


@api.post("/staff/sessions/end")
async def end_session(body: SessionEndIn, p=Depends(require_staff)):
    await close_sessions(p["restaurant_id"], body.table_id)
    await hub.broadcast(p["restaurant_id"], {"type": "session.updated"})
    return {"ok": True}


@api.get("/staff/sessions")
async def list_sessions(p=Depends(require_staff)):
    rid = p["restaurant_id"]
    sessions = await db.sessions.find({"restaurant_id": rid}, REQ_FIELDS).sort("started_at", -1).to_list(300)
    ids = [s["id"] for s in sessions]
    orders = {}
    async for o in db.requests.find({"restaurant_id": rid, "session_id": {"$in": ids}}, REQ_FIELDS).sort("created_at", 1):
        orders.setdefault(o["session_id"], []).append(o)
    return [{**s, "orders": orders.get(s["id"], [])} for s in sessions]


@api.post("/staff/requests")
async def staff_create_request(body: StaffRequestIn, p=Depends(require_staff)):
    rid = p["restaurant_id"]
    table = await db.tables.find_one({"id": body.table_id, "restaurant_id": rid}, NO_ID)
    if not table:
        raise HTTPException(400, "Choose a table of this restaurant.")
    extra = {}
    if body.type == "order":
        session = await db.sessions.find_one({"restaurant_id": rid, "table_id": table["id"], "ended_at": None})
        if session:
            picked = [x for x in session["people"] if x["id"] in body.person_ids] if session["mode"] == "person" else []
            named = any(not re.fullmatch(r"Person \d+", x["name"]) for x in session["people"])
            if session["mode"] == "person" and named and not picked:
                raise HTTPException(400, "Choose who is ordering.")
            extra = {"session_id": session["id"], "people": picked}
    return await insert_request(rid, table, body, "staff", extra)


async def insert_request(rid: str, table: dict, body: ServiceRequestIn, source: str, extra: dict = None):
    lines, category = [], body.type
    if body.type == "order":
        if not body.items:
            raise HTTPException(400, "Add at least one item.")
        ids = [i.item_id for i in body.items]
        menu = {m["id"]: m async for m in db.menu_items.find({"id": {"$in": ids}, "restaurant_id": rid, "available": True})}
        cats = {c["id"]: c["kind"] async for c in db.categories.find({"restaurant_id": rid})}
        for line in body.items:
            m = menu.get(line.item_id)
            if not m:
                raise HTTPException(400, "One of the items is no longer available.")
            if m.get("sold_out"):
                raise HTTPException(400, f"Sorry, {m['name']} is sold out.")
            lines.append({"item_id": m["id"], "name": m["name"], "price": m["price"], "quantity": line.quantity,
                          "kind": cats.get(m["category_id"], "food")})
        category = "food" if any(li["kind"] in ("food", "kids") for li in lines) else "drinks"
        title = ", ".join(f"{li['quantity']}× {li['name']}" for li in lines)
    elif body.type == "custom":
        if not body.details.strip():
            raise HTTPException(400, "Please describe your request.")
        title = body.details.strip()
    else:
        title = REQUEST_LABELS[body.type] + (f" — {body.details.strip()}" if body.details.strip() else "")
    t = iso()
    waiter = await db.waiters.find_one({"restaurant_id": rid, "table_ids": table["id"]}, {"name": 1})
    doc = {"id": new_id(), "restaurant_id": rid, "table_id": table["id"], "table_number": table["number"],
           "waiter_name": waiter["name"] if waiter else "",
           "source": source, "type": body.type, "category": category, "title": title, "items": lines,
           "details": body.details.strip(), "note": body.note.strip(), "status": "pending",
           "created_at": t, "updated_at": t, "history": [{"status": "pending", "at": t}], **(extra or {})}
    await db.requests.insert_one({**doc, "expires_at": now() + timedelta(days=HISTORY_KEEP_DAYS)})
    doc.pop("_id", None)
    await hub.broadcast(rid, {"type": "request.created", "request": doc}, table["id"])
    return doc


@api.get("/")
async def root():
    return {"service": "tavora-systems", "ok": True}


# ---------- WebSocket ----------
@app.websocket("/api/ws")
async def ws_endpoint(ws: WebSocket, token: str = ""):
    try:
        p = await principal_from_token(token)
    except HTTPException:
        await ws.accept()
        await ws.close(code=4401)
        return
    await ws.accept()
    if p["role"] == "admin":
        await ws.close(code=4403)
        return
    rid = p["restaurant_id"]
    hub.add(rid, ws, p["scope"], p["role"])
    try:
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_json({"type": "pong"})
            elif msg.startswith("table:"):
                tid = msg[6:]
                if tid and not await db.tables.find_one({"id": tid, "restaurant_id": rid}, {"_id": 1}):
                    continue
                if hub.set_table(rid, ws, tid or None):
                    await hub.broadcast(rid, {"type": "tables.presence", "active_table_ids": hub.active_tables(rid)}, "*")
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.info(f"ws closed: {e}")
    finally:
        had_table = hub.table_of(rid, ws)
        hub.remove(rid, ws)
        if had_table:
            await hub.broadcast(rid, {"type": "tables.presence", "active_table_ids": hub.active_tables(rid)}, "*")


# ---------- Startup / seed ----------
async def seed_admin():
    if await db.admins.find_one({}):
        return
    password = os.environ["ADMIN_PASSWORD"]
    await db.admins.insert_one({"id": new_id(), "name": "Platform Owner", "created_at": iso(),
                                "password_hash": hash_pw(password), "password_enc": enc_pw(password)})


async def run_startup():
    await load_keys()
    await purge_expired()
    await seed_admin()
    try:
        await asyncio.to_thread(init_storage)
    except Exception as e:
        logger.error(f"Storage init failed: {e}")


@app.on_event("startup")
async def startup():
    try:
        await run_startup()
        app.state.startup_error = None
    except Exception as e:
        logger.exception("Startup failed")
        app.state.startup_error = explain(e)


@app.middleware("http")
async def startup_guard(request: Request, call_next):
    if getattr(app.state, "startup_error", "not started"):
        try:
            await run_startup()
            app.state.startup_error = None
        except Exception as e:
            app.state.startup_error = explain(e)
            return JSONResponse({"detail": app.state.startup_error}, status_code=503)
    return await call_next(request)


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=False, allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])


@app.on_event("shutdown")
async def shutdown():
    await close_db()
