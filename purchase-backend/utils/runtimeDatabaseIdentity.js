"use strict";
const { Client } = require("pg");
function clientClass(role = process.env.DB_RUNTIME_ROLE, BaseClient = Client, { requireRestrictedLogin = false } = {}) {
  if (!role && !requireRestrictedLogin) return BaseClient;
  if (role !== "purchase_backend")
    throw Object.assign(new Error("Unsupported runtime database role"), {
      code: "DATABASE_RUNTIME_ROLE_INVALID",
    });
  return class TrustedRuntimeClient extends BaseClient {
    connect(callback) {
      const ready = super
        .connect()
        .then(async () => {
          if (!requireRestrictedLogin) {
            await super.query("SET ROLE purchase_backend");
            return;
          }
          const { rows } = await super.query(
            `SELECT session_user AS principal, current_user AS role,
                    r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication AS administrative
               FROM pg_catalog.pg_roles r WHERE r.rolname = current_user`,
          );
          const identity = rows[0];
          if (identity?.principal !== role || identity.role !== role || identity.administrative !== false) {
            throw Object.assign(new Error("Restricted database login identity could not be verified"), {
              code: "DATABASE_RUNTIME_IDENTITY_MISMATCH",
            });
          }
        })
        .then(() =>
          super.query("SET search_path = public, extensions, pg_catalog"),
        )
        .then(() => undefined)
        .catch(async (error) => {
          await this.end().catch(() => {});
          throw error;
        });
      if (typeof callback === "function") {
        ready.then(() => callback(null), callback);
        return;
      }
      return ready;
    }
  };
}
module.exports = { clientClass };
