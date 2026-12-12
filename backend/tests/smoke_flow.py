"""End-to-end smoke test against a running backend. Usage: BASE=http://host/api OWNER_USER=.. OWNER_PASS=.. python tests/smoke_flow.py"""
import os
import requests

B = os.environ["BASE"]
ok = True


def check(label, cond, extra=""):
    global ok
    ok = ok and bool(cond)
    print(("PASS " if cond else "FAIL ") + label, extra if not cond else "")


def call(method, path, token=None, **kw):
    h = {"Authorization": f"Bearer {token}"} if token else {}
    return requests.request(method, B + path, headers=h, timeout=60, **kw)


r = call("post", "/auth/admin/login", json={"username": os.environ["OWNER_USER"], "password": "definitely-wrong"})
check("owner wrong password refused", r.status_code == 401, r.text)
r = call("post", "/auth/admin/login", json={"username": os.environ["OWNER_USER"], "password": os.environ["OWNER_PASS"]})
check("owner login", r.status_code == 200, r.text)
A = r.json()["token"]
check("owner me", call("get", "/auth/me", A).json().get("role") == "admin")
check("owner credentials visible", call("get", "/admin/credentials", A).json().get("password") == os.environ["OWNER_PASS"])

r = call("post", "/admin/restaurants", A, json={"name": "TEST_Smoke Bistro", "table_count": 4,
                                                 "categories": [{"name": "Mains", "kind": "food"}, {"name": "Drinks", "kind": "drink"}]})
check("create restaurant", r.status_code == 200, r.text)
created = r.json()
rest = created.get("restaurant", created)
rid, code = rest["id"], rest["code"]
password = created.get("password") or rest.get("password")
check("restaurant listed", any(x["id"] == rid for x in call("get", "/admin/restaurants", A).json()))
check("stats", call("get", "/admin/stats", A).status_code == 200)

menu = call("get", f"/admin/restaurants/{rid}/menu", A).json()
cats = menu["categories"]
check("categories created", len(cats) == 2, str(menu)[:200])
r = call("post", f"/admin/restaurants/{rid}/items", A, json={"category_id": cats[0]["id"], "name": "Burger", "price": 12.5})
check("create item", r.status_code == 200, r.text)
iid = r.json()["id"]
r = call("post", f"/admin/restaurants/{rid}/items", A, json={"category_id": cats[1]["id"], "name": "Water", "price": 0})
check("create free item", r.status_code == 200, r.text)
r = call("put", f"/admin/items/{iid}", A, json={"category_id": cats[0]["id"], "name": "Big Burger", "price": 14})
check("update item", r.status_code == 200 and r.json()["name"] == "Big Burger", r.text)
setup = call("get", f"/admin/restaurants/{rid}/setup", A).json()
check("tables created", len(setup.get("tables", [])) == 4, str(setup)[:200])
r = call("post", f"/admin/restaurants/{rid}/tables", A, json={"numbers": ["5", "6"]})
check("add tables", r.status_code == 200, r.text)

r = call("put", f"/admin/restaurants/{rid}/credentials", A, json={"code": "654321", "password": "smoke-pass-1234"})
check("change restaurant credentials", r.status_code == 200, r.text)
code, password = "654321", "smoke-pass-1234"
r = call("get", f"/admin/restaurants/{rid}/code-available", A, params={"code": "654321"})
check("code-available endpoint", r.status_code == 200, r.text)

check("restaurant wrong password refused", call("post", "/auth/restaurant/login", json={"restaurant_code": code, "password": "wrong-wrong-wrong"}).status_code == 401)
r = call("post", "/auth/restaurant/login", json={"restaurant_code": code, "password": password})
check("restaurant login", r.status_code == 200, r.text)
S = r.json()["token"]
check("restaurant me", call("get", "/auth/me", S).json().get("role") == "restaurant")
check("restaurant token blocked from owner API", call("get", "/admin/restaurants", S).status_code == 403)
check("no token blocked", call("get", "/admin/restaurants").status_code == 401)

ov = call("get", "/staff/overview", S)
check("dashboard overview", ov.status_code == 200, ov.text[:200])
tables = ov.json()["tables"]
check("overview has 6 tables", len(tables) == 6)
t1, t2 = tables[0]["id"], tables[1]["id"]
r = call("post", "/staff/waiters", S, json={"name": "Ana", "table_ids": [t1, t2]})
check("create waiter", r.status_code == 200, r.text)
r2 = call("post", "/staff/waiters", S, json={"name": "Ben", "table_ids": [t2]})
check("second waiter takes table", r2.status_code == 200, r2.text)
waiters = {w["name"]: w for w in call("get", "/staff/overview", S).json()["waiters"]}
check("table moved between waiters", waiters["Ana"]["table_ids"] == [t1] and waiters["Ben"]["table_ids"] == [t2], str(waiters))

r = call("post", "/staff/requests", S, params={"table_id": t1}, json={"type": "order", "items": [{"item_id": iid, "quantity": 2}], "table_id": t1})
check("place order", r.status_code == 200, r.text[:300])
if r.status_code == 200:
    req = r.json()
    r = call("patch", f"/staff/requests/{req['id']}", S, json={"status": "accepted"})
    check("accept order", r.status_code == 200 and r.json()["status"] == "accepted", r.text[:200])
    r = call("patch", f"/staff/requests/{req['id']}", S, json={"status": "completed"})
    check("complete order", r.status_code == 200, r.text[:200])
    check("requests list", call("get", "/staff/requests", S).status_code == 200)
    hist = call("get", "/staff/history", S)
    check("history has the order", hist.status_code == 200 and any(h["id"] == req["id"] for h in hist.json()), hist.text[:200])
r = call("patch", f"/staff/items/{iid}", S, json={"sold_out": True})
check("mark sold out", r.status_code == 200, r.text)
check("all available", call("post", "/staff/items/all-available", S).status_code == 200)
check("verify code", call("post", "/staff/verify-code", S, json={"restaurant_code": code}).status_code == 200)

r = call("put", f"/admin/restaurants/{rid}", A, json={"status": "inactive"})
check("set inactive", r.status_code == 200, r.text)
check("inactive restaurant cannot log in", call("post", "/auth/restaurant/login", json={"restaurant_code": code, "password": password}).status_code in (401, 403))
r = call("post", f"/admin/restaurants/{rid}/delete", A, json={"restaurant_code": code})
check("delete restaurant", r.status_code == 200, r.text)
check("restaurant gone", not any(x["id"] == rid for x in call("get", "/admin/restaurants", A).json()))
print("ALL PASSED" if ok else "SOME FAILED")
