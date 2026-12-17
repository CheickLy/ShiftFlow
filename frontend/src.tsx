import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useLocation, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  LayoutDashboard,
  Users,
  Inbox,
  Clock3,
  SlidersHorizontal,
  History,
  Bell,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  PanelLeft,
  LogOut,
  Sparkles,
  Send,
  Printer,
  Search,
  X,
  Store,
  AlertCircle,
  Save,
  Check,
  CalendarCheck,
  ArrowUpRight,
  UserRound,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
type Shift = {
  day: number;
  a: number;
  b: number;
  emp: number | null;
  role: number;
  id?: number;
};
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const add = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const iso = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const today = new Date(),
  monday = add(today, -((today.getDay() + 6) % 7));
const fmt = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
const time = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
const mins = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
const label = (n: number) =>
  (Math.floor(n / 60) % 12 || 12) +
  (n % 60 ? ":" + time(n).slice(3) : "") +
  (n >= 720 ? "pm" : "am");
const hours = (s: Shift[]) =>
  Math.round(s.reduce((n, x) => n + x.b - x.a, 0) / 6) / 10;
const matches = (s: Shift, r: Shift) =>
  s.day === r.day && s.a === r.a && s.b === r.b && s.role === r.role;
const avatar = (e: any) => (
  <i className={"avatar av" + (e.id % 6)}>
    {e.name
      .split(" ")
      .map((s: string) => s[0])
      .slice(0, 2)}
  </i>
);
async function api(path: string, body?: any) {
  const r = await fetch("/api/" + path, {
    headers: { "Content-Type": "application/json", "X-ShiftFlow": "1" },
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw Error(
      r.status === 401
        ? "Sign in to continue"
        : typeof data.detail === "string"
          ? data.detail
          : data.detail?.[0]?.msg || "Check your entries",
    );
  return data;
}
function App() {
  const nav = useNavigate(),
    page = useLocation().pathname.slice(1) || "schedule";
  const [base, resetBase] = useState<Shift[] | null>(null);
  const [data, D] = useState<any>(),
    [week, W] = useState(monday),
    [list, L] = useState<Shift[]>([]),
    [dialog, M] = useState(""),
    [form, F] = useState<any>({}),
    [err, E] = useState(""),
    [busy, B] = useState(false),
    [dirty, U] = useState(false),
    [runtime, T] = useState<number | null>(null),
    [small, S] = useState(false),
    [filter, R] = useState(0),
    [q, Q] = useState(""),
    [day, Y] = useState(-1),
    [msg, N] = useState(""),
    [seniority, H] = useState(true);
  const date = (i: number) => add(week, i),
    m = iso(week);
  async function run(fn: () => Promise<any>) {
    E("");
    B(true);
    try {
      await fn();
    } catch (e: any) {
      if (e.message === "Sign in to continue") {
        D(null);
        E(data === undefined ? "" : "Please check your sign-in details.");
      } else E(e.message);
    } finally {
      B(false);
    }
  }
  async function reload() {
    const d = await api("schedules?m=" + m);
    D(d);
    resetBase(null);
    L(d.shifts);
    M("");
    U(false);
    T(null);
  }
  useEffect(() => {
    run(reload);
  }, [m]);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => N(""), 3200);
    return () => clearTimeout(id);
  }, [msg]);
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    if (dirty) window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const brand = (
    <div className="brand">
      <b>
        <span />
        <span />
        <span />
      </b>
      ShiftFlow
    </div>
  );
  const error = err && (
    <div role="alert" className="error">
      {err}
      <button onClick={() => E("")}>
        <X />
      </button>
    </div>
  );
  if (data === undefined) return <main>{error || "Loading schedule…"}</main>;
  if (!data)
    return (
      <div className="login">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const b = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api("auth/login", b);
              await reload();
            });
          }}
        >
          {brand}
          <h1>Welcome back</h1>
          <p>Sign in to Georgia Peach</p>
          {error}
          <label>
            Email
            <input
              type="email"
              name="email"
              required
              defaultValue="manager@shiftflow.test"
            />
          </label>
          <label>
            Password
            <input type="password" name="password" required />
          </label>
          <button className="primary" disabled={busy}>
            Sign in
          </button>
        </form>
      </div>
    );
  const { team, roles, user, requests, needs, notes, history } = data,
    admin = user.manager,
    me = team.find((e) => e.id === user.id);
  const role = (id: number) => roles.find((r) => r.id === id)?.name;
  const person = (id: number) => team.find((e) => e.id === id);
  const pending = requests.filter((r) => r.status === "Pending").length;
  const assigned = list.filter((s) => s.emp),
    open = list.filter((s) => !s.emp);
  const filled = (r: Shift) => assigned.filter((s) => matches(s, r)).length;
  const count = (n: number) =>
    needs
      .filter((r) => n < 0 || r.day === n)
      .reduce(
        ([a, b], r) => [a + Math.min(r.qty, filled(r)), b + r.qty],
        [0, 0],
      );
  const [covered, total] = count(-1);
  const coverage = total ? Math.round((covered / total) * 100) + "%" : "—";
  const status = dirty
    ? "Unsaved"
    : data.week.published != null &&
        (!admin || data.week.version === data.week.published)
      ? "Published"
      : "Draft";
  function modal(title: string, obj: any = {}) {
    E("");
    F(obj);
    M(title);
  }
  const field = (key: string, value: any) => F({ ...form, [key]: value });
  function change(newList: Shift[]) {
    resetBase(null);
    L(newList);
    U(true);
    M("");
    T(null);
  }
  function discard() {
    return !dirty || confirm("Discard unsaved schedule changes?");
  }
  function jump(w: Date) {
    if (discard()) {
      if (iso(w) === m) run(reload);
      else W(w);
    }
  }
  function post(path: string, body: any) {
    if (discard())
      run(async () => {
        await api(path, body);
        await reload();
        N("Changes saved");
      });
  }
  const payload = (shifts = list) => ({
    m,
    version: data.week.version,
    shifts,
    seniority,
  });
  function plan(action: string) {
    run(async () => {
      const result = await api(
        "scheduling/" + action,
        payload(action === "generate" && base ? base : list),
      );
      if (action === "generate") {
        change(result.shifts);
        resetBase(base || list);
        T(result.runtime);
        return;
      }
      await reload();
      N(action === "save" ? "Draft saved" : "Schedule published");
    });
  }
  function edit(s: Shift, index = -1) {
    modal(index < 0 ? "Add shift" : "Edit shift", { ...s, index });
  }
  function update(next: Shift[]) {
    run(async () => {
      const issues = await api("scheduling/validate", payload(next));
      if (
        Object.keys(issues).length >=
        Math.max(1, Object.keys(data.errors).length)
      )
        throw Error(String(Object.values(issues)[0]));
      change(next);
    });
  }
  const links: any[] = admin
    ? [
        ["dashboard", "Dashboard", LayoutDashboard],
        ["schedule", "Schedule", CalendarDays],
        ["team", "Team", Users],
        ["requests", "Requests", Inbox],
        ["staffing", "Staffing", SlidersHorizontal],
        ["activity", "Activity log", History],
      ]
    : [
        ["schedule", "My schedule", CalendarDays],
        ["availability", "Availability", Clock3],
        ["requests", "My requests", Inbox],
        ["profile", "My profile", UserRound],
      ];
  const current = links.find((l) => l[0] === page)?.[0] || "schedule";
  const title = links.find((l) => l[0] === current)[1];
  const weekNav = (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="arrows">
        <button aria-label="Previous week" onClick={() => jump(add(week, -7))}>
          <ChevronLeft />
        </button>
        <button aria-label="Next week" onClick={() => jump(add(week, 7))}>
          <ChevronRight />
        </button>
      </div>
      <strong className="date">
        {fmt(week)} –{" "}
        {week.getMonth() === date(6).getMonth()
          ? date(6).getDate()
          : fmt(date(6))}
        , {date(6).getFullYear()}
      </strong>
      <button
        onClick={() => {
          jump(monday);
          if (day >= 0) Y((today.getDay() + 6) % 7);
        }}
      >
        Today
      </button>
    </div>
  );
  const visible = team.filter(
    (e) =>
      (e.active ||
        assigned.some((s) => s.emp === e.id) ||
        current === "team") &&
      (!filter || e.roles.includes(filter)) &&
      e.name.toLowerCase().includes(q.toLowerCase()),
  );
  const positions = (
    <select
      aria-label="Filter positions"
      value={filter}
      onChange={(e) => R(+e.target.value)}
    >
      <option value={0}>All positions</option>
      {roles.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </select>
  );
  const search = (
    <div className="search">
      <Search />
      <input
        placeholder="Search team"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
    </div>
  );
  const indexes = days.map((_, i) => i).filter((i) => day < 0 || i === day);
  const range = (s: Shift) => label(s.a) + " – " + label(s.b);
  function cell(emp: number | null, d: number) {
    const shifts = list.filter(
      (s) => s.emp === emp && s.day === d && (!filter || s.role === filter),
    );
    const off =
      emp &&
      requests.some(
        (r) =>
          r.emp === emp &&
          r.status === "Approved" &&
          r.start_date <= iso(date(d)) &&
          r.end_date >= iso(date(d)),
      );
    const away = emp && !person(emp).availability.some((r) => r.day === d);
    const create = () =>
      edit({
        emp,
        day: d,
        role: filter || person(emp!)?.roles[0] || roles[0].id,
        a: 480,
        b: 960,
      });
    return (
      <td
        key={d}
        className={off || away ? "away" : ""}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (!admin) return;
          e.preventDefault();
          const k = e.dataTransfer.getData("shift");
          if (k)
            update(list.map((s, i) => (i === +k ? { ...s, day: d, emp } : s)));
        }}
      >
        {shifts.map((s) => (
          <button
            key={list.indexOf(s)}
            draggable={admin}
            onDragStart={(e) =>
              e.dataTransfer.setData("shift", String(list.indexOf(s)))
            }
            onClick={() =>
              admin ? edit(s, list.indexOf(s)) : modal("Shift details", s)
            }
            className={"blockshift " + (emp ? "r" + s.role : "vacant")}
          >
            <b>{range(s)}</b>
            <span>
              {!emp && <AlertCircle />}
              {role(s.role)}
            </span>
            {s.id && data.errors[s.id] && <em>{data.errors[s.id]}</em>}
          </button>
        ))}
        {!shifts.length &&
          (off || away ? (
            <small>{off ? "Time off" : "Unavailable"}</small>
          ) : (
            admin && (
              <button
                className="empty"
                aria-label={"Add " + days[d] + " shift"}
                onClick={create}
              >
                <Plus />
              </button>
            )
          ))}
      </td>
    );
  }
  const calendar = (
    <div className="sheet">
      <table style={{ minWidth: day < 0 ? 935 : 350 }}>
        <thead>
          <tr>
            <th>{admin ? search : "Employee"}</th>
            {indexes.map((i) => (
              <th
                key={i}
                className={iso(today) === iso(date(i)) ? "today" : ""}
              >
                {days[i]} <b>{date(i).getDate()}</b>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {admin && (
            <tr className="open">
              <th>
                <div className="person">
                  <i className="avatar">
                    <Clock3 />
                  </i>
                  Open shifts <small>{open.length}</small>
                </div>
              </th>
              {indexes.map((i) => cell(null, i))}
            </tr>
          )}
          {visible.map((e) => (
            <tr key={e.id}>
              <th>
                <button
                  className="person"
                  onClick={() => modal("Employee details", e)}
                >
                  {avatar(e)}
                  <div>
                    {e.name}
                    <small>
                      {role(e.roles[0])} ·{" "}
                      {hours(assigned.filter((s) => s.emp === e.id))}h
                    </small>
                  </div>
                </button>
              </th>
              {indexes.map((i) => cell(e.id, i))}
            </tr>
          ))}
          {admin && (
            <tr>
              <th>Staffing coverage</th>
              {indexes.map((i) => {
                const [a, b] = count(i);
                return (
                  <td key={i} className={a < b ? "short" : ""}>
                    {a} / {b}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
      {!visible.length && <p>No matching employees</p>}
    </div>
  );
  const stats = (
    <div className="stats">
      {(admin
        ? [
            [CalendarCheck, assigned.length, "Assigned shifts"],
            [Clock3, hours(assigned) + "h", "Scheduled hours"],
            [AlertCircle, open.length, "Open shifts"],
            [Users, coverage, "Coverage"],
          ]
        : [
            [CalendarCheck, list.length, "Shifts"],
            [Clock3, hours(list) + "h", "Scheduled hours"],
            [Inbox, pending, "Pending requests"],
          ]
      ).map(([Icon, n, t]: any) => (
        <div key={t}>
          <Icon />
          <b>{n}</b>
          {t}
        </div>
      ))}
    </div>
  );
  const controls = (
    <div className="bar">
      {weekNav}
      <div className="flex gap-2 flex-wrap">
        {admin && positions}
        <select
          aria-label="Calendar view"
          value={day}
          onChange={(e) => Y(+e.target.value)}
        >
          <option value={-1}>Week</option>
          {days.map((d, i) => (
            <option key={i} value={i}>
              {d} {date(i).getDate()}
            </option>
          ))}
        </select>
        <button aria-label="Print" onClick={() => window.print()}>
          <Printer />
        </button>
        {admin && (
          <button
            className="dark"
            onClick={() =>
              edit({
                emp: null,
                day: Math.max(day, 0),
                role: filter || 1,
                a: 480,
                b: 960,
              })
            }
          >
            <Plus />
            Add shift
          </button>
        )}
      </div>
    </div>
  );

  const row = (key: string, t: string, type = "text") => (
    <label>
      {t}
      <input
        required={key !== "reason"}
        type={type}
        value={form[key] ?? ""}
        onChange={(e) =>
          field(key, type === "number" ? +e.target.value : e.target.value)
        }
      />
    </label>
  );
  const select = (key: string, t: string, options: any[]) => (
    <label>
      {t}
      <select
        value={form[key] ?? 0}
        onChange={(e) =>
          key === "role" && dialog.endsWith("shift")
            ? F({ ...form, role: +e.target.value, emp: null })
            : field(
                key,
                key === "emp" ? +e.target.value || null : +e.target.value,
              )
        }
      >
        {options.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
  const period = (
    <>
      {select(
        "day",
        "Day",
        days.map((s, i) => [i, s + " · " + fmt(date(i))]),
      )}
      {select(
        "role",
        "Position",
        roles.map((r) => [r.id, r.name]),
      )}
      <div className="pair">
        {["a", "b"].map((k, i) => (
          <label key={k}>
            {i ? "End" : "Start"}
            <input
              required
              type="time"
              value={time(form[k] || 0)}
              onChange={(e) => field(k, mins(e.target.value))}
            />
          </label>
        ))}
      </div>
    </>
  );
  const save = (fn: () => void, t = "Save changes") => (
    <button className="primary" disabled={busy} onClick={fn}>
      <Check />
      {t}
    </button>
  );
  const avail = form.availability && (
    <>
      {row("preferred", "Preferred weekly hours", "number")}
      {days.map((name, i) => {
        const r = form.availability.find((r) => r.day === i);
        const set = (v: any) =>
          field("availability", [
            ...form.availability.filter((x) => x.day !== i),
            ...(v ? [v] : []),
          ]);
        return (
          <div className="flex items-center gap-2" key={name}>
            <label className="choice w-20">
              <input
                type="checkbox"
                checked={!!r}
                onChange={() => set(r ? null : { day: i, a: 480, b: 1020 })}
              />
              {name}
            </label>
            {r
              ? ["a", "b"].map((k) => (
                  <input
                    aria-label={name + k}
                    key={k}
                    type="time"
                    value={time(r[k])}
                    onChange={(e) => set({ ...r, [k]: mins(e.target.value) })}
                  />
                ))
              : "Unavailable"}
          </div>
        );
      })}
    </>
  );
  const editEmp = (e?: any) =>
    modal(
      e ? "Edit employee" : "Add employee",
      e || {
        roles: [3],
        active: true,
        kind: "Full time",
        cap: 40,
        preferred: 32,
        hired: iso(today),
        availability: days.map((_, day) => ({ day, a: 420, b: 1380 })),
      },
    );
  const profile = (e: any) => (
    <>
      <div className="person">
        {avatar(e)}
        <div>
          {e.name}
          <small>{e.email}</small>
        </div>
      </div>
      <p>
        {e.roles.map(role).join(", ")} · {e.kind}
      </p>
      <p>
        Hired {e.hired} ·{" "}
        {Math.floor((today.getTime() - Date.parse(e.hired)) / 86400000)} days
      </p>
      <p>
        {hours(list.filter((s) => s.emp === e.id))}h scheduled · {e.cap}h
        maximum
      </p>
      {e.availability.map((r) => (
        <p key={r.day}>
          {days[r.day]} · {range(r)}
        </p>
      ))}
      {admin && <button onClick={() => editEmp(e)}>Edit employee</button>}
    </>
  );
  const schedule = current === "schedule";
  const satisfaction = team.filter(
    (e) =>
      e.active && hours(assigned.filter((s) => s.emp === e.id)) === e.preferred,
  ).length;
  const conflict = Object.keys(data.errors).length;
  return (
    <div className={"app " + (small ? "mini" : "")}>
      <aside>
        {brand}
        <div className="caption">Workspace</div>
        {links.map(([k, t, Icon]) => (
          <button
            key={k}
            title={t}
            className={current === k ? "active" : ""}
            onClick={() => {
              nav("/" + k);
              R(0);
              Q("");
              if (innerWidth < 800) S(false);
            }}
          >
            <Icon />
            <span>{t}</span>
            {k === "requests" && pending > 0 && <small>{pending}</small>}
          </button>
        ))}
        <div className="grow" />
        <button title="Notifications" onClick={() => modal("Notifications")}>
          <Bell />
          <span>Notifications</span>
        </button>
        <button
          title="Sign out"
          onClick={() =>
            discard() &&
            run(async () => {
              await api("auth/logout", {});
              location.assign("/");
            })
          }
        >
          <LogOut />
          <span>Sign out</span>
        </button>
      </aside>
      <section>
        <header>
          <button aria-label="Toggle navigation" onClick={() => S(!small)}>
            <PanelLeft />
          </button>
          <div className="location">
            <Store />
            Georgia Peach
          </div>
          <div className="grow" />
          <button
            aria-label="Notifications"
            onClick={() => modal("Notifications")}
          >
            <Bell />
          </button>
          <button
            className="person"
            onClick={() => modal("Employee details", me)}
          >
            {avatar(me)}
            <div>
              {user.name}
              <small>{admin ? "Manager" : "Employee"}</small>
            </div>
            <ChevronDown />
          </button>
        </header>
        <main>
          <div className="bar heading">
            <div className="flex items-center gap-3">
              <h1>{title}</h1>
              {schedule && <span className={"status " + status}>{status}</span>}
            </div>
            {schedule && admin && (
              <div className="flex gap-2 flex-wrap">
                {dirty && (
                  <>
                    <button
                      onClick={() =>
                        base &&
                        JSON.stringify(base) !== JSON.stringify(data.shifts)
                          ? change(base)
                          : run(reload)
                      }
                    >
                      Discard
                    </button>
                    <button onClick={() => plan("save")}>
                      <Save />
                      Save draft
                    </button>
                  </>
                )}
                <button onClick={() => modal("Generate schedule")}>
                  <Sparkles className="accent" />
                  {base ? "Regenerate" : "Generate"}
                </button>
                <button
                  className="primary"
                  onClick={() => modal("Publish schedule")}
                >
                  <Send />
                  Publish
                </button>
              </div>
            )}
          </div>
          {!dialog && error}
          {msg && <p className="notice">{msg}</p>}
          {schedule && (
            <>
              {stats}
              {runtime !== null && (
                <p className="notice">
                  {open.length
                    ? "Partial recommendation · Check qualifications, availability, overlapping shifts and weekly limits for the gaps"
                    : "Full recommendation"}{" "}
                  · {runtime}s · 0 constraint violations · {satisfaction} of{" "}
                  {team.filter((e) => e.active).length} employees at preferred
                  hours · Review before publishing.
                </p>
              )}
              {!!conflict && !dirty && (
                <p className="error">{conflict} shifts need attention</p>
              )}
              {controls}
              {!admin && (
                <div className="mobileList">
                  {list.length === 0
                    ? "No published shifts"
                    : indexes.map((i) =>
                        list
                          .filter((s) => s.day === i)
                          .map((s) => (
                            <div key={s.id} className="line">
                              <b>
                                {days[i]} {fmt(date(i))}
                              </b>
                              {range(s)} · {role(s.role)}
                            </div>
                          )),
                      )}
                </div>
              )}
              <div className={!admin ? "desktopOnly" : ""}>{calendar}</div>
              <footer>
                {roles.map((r) => (
                  <span key={r.id}>
                    <i className={"r" + r.id} />
                    {r.name}
                  </span>
                ))}
              </footer>
            </>
          )}
          {current === "dashboard" && (
            <>
              {weekNav}
              {stats}
              <div className="panel">
                <h2>Staffing coverage</h2>
                {days.map((name, i) => {
                  const [a, b] = count(i);
                  return (
                    <div className="line" key={i}>
                      {name} {fmt(date(i))}
                      <progress value={a} max={b || 1} />
                      {a} / {b}
                    </div>
                  );
                })}
                <button onClick={() => nav("/schedule")}>
                  Review schedule <ArrowUpRight />
                </button>
              </div>
              <div className="panel">
                {team.filter((e) => e.active).length} active employees ·{" "}
                {pending} pending requests · {status}
              </div>
            </>
          )}
          {current === "team" && (
            <>
              <div className="bar">
                {search}
                {positions}
                <button onClick={() => modal("Add position")}>
                  Add position
                </button>
                <button className="primary" onClick={() => editEmp()}>
                  <Plus />
                  Add employee
                </button>
              </div>
              <div className="panel">
                {visible.map((e) => (
                  <div className="line" key={e.id}>
                    <button
                      className="person"
                      onClick={() => modal("Employee details", e)}
                    >
                      {avatar(e)}
                      <div>
                        {e.name}
                        <small>{e.email}</small>
                      </div>
                    </button>
                    {e.roles.map(role).join(", ")} ·{" "}
                    {e.active ? e.kind : "Inactive"}
                    <button onClick={() => editEmp(e)}>Edit</button>
                  </div>
                ))}
              </div>
            </>
          )}
          {current === "requests" && (
            <>
              <button
                className="primary"
                onClick={() =>
                  modal("Request time off", {
                    start_date: iso(today),
                    end_date: iso(today),
                  })
                }
              >
                Request time off
              </button>
              <div className="panel">
                {!requests.length && "No requests"}
                {requests.map((r) => (
                  <div className="line" key={r.id}>
                    <div>
                      <b>{person(r.emp).name}</b> · {r.start_date} –{" "}
                      {r.end_date}
                      <small>
                        {r.reason} · Submitted {r.created.slice(0, 10)}
                      </small>
                    </div>
                    {r.status}
                    {r.status === "Pending" &&
                      (admin ? (
                        <button
                          onClick={() =>
                            run(async () =>
                              modal("Review time off", {
                                ...r,
                                impact: await api("time-off/" + r.id),
                              }),
                            )
                          }
                        >
                          Review
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            post("time-off/" + r.id + "?status=Cancelled", {})
                          }
                        >
                          Cancel
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            </>
          )}
          {current === "staffing" && (
            <>
              <div className="bar">
                {weekNav}
                <button
                  className="primary"
                  onClick={() =>
                    modal("Staffing requirement", {
                      day: 0,
                      a: 480,
                      b: 960,
                      role: 1,
                      qty: 1,
                    })
                  }
                >
                  Add requirement
                </button>
              </div>
              <div className="panel">
                {days.map((s, i) => (
                  <React.Fragment key={s}>
                    <h2>
                      {s} {fmt(date(i))}
                    </h2>
                    {needs
                      .filter((r) => r.day === i)
                      .map((r) => (
                        <div key={r.id} className="line">
                          {role(r.role)} · {range(r)}{" "}
                          {r.dated ? "(override)" : ""}
                          <b className={filled(r) < r.qty ? "short" : ""}>
                            {filled(r)} / {r.qty} assigned
                          </b>
                          <button
                            onClick={() => modal("Staffing requirement", r)}
                          >
                            Edit
                          </button>
                        </div>
                      ))}
                  </React.Fragment>
                ))}
              </div>
            </>
          )}
          {current === "activity" && (
            <div className="panel">
              {!history.length && "No changes yet"}
              {history.map((a) => (
                <details key={a.id}>
                  <summary>
                    {new Date(a.created).toLocaleString()} · {a.name} ·{" "}
                    {a.action}
                  </summary>
                  <pre>
                    {JSON.stringify(
                      { before: a.before_data, after: a.after_data },
                      null,
                      2,
                    )}
                  </pre>
                </details>
              ))}
            </div>
          )}
          {current === "profile" && <div className="panel">{profile(me)}</div>}
          {current === "availability" && (
            <div className="panel">
              <p>Set the hours you can work each week.</p>
              <button onClick={() => modal("Recurring availability", me)}>
                Edit availability
              </button>
              {profile(me)}
            </div>
          )}
        </main>
      </section>

      {dialog && (
        <div
          className="overlay"
          onKeyDown={(e) => {
            if (e.key === "Escape") M("");
          }}
        >
          <article role="dialog" aria-label={dialog}>
            <div className="bar">
              <h2>{dialog}</h2>
              <button
                aria-label="Close"
                onClick={() => {
                  M("");
                  E("");
                }}
              >
                <X />
              </button>
            </div>
            {dialog === "Notifications" &&
              (!notes.length
                ? "No notifications"
                : notes.map((n) => (
                    <p key={n.id}>
                      {n.message}
                      <small>{new Date(n.created).toLocaleString()}</small>
                    </p>
                  )))}
            {dialog === "Generate schedule" && (
              <>
                <p>
                  Fill open shifts and staffing gaps for {fmt(week)} –{" "}
                  {fmt(date(6))}. Current assignments stay in place. Review the
                  recommendation before saving.
                </p>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={seniority}
                    onChange={() => H(!seniority)}
                  />
                  Use seniority to break ties
                </label>
                {save(() => plan("generate"), "Generate recommendation")}
              </>
            )}
            {dialog === "Publish schedule" && (
              <>
                <p>
                  {assigned.length} shifts · {coverage} coverage · {open.length}{" "}
                  open
                </p>
                <p>
                  Publish {fmt(week)} – {fmt(date(6))} and notify the team?
                </p>
                {save(() => plan("publish"), "Confirm publication")}
              </>
            )}
            {dialog === "Employee details" && profile(form)}
            {dialog === "Shift details" && (
              <p>
                {fmt(date(form.day))} · {range(form)} · {role(form.role)}
              </p>
            )}
            {["Add shift", "Edit shift"].includes(dialog) && (
              <>
                {period}
                {select("emp", "Employee", [
                  [0, "Open shift"],
                  ...team
                    .filter((e) => e.active && e.roles.includes(form.role))
                    .map((e) => [e.id, e.name]),
                ])}
                {save(
                  () =>
                    update(
                      form.index < 0
                        ? [...list, form]
                        : list.map((s, i) => (i === form.index ? form : s)),
                    ),
                  "Apply to draft",
                )}
                {form.index >= 0 && (
                  <button
                    onClick={() =>
                      change(list.filter((_, i) => i !== form.index))
                    }
                  >
                    Remove shift
                  </button>
                )}
              </>
            )}
            {dialog === "Staffing requirement" && (
              <>
                {period}
                {row("qty", "Required staff", "number")}
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={!!form.dated}
                    onChange={() =>
                      field("dated", form.dated ? null : iso(date(form.day)))
                    }
                  />
                  Only this date
                </label>
                <p>
                  Matching day, position and times update an existing period.
                  New times create another period. Set count to zero to clear.
                </p>
                {save(() =>
                  post("staffing-requirements", {
                    ...form,
                    dated: form.dated ? iso(date(form.day)) : null,
                  }),
                )}
              </>
            )}
            {dialog === "Add position" && row("name", "Position name")}
            {dialog === "Add position" &&
              save(
                () =>
                  post("roles?name=" + encodeURIComponent(form.name || ""), {}),
                "Create position",
              )}

            {dialog === "Request time off" && (
              <>
                {row("start_date", "First day", "date")}
                {row("end_date", "Last day", "date")}
                {row("reason", "Reason (optional)")}
                {save(() => post("time-off", form), "Submit request")}
              </>
            )}
            {dialog === "Review time off" && (
              <>
                <p>
                  {person(form.emp).name} · {form.start_date} – {form.end_date}
                </p>
                {!form.impact.length
                  ? "No assigned shifts affected"
                  : form.impact.map((s) => (
                      <p key={s.id}>
                        {s.live ? "Published" : "Draft"} · {s.monday} week ·{" "}
                        {days[s.day]} {range(s)}
                      </p>
                    ))}
                {["Approved", "Rejected"].map((v) => (
                  <button
                    key={v}
                    onClick={() =>
                      post("time-off/" + form.id + "?status=" + v, {})
                    }
                  >
                    {v === "Approved" ? "Approve" : "Reject"}
                  </button>
                ))}
              </>
            )}
            {dialog === "Recurring availability" && (
              <>
                {avail}
                {save(() => post("availability", form))}
              </>
            )}
            {["Add employee", "Edit employee"].includes(dialog) && (
              <>
                {row("name", "Full name")}
                {row("email", "Email", "email")}
                {!form.id &&
                  row(
                    "password",
                    "Initial password (10+ characters)",
                    "password",
                  )}
                {row("kind", "Employment type")}
                {row("hired", "Hire date", "date")}
                {row("cap", "Weekly limit", "number")}
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={() => field("active", !form.active)}
                  />
                  Active
                </label>
                <b>Positions · first selected is primary</b>
                {roles.map((r) => (
                  <label key={r.id} className="choice">
                    <input
                      type="checkbox"
                      checked={form.roles.includes(r.id)}
                      onChange={() =>
                        field(
                          "roles",
                          form.roles.includes(r.id)
                            ? form.roles.filter((i) => i !== r.id)
                            : [...form.roles, r.id],
                        )
                      }
                    />
                    {r.name}
                  </label>
                ))}
                {avail}
                {save(() => post("employees", form))}
              </>
            )}
            {error}
          </article>
        </div>
      )}
      {busy && <div className="loading">Working…</div>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
