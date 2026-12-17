"""Integration tests use a seeded development database and roll back their writes."""

import unittest
from datetime import date, timedelta
from fastapi.testclient import TestClient
from main import app, db, engine, os
from scheduler import generate, validate


class Scheduling(unittest.TestCase):
    def setUp(self):
        self.m = date(2027, 1, 4)
        self.e = dict(
            id=1,
            active=True,
            availability=[dict(day=0, a=420, b=1320)],
            roles=[1],
            cap=8,
            preferred=8,
            hired=date(2020, 1, 1),
        )
        self.s = dict(id=1, day=0, a=480, b=960, role=1, emp=1)

    def test_constraints(self):
        for change in [dict(role=2), dict(a=360), dict(day=1), dict(b=1000)]:
            self.assertTrue(validate([self.e], [{**self.s, **change}], [], self.m))
        leave = [dict(status="Approved", emp=1, start_date=self.m, end_date=self.m)]
        self.assertTrue(validate([self.e], [self.s], leave, self.m))
        self.assertEqual(
            validate(
                [{**self.e, "cap": 40}], [self.s, {**self.s, "id": 2}], [], self.m
            )[1],
            "Overlapping shifts",
        )

    def test_seniority_and_protection(self):
        junior = {**self.e, "id": 2, "hired": date(2022, 1, 1)}
        team = [junior, self.e]
        result, _ = generate(team, [], [{**self.s, "qty": 1}], [], self.m)
        self.assertEqual(result[0]["emp"], 1)
        result, _ = generate(
            team, [{**self.s, "emp": 2}], [{**self.s, "qty": 3}], [], self.m
        )
        self.assertEqual([s["emp"] for s in result], [2, 1, None])
        self.assertFalse(validate(team, result, [], self.m))


@unittest.skipUnless(os.getenv("APP_ENV") == "development", "development only")
class Workflow(unittest.TestCase):
    def test_publication(self):
        with engine.connect() as conn:
            transaction = conn.begin()
            app.dependency_overrides[db] = lambda: conn
            try:
                manager, employee = TestClient(app), TestClient(app)
                m = date.today() + timedelta(days=700 - date.today().weekday())
                url = "/api/schedules?m=" + str(m)
                for client, name in [(manager, "manager"), (employee, "employee")]:
                    self.assertEqual(client.get(url).status_code, 401)
                    self.assertEqual(
                        client.post(
                            "/api/auth/login",
                            json=dict(
                                email=name + "@shiftflow.test", password="PeachDemo27!"
                            ),
                        ).status_code,
                        200,
                    )

                def read(client):
                    return client.get(url).json()

                self.assertEqual(len(read(employee)["team"]), 1)
                self.assertFalse(read(employee)["history"])
                p = dict(
                    m=str(m),
                    version=0,
                    shifts=[dict(day=0, role=2, emp=4, a=480, b=960)],
                )

                def action(client, name):
                    return client.post("/api/scheduling/" + name, json=p)

                self.assertEqual(action(employee, "publish").status_code, 403)
                self.assertEqual(action(manager, "publish").status_code, 422)
                result = action(manager, "generate").json()
                self.assertTrue(all(s["emp"] for s in result["shifts"]))
                p["shifts"] = result["shifts"]
                self.assertEqual(action(manager, "save").status_code, 200)
                self.assertFalse(read(employee)["shifts"])
                self.assertEqual(action(manager, "publish").status_code, 409)
                p["version"] = 1
                self.assertEqual(action(manager, "publish").status_code, 200)
                live = read(employee)
                self.assertTrue(live["shifts"])
                self.assertTrue(
                    all(s["emp"] == 4 and s["live"] for s in live["shifts"])
                )
                self.assertIn(str(m), live["notes"][0]["message"])
                p.update(version=2, shifts=[])
                self.assertEqual(action(manager, "save").status_code, 200)
                self.assertEqual(live["shifts"], read(employee)["shifts"])
                self.assertEqual(
                    employee.post(
                        "/api/time-off", json=dict(start_date=str(m), end_date=str(m))
                    ).status_code,
                    200,
                )
                req = read(manager)["requests"][0]
                self.assertEqual(
                    manager.post(
                        "/api/time-off/" + str(req["id"]) + "?status=Approved"
                    ).status_code,
                    409,
                )
            finally:
                app.dependency_overrides.clear()
                transaction.rollback()
