const { clientClass } = require("../utils/runtimeDatabaseIdentity");
function base({ fail = false, identity } = {}) {
  return class {
    constructor() {
      this.calls = [];
    }
    async connect() {
      this.calls.push("connect");
    }
    async query(sql) {
      this.calls.push(sql);
      if (fail) throw Error("role unavailable");
      return { rows: identity ? [identity] : [] };
    }
    async end() {
      this.calls.push("end");
    }
  };
}
test("default identity does not change existing connection behavior", () => {
  const Client = base();
  expect(clientClass(undefined, Client)).toBe(Client);
});
test("only the reviewed restricted role may be selected", () => {
  expect(() => clientClass("postgres", base())).toThrow(
    "Unsupported runtime database role",
  );
});
test("physical connection becomes usable only after SET ROLE", async () => {
  const Runtime = clientClass("purchase_backend", base());
  const client = new Runtime();
  await client.connect();
  expect(client.calls).toEqual([
    "connect",
    "SET ROLE purchase_backend",
    "SET search_path = public, extensions, pg_catalog",
  ]);
});
test("pool callback waits for role setup; failed setup closes the connection", async () => {
  const Runtime = clientClass("purchase_backend", base({ fail: true }));
  const client = new Runtime();
  await new Promise((resolve) =>
    client.connect((error) => {
      expect(error.message).toBe("role unavailable");
      expect(client.calls).toContain("end");
      resolve();
    }),
  );
});

test("personnel verifies the restricted session and effective identities before handing out the connection", async () => {
  const identity = { principal: "purchase_backend", role: "purchase_backend", administrative: false };
  const Runtime = clientClass("purchase_backend", base({ identity }), { requireRestrictedLogin: true });
  const client = new Runtime();
  await client.connect();
  expect(client.calls).toEqual([
    "connect",
    expect.stringContaining("session_user AS principal, current_user AS role"),
    "SET search_path = public, extensions, pg_catalog",
  ]);
});

test.each([
  { principal: "postgres", role: "purchase_backend", administrative: false },
  { principal: "purchase_backend", role: "postgres", administrative: true },
  { principal: "purchase_backend", role: "purchase_backend", administrative: true },
  undefined,
])("disconnects when the personnel identity cannot be verified (%j)", async identity => {
  const Runtime = clientClass("purchase_backend", base({ identity }), { requireRestrictedLogin: true });
  const client = new Runtime();
  await expect(client.connect()).rejects.toMatchObject({ code: "DATABASE_RUNTIME_IDENTITY_MISMATCH" });
  expect(client.calls).toEqual(["connect", expect.stringContaining("session_user"), "end"]);
});
