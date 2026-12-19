"""Document-style data access on Supabase Postgres (one table per collection, JSONB `doc` column)."""
import json
import re
from datetime import datetime, timezone
from types import SimpleNamespace

from sqlalchemy import text

from database import get_engine
from models import COLLECTIONS

INDEXED = ("id", "restaurant_id", "code", "username_key", "storage_path")
MISSING = object()


def _dump(doc: dict) -> str:
    return json.dumps(doc, default=lambda v: v.isoformat() if isinstance(v, datetime) else str(v))


def _load(v):
    return json.loads(v) if isinstance(v, str) else v


def _cond(val, cond) -> bool:
    if isinstance(cond, dict) and any(k.startswith("$") for k in cond):
        vals = val if isinstance(val, list) else [val]
        for op, arg in cond.items():
            if op == "$in":
                if not any(v in arg for v in vals if v is not MISSING):
                    return False
            elif op == "$ne":
                if val == arg or (isinstance(val, list) and arg in val):
                    return False
            elif op == "$gte":
                if val is MISSING or val is None or not val >= arg:
                    return False
            elif op == "$exists":
                if (val is not MISSING) != bool(arg):
                    return False
            elif op == "$regex":
                flags = re.I if "i" in cond.get("$options", "") else 0
                if not isinstance(val, str) or not re.search(arg, val, flags):
                    return False
            elif op != "$options":
                raise NotImplementedError(op)
        return True
    if cond is None:
        return val is MISSING or val is None
    return val == cond or (isinstance(val, list) and cond in val)


def _matches(doc: dict, flt: dict) -> bool:
    return all(_cond(doc.get(k, MISSING), c) for k, c in flt.items())


def _project(doc: dict, pk: int, proj):
    out = dict(doc)
    out.setdefault("_id", pk)
    if not proj:
        return out
    include = [k for k, v in proj.items() if v and k != "_id"]
    if include:
        res = {k: out[k] for k in include if k in out}
        if proj.get("_id", 1):
            res["_id"] = out["_id"]
        return res
    for k, v in proj.items():
        if not v:
            out.pop(k, None)
    return out


def _apply(doc: dict, update: dict, inserting=False):
    for op, fields in update.items():
        for k, v in fields.items():
            if op == "$set" or (op == "$setOnInsert" and inserting):
                doc[k] = v
            elif op == "$unset":
                doc.pop(k, None)
            elif op == "$inc":
                doc[k] = (doc.get(k) or 0) + v
            elif op == "$push":
                doc[k] = list(doc.get(k) or []) + [v]
            elif op == "$pull":
                drop = v["$in"] if isinstance(v, dict) and "$in" in v else [v]
                doc[k] = [x for x in doc.get(k) or [] if x not in drop]
            elif op != "$setOnInsert":
                raise NotImplementedError(op)
    return doc


class Cursor:
    def __init__(self, coll, flt, proj):
        self.coll, self.flt, self.proj, self._sort, self._limit = coll, flt, proj, [], None

    def sort(self, key, direction=1):
        self._sort = key if isinstance(key, list) else [(key, direction)]
        return self

    def limit(self, n):
        self._limit = n
        return self

    async def to_list(self, n=None):
        rows = await self.coll._rows(self.flt)
        for key, direction in reversed(self._sort):
            rows.sort(key=lambda r: (r[1].get(key) is not None, r[1].get(key)) if r[1].get(key) is not None else (False, 0),
                      reverse=direction < 0)
        limit = min(x for x in (n, self._limit, len(rows)) if x is not None)
        return [_project(doc, pk, self.proj) for pk, doc in rows[:limit]]

    def __aiter__(self):
        async def gen():
            for d in await self.to_list():
                yield d
        return gen()


class Collection:
    def __init__(self, name):
        self.name = name

    def _where(self, flt):
        eq = {k: v for k, v in flt.items() if k in INDEXED and isinstance(v, str)}
        if eq:
            return f'SELECT pk, doc FROM "{self.name}" WHERE doc @> CAST(:eq AS jsonb)', {"eq": json.dumps(eq)}
        return f'SELECT pk, doc FROM "{self.name}"', {}

    async def _rows(self, flt, conn=None, lock=False):
        sql, params = self._where(flt or {})
        sql += " ORDER BY pk" + (" FOR UPDATE" if lock else "")
        if conn is None:
            async with get_engine().connect() as c:
                res = await c.execute(text(sql), params)
        else:
            res = await conn.execute(text(sql), params)
        rows = [(pk, _load(doc)) for pk, doc in res.all()]
        return [(pk, doc) for pk, doc in rows if _matches(doc, flt or {})]

    def find(self, flt=None, proj=None):
        return Cursor(self, flt or {}, proj)

    async def find_one(self, flt=None, proj=None, sort=None):
        cur = self.find(flt, proj)
        if sort:
            cur.sort(sort)
        docs = await cur.to_list(1)
        return docs[0] if docs else None

    async def count_documents(self, flt=None):
        return len(await self._rows(flt))

    async def insert_one(self, doc):
        await self.insert_many([doc])

    async def insert_many(self, docs):
        async with get_engine().begin() as c:
            await c.execute(text(f'INSERT INTO "{self.name}" (doc) VALUES (CAST(:d AS jsonb))'), [{"d": _dump(d)} for d in docs])

    async def _update(self, flt, update, many, upsert=False):
        async with get_engine().begin() as c:
            rows = await self._rows(flt, c, lock=True)
            if not many:
                rows = rows[:1]
            for pk, doc in rows:
                await c.execute(text(f'UPDATE "{self.name}" SET doc = CAST(:d AS jsonb) WHERE pk = :pk'),
                                {"d": _dump(_apply(doc, update)), "pk": pk})
            if not rows and upsert:
                base = {k: v for k, v in flt.items() if not isinstance(v, dict)}
                await c.execute(text(f'INSERT INTO "{self.name}" (doc) VALUES (CAST(:d AS jsonb))'),
                                {"d": _dump(_apply(base, update, inserting=True))})
        return SimpleNamespace(matched_count=len(rows), modified_count=len(rows))

    async def update_one(self, flt, update, upsert=False):
        return await self._update(flt, update, False, upsert)

    async def update_many(self, flt, update):
        return await self._update(flt, update, True)

    async def _delete(self, flt, many):
        async with get_engine().begin() as c:
            rows = await self._rows(flt, c, lock=True)
            pks = [pk for pk, _ in (rows if many else rows[:1])]
            if pks:
                await c.execute(text(f'DELETE FROM "{self.name}" WHERE pk = ANY(:pks)'), {"pks": pks})
        return SimpleNamespace(deleted_count=len(pks))

    async def delete_one(self, flt):
        return await self._delete(flt, False)

    async def delete_many(self, flt):
        return await self._delete(flt, True)


class Database:
    def __init__(self):
        self._colls = {name: Collection(name) for name in COLLECTIONS}

    def __getattr__(self, name):
        try:
            return self._colls[name]
        except KeyError:
            raise AttributeError(name)

    __getitem__ = __getattr__


db = Database()


async def purge_expired():
    async with get_engine().begin() as c:
        await c.execute(text("DELETE FROM requests WHERE doc->>'expires_at' < :now"), {"now": datetime.now(timezone.utc).isoformat()})
        await c.execute(text("DELETE FROM sessions WHERE doc->>'expires_at' < :now"), {"now": datetime.now(timezone.utc).isoformat()})


async def close_db():
    await get_engine().dispose()
