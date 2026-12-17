import hashlib, secrets, os, json
from datetime import date, timedelta
from fastapi import FastAPI, Depends, HTTPException, Cookie, Response, Header
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from scheduler import validate, generate, slots

app = FastAPI(title="ShiftFlow")
engine = create_engine(os.environ["DATABASE_URL"])


def rows(c, sql, **kwargs):
    return [dict(r) for r in c.execute(text(sql), kwargs).mappings()]


def check(ok, msg="Manager access required", code=403):
    if not ok:
        raise HTTPException(code, msg)


def digest(p, salt=None):
    salt = salt or secrets.token_hex(16)
    return (
        salt
        + "."
        + hashlib.scrypt(
            p.encode(), salt=salt.encode(), n=32768, r=8, p=1, maxmem=67108864
        ).hex()
    )


def token(value):
    return hashlib.sha256(value.encode()).hexdigest()


def db(x_shiftflow: str = Header()):
    with engine.begin() as c:
        try:
            yield c
        except IntegrityError:
            raise HTTPException(409, "Duplicate or invalid record")


def auth(c=Depends(db), session: str = Cookie("")):
    found = rows(
        c,
        "select e.id,name,manager from employees e join sessions s on e.id=s.emp where active and token=:t and expires>now()",
        t=token(session),
    )
    check(found, "Sign in to continue", 401)
    return found[0]


def audit(c, u, action, old, new):
    c.execute(
        text(
            "insert into audit(actor,action,before_data,after_data) values(:id,:action,:old,:new)"
        ),
        dict(
            id=u["id"],
            action=action,
            old=json.dumps(old, default=str),
            new=json.dumps(new, default=str),
        ),
    )


class Login(BaseModel):
    email: str
    password: str


@app.post("/api/auth/login")
def login(data: Login, response: Response, c=Depends(db)):
    found = rows(
        c, "select * from employees where email=:e and active", e=data.email.lower()
    )
    check(
        found
        and secrets.compare_digest(
            found[0]["password"],
            digest(data.password, found[0]["password"].split(".")[0]),
        ),
        "Invalid email or password",
        401,
    )
    key = secrets.token_urlsafe(32)
    c.execute(
        text("insert into sessions values(:t,:id,now()+interval '12 hours')"),
        dict(t=token(key), id=found[0]["id"]),
    )
    response.set_cookie(
        "session",
        key,
        httponly=True,
        samesite="strict",
        secure=os.getenv("APP_ENV") != "development",
        max_age=43200,
    )
    return True


@app.post("/api/auth/logout")
def logout(response: Response, session: str = Cookie(""), c=Depends(db)):
    c.execute(text("delete from sessions where token=:t"), dict(t=token(session)))
    response.delete_cookie("session")


def people(c, emp=None):
    team = rows(
        c,
        "select id,name,email,manager,hired,kind,cap,preferred,active from employees "
        + ("where id=:e " if emp else "")
        + "order by id",
        e=emp,
    )
    for e in team:
        e["roles"] = [
            r["role"]
            for r in rows(
                c,
                "select role from qualifications where emp=:id order by rank",
                id=e["id"],
            )
        ]
        e["availability"] = rows(
            c, "select day,a,b from availability where emp=:id order by day", id=e["id"]
        )
    return team


def state(c, u, m):
    check(m.weekday() == 0, "Select a Monday", 422)
    admin = u["manager"]
    emp = None if admin else u["id"]
    team = people(c, emp)
    week = (
        rows(c, "select * from weeks where monday=:m", m=m)
        or [dict(version=0, published=None)]
    )[0]
    shifts = rows(
        c,
        "select * from shifts where monday=:m and live=:live "
        + ("" if admin else "and emp=:emp ")
        + "order by a,id",
        m=m,
        live=not admin,
        emp=emp,
    )
    requests = rows(
        c,
        "select * from requests "
        + ("" if admin else "where emp=:emp ")
        + "order by id desc",
        emp=emp,
    )
    needs = []
    if admin:
        rules = rows(
            c,
            "select * from needs where dated is null or dated between :m and :last order by dated nulls first",
            m=m,
            last=m + timedelta(days=6),
        )
        needs = list({(r["day"], r["role"], r["a"], r["b"]): r for r in rules}.values())
    return dict(
        user=u,
        team=team,
        roles=rows(c, "select * from roles order by id"),
        requests=requests,
        needs=needs,
        shifts=shifts,
        week=week if admin else dict(published=week["published"]),
        errors=validate(team, shifts, requests, m) if admin else {},
        notes=rows(
            c, "select * from notes where emp=:e order by id desc limit 50", e=u["id"]
        ),
        history=rows(
            c,
            "select a.*,e.name from audit a join employees e on e.id=a.actor order by a.id desc limit 60",
        )
        if admin
        else [],
    )


