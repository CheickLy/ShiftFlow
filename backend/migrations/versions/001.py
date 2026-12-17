from alembic import op

revision = "001"
down_revision = None


def upgrade():
    op.execute("""
    create table roles(id serial primary key,name text unique not null);
    create table employees(id serial primary key,name text not null,email text unique not null,
    password text not null,manager boolean default false,active boolean default true,
    hired date not null,kind text not null,cap int check(cap between 1 and 80),
    preferred int check(preferred between 0 and cap));
    create table qualifications(emp int references employees,role int references roles,rank int,primary key(emp,role));
    create table availability(emp int references employees,day int check(day between 0 and 6),
    a int,b int,primary key(emp,day),check(a>=0 and b<=1440 and a<b));
    create table sessions(token text primary key, emp int references employees,expires timestamptz);
    create table requests(id serial primary key,emp int references employees,start_date date,end_date date,
    reason text,status text default 'Pending',created timestamptz default now(),check(start_date<=end_date));
    create table needs(id serial primary key,day int,dated date,role int references roles,a int,b int,
    qty int check(qty between 0 and 25),check(a>=0 and b<=1440 and a<b),
    unique nulls not distinct(day,dated,role,a,b));
    create table weeks(monday date primary key,version int default 0,published int);
    create table shifts(id serial primary key,monday date references weeks,day int check(day between 0 and 6),
    role int references roles,emp int references employees,a int,b int,live boolean default false,
    check(a>=0 and b<=1440 and a<b));
    create index calendar on shifts(monday,live);
    create table notes(id serial primary key,emp int references employees,message text,created timestamptz default now());
    create table audit(id serial primary key,actor int references employees,action text,before_data jsonb,after_data jsonb,created timestamptz default now());
    """)
