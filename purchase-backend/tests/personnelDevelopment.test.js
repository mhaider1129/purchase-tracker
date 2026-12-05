"use strict";

jest.mock("pg", () => {
  const actual = jest.requireActual("pg");
  return {
    ...actual,
    Pool: jest.fn(() => ({ query: jest.fn(), on: jest.fn() })),
  };
});
jest.mock("dotenv", () => ({ config: jest.fn() }));

const { Pool } = require("pg");
const { personnelDevelopmentConnection } = require("../config/personnelDevelopment");
const ref = "bcvfosxcyvarieiinovo";
const production = "ytzvnbwrgvkkixtgnjcg";
const host = `db.${ref}.supabase.co`;
const pooler = "aws-0-us-east-1.pooler.supabase.com";
const direct = `postgresql://purchase_backend:test%23password@${host}:5432/postgres`;
const env = {
  PERSONNEL_GOVERNANCE_ENABLED: "true",
  PERSONNEL_DEV_PROJECT_REF: ref,
  NODE_ENV: "development",
  DATABASE_URL: direct,
};

test.each([
  [direct, host, "purchase_backend"],
  [`postgresql://purchase_backend.${ref}:fixture@${pooler}:5432/postgres`, pooler, `purchase_backend.${ref}`],
])("passes pinned, certificate-verified options to pg for %s", (DATABASE_URL, expectedHost, user) => {
  const options = personnelDevelopmentConnection({ ...env, DATABASE_URL });
  expect(options).toMatchObject({
    host: expectedHost, user, database: "postgres", port: 5432,
    ssl: { rejectUnauthorized: true, servername: expectedHost, minVersion: "TLSv1.2" },
  });
  expect(options).not.toHaveProperty("connectionString");
  const { Client } = jest.requireActual("pg");
  const client = new Client(options);
  expect(client.ssl).toEqual(options.ssl);
});

test.each([
  { PERSONNEL_DEV_PROJECT_REF: "abcdefghijklmnopqrst" },
  { PERSONNEL_DEV_PROJECT_REF: production },
  { NODE_ENV: "production" },
  { SUPABASE_URL: `https://${production}.supabase.co` },
  { DATABASE_URL: direct.replace(ref, production) },
  { DATABASE_URL: direct.replace(ref, "abcdefghijklmnopqrst") },
  { DATABASE_URL: direct.replace("purchase_backend", "postgres") },
  { DATABASE_URL: direct.replace("purchase_backend", "supabase_admin") },
  { DATABASE_URL: `postgresql://postgres.${ref}:fixture@${pooler}:5432/postgres` },
  { DATABASE_URL: `postgresql://purchase_backend.${production}:fixture@${pooler}:5432/postgres` },
  { DATABASE_URL: `postgresql://purchase_backend.${ref}:fixture@${pooler}:6543/postgres` },
  { DATABASE_URL: `postgresql://purchase_backend.${ref}:fixture@${pooler}.example.org:5432/postgres` },
  { DATABASE_URL: direct + "?sslmode=disable" },
  { DATABASE_URL: direct + "?sslmode=no-verify" },
  { DATABASE_URL: direct + "?%73slmode=require" },
  { DATABASE_URL: direct + "?host=localhost" },
  { DATABASE_URL: direct + "?sslrootcert=/tmp/untrusted.pem" },
  { DATABASE_URL: direct + "?options=-c%20role%3Dpostgres" },
  { DATABASE_URL: direct + "?" },
  { DATABASE_URL: direct.replace("test%23password", "%ZZ") },
  { DB_RUNTIME_ROLE: "postgres" },
  { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
  { PGOPTIONS: "-c role=postgres" },
  { PGREPLICATION: "database" },
])("rejects unsafe configuration %#", overrides => {
  expect(() => personnelDevelopmentConnection({ ...env, ...overrides })).toThrow(
    expect.objectContaining({ code: "PERSONNEL_DEVELOPMENT_CONFIGURATION_INVALID" }),
  );
});

test("unsafe activation fails before constructing a pool, while ordinary production options are preserved", () => {
  const previous = process.env;
  Pool.mockClear();
  try {
    process.env = { ...previous, ...env, DATABASE_URL: direct + "?sslmode=disable" };
    expect(() => require("../config/db")).toThrow(
      expect.objectContaining({ code: "PERSONNEL_DEVELOPMENT_CONFIGURATION_INVALID" }),
    );
    expect(Pool).not.toHaveBeenCalled();

    process.env = { ...previous, NODE_ENV: "production", PERSONNEL_GOVERNANCE_ENABLED: "false" };
    jest.isolateModules(() => {
      const { Pool: IsolatedPool } = require("pg");
      require("../config/db");
      expect(IsolatedPool).toHaveBeenCalledWith(expect.objectContaining({
        connectionString: previous.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
      }));
    });
  } finally {
    process.env = previous;
  }
});
