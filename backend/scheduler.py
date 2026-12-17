from collections import Counter, defaultdict
from datetime import timedelta
from ortools.sat.python import cp_model


def overlap(x, y):
    return x["day"] == y["day"] and x["a"] < y["b"] and y["a"] < x["b"]


def reason(e, s, leave, monday):
    if not e or not e["active"]:
        return "Inactive employee"
    if s["role"] not in e["roles"]:
        return "Position not eligible"
    if not any(
        r["day"] == s["day"] and r["a"] <= s["a"] and r["b"] >= s["b"]
        for r in e["availability"]
    ):
        return "Outside availability"
    if any(
        r["emp"] == e["id"]
        and r["status"] == "Approved"
        and r["start_date"] <= monday + timedelta(days=s["day"]) <= r["end_date"]
        for r in leave
    ):
        return "Approved time off"


def validate(team, shifts, leave, monday):
    errors = {}
    for e in team:
        mine = [s for s in shifts if s["emp"] == e["id"]]
        over = sum(s["b"] - s["a"] for s in mine) > 60 * e["cap"]
        for s in mine:
            issue = reason(e, s, leave, monday) or (
                "Weekly limit exceeded"
                if over
                else "Overlapping shifts"
                if any(t is not s and overlap(t, s) for t in mine)
                else None
            )
            if issue:
                errors[s["id"]] = issue
    return errors


def slots(shifts, needs):
    # Requirements are whole shifts. Exact matches count once.
    pending = [s for s in shifts if not s["emp"]]
    counts = Counter((s["day"], s["role"], s["a"], s["b"]) for s in shifts)
    for n in needs:
        key = n["day"], n["role"], n["a"], n["b"]
        for _ in range(n["qty"] - counts[key]):
            pending.append(dict(zip(("day", "role", "a", "b"), key), emp=None))
    return pending


def generate(team, shifts, needs, leave, monday, seniority=True):
    pending = slots(shifts, needs)
    model = cp_model.CpModel()
    choices = defaultdict(list)
    costs = []
    for rank, e in enumerate(sorted(team, key=lambda e: e["hired"])):
        fixed = [s for s in shifts if s["emp"] == e["id"]]
        minutes = sum(s["b"] - s["a"] for s in fixed)
        possible = []
        for i, s in enumerate(pending):
            if reason(e, s, leave, monday) or any(overlap(s, t) for t in fixed):
                continue
            v = model.new_bool_var(f"{rank}_{i}")
            for t, w in possible:
                if overlap(s, t):
                    model.add(v + w <= 1)
            possible.append((s, v))
            minutes += v * (s["b"] - s["a"])
            choices[i].append((v, e["id"]))
            if seniority:
                costs.append(rank * v)
        model.add(minutes <= 60 * e["cap"])
        deviation = model.new_int_var(0, 4800, "distance")
        model.add_abs_equality(deviation, minutes - e["preferred"] * 60)
        costs.append(deviation * (1000 // e["cap"]))
    for vs in choices.values():
        model.add_at_most_one([v for v, _ in vs])
    weight = 1 + len(team) * (4800000 + len(pending))
    model.maximize(
        weight * sum(v for vs in choices.values() for v, _ in vs) - sum(costs)
    )
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    solver.parameters.num_search_workers = 4
    if solver.solve(model) not in (cp_model.FEASIBLE, cp_model.OPTIMAL):
        raise ValueError("No solution returned. Check existing assignments or retry.")
    result = [s for s in shifts if s["emp"]]
    for i, s in enumerate(pending):
        emp = next((eid for v, eid in choices[i] if solver.value(v)), None)
        result.append({**s, "emp": emp})
    return result, round(solver.wall_time, 3)
