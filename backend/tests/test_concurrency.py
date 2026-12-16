"""Concurrency regression test for Supabase pgbouncer prepared-statement bug."""
import os
import concurrent.futures as cf
import requests
import pytest

BASE = os.environ.get("REACT_APP_BACKEND_URL", "https://tableside-hq--3defsy8x.preview.emergentagent.com").rstrip("/") + "/api"
OWNER_PASS = os.environ.get("OWNER_PASS", "Gonzo_Admin")


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE}/auth/admin/login", json={"password": OWNER_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _get(path, token):
    return requests.get(f"{BASE}{path}", headers={"Authorization": f"Bearer {token}"}, timeout=60)


@pytest.mark.parametrize("path", ["/admin/restaurants", "/auth/me", "/admin/stats"])
def test_burst_parallel_reads(token, path):
    N = 40
    with cf.ThreadPoolExecutor(max_workers=N) as ex:
        results = list(ex.map(lambda _: _get(path, token), range(N)))
    codes = [r.status_code for r in results]
    failures = [(i, r.status_code, r.text[:200]) for i, r in enumerate(results) if r.status_code != 200]
    assert not failures, f"{path} burst had failures: {failures[:3]} codes={codes}"


def test_staff_overview_after_restaurant_login(token):
    # Login as restaurant 000000 and burst /staff/overview
    rests = _get("/admin/restaurants", token).json()
    r0 = next((x for x in rests if x["code"] == "000000"), None)
    assert r0, "restaurant 000000 missing"
    pw = r0.get("password")
    assert pw, f"no password visible for 000000: keys={list(r0.keys())}"
    s = requests.post(f"{BASE}/auth/restaurant/login", json={"restaurant_code": "000000", "password": pw}, timeout=30)
    assert s.status_code == 200, s.text
    rtok = s.json()["token"]
    N = 30
    with cf.ThreadPoolExecutor(max_workers=N) as ex:
        results = list(ex.map(lambda _: _get("/staff/overview", rtok), range(N)))
    failures = [(r.status_code, r.text[:150]) for r in results if r.status_code != 200]
    assert not failures, f"staff/overview failures: {failures[:3]}"


def test_serial_requests_still_200_after_burst(token):
    """After a burst, subsequent serial requests must still return 200 (no stuck pool)."""
    for _ in range(5):
        r = _get("/admin/restaurants", token)
        assert r.status_code == 200, r.text[:300]


def test_concurrent_writes_create_and_delete(token):
    """Create and delete TEST_ restaurants concurrently - expect no 500s."""
    def create(i):
        return requests.post(
            f"{BASE}/admin/restaurants",
            headers={"Authorization": f"Bearer {token}"},
            json={"name": f"TEST_Burst_{i}", "table_count": 2, "categories": [{"name": "Mains", "kind": "food"}]},
            timeout=60,
        )

    N = 8
    created_ids = []
    with cf.ThreadPoolExecutor(max_workers=N) as ex:
        results = list(ex.map(create, range(N)))
    for r in results:
        assert r.status_code == 200, f"create failed: {r.status_code} {r.text[:200]}"
        body = r.json()
        rest = body.get("restaurant", body)
        created_ids.append(rest["id"])

    # Now delete them concurrently (POST /{rid}/delete with restaurant_code)
    # First fetch codes
    rests = _get("/admin/restaurants", token).json()
    code_by_id = {r["id"]: r["code"] for r in rests}

    def delete(rid):
        return requests.post(
            f"{BASE}/admin/restaurants/{rid}/delete",
            headers={"Authorization": f"Bearer {token}"},
            json={"restaurant_code": code_by_id.get(rid, "")},
            timeout=60,
        )

    with cf.ThreadPoolExecutor(max_workers=N) as ex:
        dresults = list(ex.map(delete, created_ids))
    for r in dresults:
        assert r.status_code in (200, 204), f"delete failed: {r.status_code} {r.text[:200]}"

    # Verify serial call still works
    r = _get("/admin/restaurants", token)
    assert r.status_code == 200
