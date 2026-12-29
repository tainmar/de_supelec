-- Who reserved which nickname. No address is kept: see accounts.rs.
create table accounts (
    id bigint generated always as identity primary key,
    email bytea not null unique, -- keyed hash
    name text not null,
    folded text not null unique, -- what makes two nicknames the same
    created_at timestamptz not null default now()
);

-- One for each browser that stays signed in.
create table sessions (
    token bytea primary key, -- hash
    account bigint not null references accounts on delete cascade,
    seen_at timestamptz not null default now()
);
create index on sessions (account);

-- The code last sent to an address, erased a day later.
create table codes (
    email bytea primary key, -- keyed hash
    code bytea not null, -- keyed hash
    tries int not null default 0,
    sent_at timestamptz not null default now(),
    day timestamptz not null default now(), -- when sends started from 1
    sends int not null default 1
);
