#!/bin/sh
# Runs once, when the database is new. The API connects with this role: Row Level Security keeps
# the companies apart for it.
set -e
psql -v ON_ERROR_STOP=1 -v password="$APP_DB_PASSWORD" -U postgres -d postgres <<'SQL'
CREATE ROLE asset_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD :'password';
SQL
