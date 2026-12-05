"use strict";

const PROJECT_REF = "bcvfosxcyvarieiinovo";
const RUNTIME_ROLE = "purchase_backend";
const SESSION_POOLER = /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/;

const invalidConfiguration = (message) => Object.assign(new Error(message), {
  code: "PERSONNEL_DEVELOPMENT_CONFIGURATION_INVALID",
});

const isPersonnelDevelopmentEnabled = (env = process.env) =>
  env.PERSONNEL_GOVERNANCE_ENABLED === "true" && env.NODE_ENV === "development";

function personnelDevelopmentConnection(env = process.env) {
  if (env.PERSONNEL_GOVERNANCE_ENABLED !== "true") return null;
  if (!isPersonnelDevelopmentEnabled(env) || env.PERSONNEL_DEV_PROJECT_REF !== PROJECT_REF) {
    throw invalidConfiguration("Personnel requires the configured development Supabase project and NODE_ENV=development");
  }
  if (env.SUPABASE_URL && env.SUPABASE_URL.replace(/\/$/, "") !== `https://${PROJECT_REF}.supabase.co`) {
    throw invalidConfiguration("Personnel requires the development Supabase API endpoint when storage is configured");
  }
  if (env.DB_RUNTIME_ROLE && env.DB_RUNTIME_ROLE !== RUNTIME_ROLE) {
    throw invalidConfiguration("Personnel requires the purchase_backend runtime role");
  }
  if (env.PGOPTIONS || env.PGREPLICATION || env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw invalidConfiguration("Personnel development does not allow PostgreSQL session overrides or disabled TLS verification");
  }

  let url, user, password;
  try {
    url = new URL(env.DATABASE_URL);
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
  } catch {
    throw invalidConfiguration("Personnel requires a valid development database URL");
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
      url.pathname !== "/postgres" || (url.port && url.port !== "5432") ||
      url.href.includes("?") || url.href.includes("#") || !password || password.includes("\0")) {
    throw invalidConfiguration("Personnel requires a PostgreSQL database URL on port 5432 without query parameters or fragments");
  }

  const host = url.hostname;
  const direct = host === `db.${PROJECT_REF}.supabase.co` && user === RUNTIME_ROLE;
  const pooler = SESSION_POOLER.test(host) && user === `${RUNTIME_ROLE}.${PROJECT_REF}`;
  if (!direct && !pooler) {
    throw invalidConfiguration("Personnel requires the restricted purchase_backend login on the approved development endpoint");
  }

  // Pass individual pg options so a URL can never override the TLS settings.
  return {
    host, port: 5432, database: "postgres", user, password,
    ssl: { rejectUnauthorized: true, servername: host, minVersion: "TLSv1.2" },
  };
}

module.exports = { isPersonnelDevelopmentEnabled, personnelDevelopmentConnection };
