-- What signed-in players achieved. One line for each of them at the end of a match.
create table results (
    id bigint generated always as identity primary key,
    account bigint not null references accounts on delete cascade,
    game text not null check (game in ('cs', 'foot')),
    won boolean not null,
    points int not null, -- kills or goals
    against int not null, -- people on the other side: at football, 0 is a match against the computer
    at timestamptz not null default now()
);
create index on results (account);

-- The best grade in each subject.
create table grades (
    account bigint not null references accounts on delete cascade,
    subject text not null,
    grade int not null check (grade between 0 and 20),
    at timestamptz not null default now(),
    primary key (account, subject)
);
