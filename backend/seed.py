from main import engine, text, rows, digest, os, date, timedelta
from zoneinfo import ZoneInfo
from datetime import datetime

assert os.getenv("APP_ENV") == "development"
today = datetime.now(ZoneInfo("America/New_York")).date()
m = today - timedelta(days=today.weekday())
with engine.begin() as c:
    if rows(c, "select id from employees limit 1"):
        raise SystemExit()
    for name in ["Manager", "Line Cook", "Server"]:
        c.execute(text("insert into roles(name) values(:n)"), dict(n=name))
    names = "Maya Brooks,Daniel Kim,Olivia Reed,Marcus Johnson,Sofia Rivera,Ethan Chen,Jamie Wilson,Leo Martin,Ava Thompson,Noah Davis,Chloe Parker,Isaiah Brown,Amelia Scott,Lucas Green,Mia Campbell,Elijah King".split(
        ","
    )
    for i, n in enumerate(names, 1):
        role = 1 if i <= 3 else 2 if i <= 8 else 3
        email = (
            "manager" if i == 1 else "employee" if i == 4 else n.split()[0].lower()
        ) + "@shiftflow.test"
        c.execute(
            text(
                "insert into employees(name,email,password,manager,hired,kind,cap,preferred) values(:n,:email,:pw,:mgr,:h,:k,40,:p)"
            ),
            dict(
                n=n,
                email=email,
                pw=digest("PeachDemo27!"),
                mgr=i == 1,
                h=m - timedelta(days=1300 - i * 67),
                k="Part time" if i % 4 == 0 else "Full time",
                p=24 if i % 4 == 0 else 36,
            ),
        )
        c.execute(text("insert into qualifications values(:i,:r,0)"), dict(i=i, r=role))
        for d in range(7):
            if (i, d) not in [(3, 0), (6, 2), (10, 3), (15, 6)]:
                c.execute(
                    text("insert into availability values(:i,:d,420,1380)"),
                    dict(i=i, d=d),
                )
    c.execute(
        text(
            "insert into requests(emp,start_date,end_date,reason,status) values(5,:m,:m,'Appointment','Approved'),(4,:f,:f,'Family event','Pending'),(12,:s,:s,'Travel','Pending')"
        ),
        dict(
            m=m + timedelta(days=3), f=m + timedelta(days=11), s=m + timedelta(days=13)
        ),
    )
    for offset in [-7, 0]:
        week = m + timedelta(days=offset)
        c.execute(text("insert into weeks values(:w,1,1)"), dict(w=week))
        for d in range(7):
            for role, ids in enumerate(
                [
                    [[1, 2], [1, 3], [2, 3], [1, 2], [1, 3], [2, 3], [1, 2]],
                    [
                        [4, 5, 6],
                        [5, 7, 8],
                        [4, 7, 8],
                        [4, 6, 8],
                        [5, 6, 7, 8],
                        [4, 5, 6, 7],
                        [4, 5, 7, 8],
                    ],
                    [
                        [9, 10, 11, 12],
                        [11, 13, 14, 16],
                        [9, 10, 12, 15],
                        [11, 12, 13, 14],
                        [9, 10, 11, 14, 15, 16],
                        [9, 10, 12, 13, 15, 16],
                        [9, 10, 11, 12, 13, 14],
                    ],
                ],
                1,
            ):
                for j, e in enumerate(ids[d]):
                    a = 480 if j % 2 == 0 else 840
                    if not offset:
                        c.execute(
                            text(
                                "insert into needs(day,role,a,b,qty) values(:d,:r,:a,:b,1) on conflict(day,dated,role,a,b) do update set qty=needs.qty+1"
                            ),
                            dict(d=d, r=role, a=a, b=a + 480),
                        )
                    for live in [True, False]:
                        emp = (
                            None
                            if not offset
                            and not live
                            and (d, e) in [(4, 7), (5, 13), (6, 2)]
                            else e
                        )
                        c.execute(
                            text(
                                "insert into shifts(monday,day,role,emp,a,b,live) values(:w,:d,:r,:e,:a,:b,:l)"
                            ),
                            dict(w=week, d=d, r=role, e=emp, a=a, b=a + 480, l=live),
                        )
    c.execute(text("update weeks set version=2 where monday=:m"), dict(m=m))
    c.execute(
        text(
            "insert into notes(emp,message) select id,'Your weekly schedule is available.' from employees"
        )
    )
