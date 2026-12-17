# ShiftFlow · Phase One development build

ShiftFlow gives Georgia Peach managers a weekly restaurant schedule and employees a private view of published shifts. All sample people, requests and staffing levels are fictional.

## Run the demo

Open http://localhost:5167 while the development servers are running. In the original Windows workspace, run `./Start-Local.ps1` from PowerShell to restart stopped servers. This helper depends on the prepared sibling work directory, Windows x64, Node 24 and the existing Anaconda Python 3.13 environment. It uses a loopback-only development database with local trust authentication. Use it only on a private development machine with fictional data.

For a fresh checkout, use Docker Compose with Linux containers. Run `docker compose up --build` from this directory. The database uses a named volume. Migrations and development seeding run on startup. Stop with `docker compose down`. Avoid starting both setups on the same ports. The two databases are independent.

| Access | Email | Demo password |
| --- | --- | --- |
| Manager | manager@shiftflow.test | PeachDemo27! |
| Employee | employee@shiftflow.test | PeachDemo27! |

1. Sign in as the manager. The seeded week has a published copy and a working draft with three openings.
2. Select **Generate**, review the results and try **Discard**. Alternatively drag a shift to an eligible employee or select a cell to edit it. **Save draft** persists the working copy.
3. **Publish** asks for explicit confirmation. This first iteration blocks publication with gaps or open shifts. To see an empty week, move forward one week and generate from recurring staffing requirements.
4. Sign out and sign in as the employee to review published shifts, change availability or request time off. Review pending requests from the manager account. Refresh to see changes made in other sessions.

## Implementation

- React, TypeScript, React Router, Vite, Tailwind and Lucide in frontend. Vite proxies /api to FastAPI. See http://127.0.0.1:8061/docs for route schemas. Browser requests include X-ShiftFlow and an HTTP-only same-site session cookie. Passwords use salted scrypt. Restaurant positions are separate from account permissions.
- PostgreSQL 15+ and SQLAlchemy Core in backend, with Alembic migrations. The weeks table tracks draft and publication versions. Publishing atomically replaces the live snapshot, logs the action and inserts notifications. Employees only receive their own published shifts, requests and profile. Other changes use separate transactions.
- OR-Tools CP-SAT assigns qualified, available employees to open periods. Existing assignments are fixed. Overlap, approved leave and weekly caps are hard limits. Coverage dominates the objective, followed by weighted deviation from preferred weekly hours and optional hire-date priority. The solver has a five-second search budget. A partial solution can leave vacancies. It does not prove that better coverage is impossible.
- Coverage counts exact matches on weekday, role, start and end. An override replaces the corresponding recurring count on one date. Change the count to zero to retire a period. Different times define a new period. Adjacent partial shifts do not combine. Times on the calendar are restaurant wall-clock times.

## Verify

Run `docker compose exec api python -m unittest -v` against a fresh seeded development database. Integration writes roll back. Run `npm ci` and `npm run build` inside frontend for type checking and bundling. To run the browser smoke test with the demo running and an unchanged seed, install playwright-core 1.66.0 in frontend with `npm install --no-save playwright-core@1.66.0`, run `npx playwright-core install chromium --only-shell`, then `node smoke.cjs`.

## Remaining work

This is a local development build. Use fictional data only. Before deployment add account recovery, credential rotation, sign-in throttling, full concurrency testing and production security configuration. The demo login and seed are development conveniences.

Availability supports one window per weekday and a weekly hours target. Time off uses whole dates. Split windows, overnight shifts, configurable deadlines and eligibility, individual vacancy explanations, richer fairness controls and the capstone benchmark are outstanding. The dashboard and notifications are basic. New accounts have employee permissions. The main React view still needs separation into smaller feature components.

Shift exchanges and historical demand forecasting are deferred to Phase Two. Regression remains optional.
