#!/usr/bin/env bash
# Requires a disposable local PostgreSQL database named personnel_fixture.
set -euo pipefail
cd "$(dirname "$0")"
: "${PGHOST:?Set PGHOST to a local Unix socket directory}"
case "$PGHOST" in /*) ;; *) echo "Local Unix socket required"; exit 1;; esac
export PGDATABASE=personnel_fixture
unset PGSERVICE PGSERVICEFILE
{
 printf '%s\n' 'BEGIN;' 'CREATE TABLE public.institutes(id integer PRIMARY KEY);' 'CREATE TABLE public.users(id integer PRIMARY KEY, institute_id integer REFERENCES public.institutes(id));' 'INSERT INTO public.institutes VALUES (1),(2);' 'INSERT INTO public.users VALUES (1,1);'
 sed '/^BEGIN;$/d; /^ROLLBACK;$/d' candidate.sql
 cat fixture-tests.sql
 printf '%s\n' 'ROLLBACK;'
} | psql -X -v ON_ERROR_STOP=1