@app.get("/api/schedules")
def read(m: date, c=Depends(db), u=Depends(auth)):
    return state(c, u, m)


class Period(BaseModel):
    day: int = Field(ge=0, le=6)
    a: int = Field(ge=0)
    b: int = Field(le=1440)

    @model_validator(mode="after")
    def valid(self):
        if self.a >= self.b:
            raise ValueError("End must follow start")
        return self


class Shift(Period):
    role: int
    emp: int | None = None


class Plan(BaseModel):
    m: date
    version: int
    shifts: list[Shift] = Field(max_length=350)
    seniority: bool = True


@app.post("/api/scheduling/{action}")
def plan(action: str, p: Plan, c=Depends(db), u=Depends(auth)):
    check(u["manager"])
    check(action in ["save", "publish", "generate", "validate"], "Unknown action", 404)
    c.execute(
        text("insert into weeks(monday) values(:m) on conflict do nothing"), dict(m=p.m)
    )
    rows(c, "select * from weeks where monday=:m for update", m=p.m)
    d = state(c, u, p.m)
    check(
        d["week"]["version"] == p.version,
        "Week has changed. Reload before saving.",
        409,
    )
    shifts = [dict(s.model_dump(), id=i + 1) for i, s in enumerate(p.shifts)]
    check(
        all(
            s["role"] in [r["id"] for r in d["roles"]]
            and (s["emp"] is None or s["emp"] in [e["id"] for e in d["team"]])
            for s in shifts
        ),
        "Unknown employee or role",
        422,
    )
    errors = validate(d["team"], shifts, d["requests"], p.m)
    if action == "validate":
        return errors
    check(not errors, next(iter(errors.values()), ""), 422)
    if action == "generate":
        try:
            result, runtime = generate(
                d["team"], shifts, d["needs"], d["requests"], p.m, p.seniority
            )
        except ValueError as exc:
            raise HTTPException(422, str(exc))
        return dict(shifts=result, runtime=runtime)
    publish = action == "publish"
    if publish:
        check(
            not slots(shifts, d["needs"]),
            "Fill open shifts and staffing gaps before publishing.",
            422,
        )
    c.execute(
        text("delete from shifts where monday=:m and (not live or :pub)"),
        dict(m=p.m, pub=publish),
    )
    for live in [False, True] if publish else [False]:
        if shifts:
            c.execute(
                text(
                    "insert into shifts(monday,live,day,a,b,emp,role) values(:m,:live,:day,:a,:b,:emp,:role)"
                ),
                [dict(s, m=p.m, live=live) for s in shifts],
            )
    c.execute(
        text(
            "update weeks set version=version+1,published=case when :pub then version+1 else published end where monday=:m"
        ),
        dict(pub=publish, m=p.m),
    )
    if publish:
        c.execute(
            text(
                "insert into notes(emp,message) select id,:msg from employees where active"
            ),
            dict(msg=f"Schedule published for week of {p.m}. Review your shifts."),
        )
    audit(
        c,
        u,
        ("Published " if publish else "Saved draft ") + str(p.m),
        d["shifts"],
        shifts,
    )
    return True


class Availability(BaseModel):
    preferred: int = Field(ge=0, le=80)
    availability: list[Period]


class Employee(Availability):
    id: int | None = None
    name: str = Field(min_length=1)
    email: str = Field(pattern=r"^\S+@\S+\.\S+$")
    hired: date
    kind: str
    roles: list[int] = Field(min_length=1)
    cap: int = Field(ge=1, le=80)
    active: bool = True
    password: str = ""


@app.post("/api/employees")
def employee(p: Employee, c=Depends(db), u=Depends(auth)):
    check(u["manager"])
    data = p.model_dump(exclude={"password"})
    data["email"] = p.email.lower()
    old = people(c, p.id) if p.id else []
    if p.id:
        check(old and (p.id != u["id"] or p.active), "Invalid account change", 422)
        c.execute(
            text(
                "update employees set name=:name,email=:email,hired=:hired,kind=:kind,cap=:cap,active=:active,preferred=:preferred where id=:id"
            ),
            data,
        )
        c.execute(text("delete from qualifications where emp=:id"), data)
        if not p.active:
            c.execute(text("delete from sessions where emp=:id"), data)
    else:
        check(len(p.password) >= 10, "Use at least 10 characters", 422)
        data["id"] = rows(
            c,
            "insert into employees(name,email,hired,kind,cap,preferred,password,active) values(:name,:email,:hired,:kind,:cap,:preferred,:pw,:active) returning id",
            **data,
            pw=digest(p.password),
        )[0]["id"]
    for i, role in enumerate(p.roles):
        c.execute(
            text("insert into qualifications values(:id,:r,:i)"),
            dict(id=data["id"], r=role, i=i),
        )
    save_hours(c, data["id"], p)
    audit(c, u, "Updated employee", old, data)


def save_hours(c, e, p):
    c.execute(
        text("update employees set preferred=:p where id=:e"), dict(e=e, p=p.preferred)
    )
    c.execute(text("delete from availability where emp=:e"), dict(e=e))
    for r in p.availability:
        c.execute(
            text("insert into availability values(:e,:day,:a,:b)"),
            dict(e=e, **r.model_dump()),
        )


@app.post("/api/availability")
def availability(p: Availability, c=Depends(db), u=Depends(auth)):
    old = people(c, u["id"])
    save_hours(c, u["id"], p)
    audit(c, u, "Updated availability", old, p.model_dump())


@app.post("/api/roles")
def role(name: str, c=Depends(db), u=Depends(auth)):
    check(u["manager"] and name.strip())
    c.execute(text("insert into roles(name) values(:name)"), dict(name=name.strip()))
    audit(c, u, "Created position", None, name)


class Need(Period):
    role: int
    qty: int = Field(ge=0, le=25)
    dated: date | None = None


@app.post("/api/staffing-requirements")
def need(p: Need, c=Depends(db), u=Depends(auth)):
    check(u["manager"])
    check(not p.dated or p.dated.weekday() == p.day, "Day mismatch", 422)
    old = rows(
        c,
        "select * from needs where day=:day and role=:role and a=:a and b=:b and dated is not distinct from cast(:dated as date)",
        **p.model_dump(),
    )
    c.execute(
        text(
            "insert into needs(day,dated,role,a,b,qty) values(:day,:dated,:role,:a,:b,:qty) on conflict(day,dated,role,a,b) do update set qty=:qty"
        ),
        p.model_dump(),
    )
    audit(c, u, "Updated staffing", old, p.model_dump())


class Leave(BaseModel):
    start_date: date
    end_date: date
    reason: str = ""


@app.post("/api/time-off")
def leave(p: Leave, c=Depends(db), u=Depends(auth)):
    check(p.start_date <= p.end_date, "Check dates", 422)
    c.execute(
        text(
            "insert into requests(emp,start_date,end_date,reason) values(:e,:start_date,:end_date,:reason)"
        ),
        dict(e=u["id"], **p.model_dump()),
    )
    audit(c, u, "Requested time off", None, p.model_dump())


@app.get("/api/time-off/{id}")
def impact(id: int, c=Depends(db), u=Depends(auth)):
    check(u["manager"])
    return rows(
        c,
        "select s.* from shifts s join requests r on r.emp=s.emp where r.id=:id and s.monday+s.day between r.start_date and r.end_date",
        id=id,
    )


@app.post("/api/time-off/{id}")
def decide(id: int, status: str, c=Depends(db), u=Depends(auth)):
    old = rows(
        c, "select * from requests where id=:id and status='Pending' for update", id=id
    )
    check(
        old
        and (
            (u["manager"] and status in ["Approved", "Rejected"])
            or (old[0]["emp"] == u["id"] and status == "Cancelled")
        )
    )
    if status == "Approved":
        check(
            not any(s["live"] for s in impact(id, c, u)),
            "Reassign and republish conflicting shifts first",
            409,
        )
    c.execute(text("update requests set status=:s where id=:id"), dict(id=id, s=status))
    c.execute(
        text("insert into notes(emp,message) values(:e,:msg)"),
        dict(e=old[0]["emp"], msg=f"Time off from {old[0]['start_date']} · {status}"),
    )
    audit(c, u, "Time off " + status, old, status)
