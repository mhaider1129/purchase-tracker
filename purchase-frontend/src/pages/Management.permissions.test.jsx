import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import i18n from "../i18n";
import Management from "./Management";
import api from "../api/axios";
jest.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: 7,
      role: "Access reviewer",
      permissions: ["permissions.manage", "users.view"],
    },
  }),
}));
jest.mock("../hooks/useAccessControl", () => ({
  useAccessControl: () => ({
    resources: [],
    loading: false,
    refresh: jest.fn(),
  }),
}));
jest.mock("../hooks/useWarehouses", () => () => ({
  warehouses: [],
  warehouseMap: {},
  loading: false,
  refresh: jest.fn(),
}));
jest.mock("../api/axios", () => ({
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
}));
const permission = {
  code: "requests.view-all",
  name: "View requests",
  description: "Read requests",
};
const view = {
  user_id: 12,
  contract_version: 2,
  version: "a".repeat(64),
  permissions: [permission.code],
  direct_permissions: [],
  inherited_permissions: [permission.code],
  implicit_permissions: [],
  sources: [{ code: permission.code, role_name: "Readers" }],
  can_edit: true,
  editable_permissions: [permission.code],
};
beforeEach(async () => {
  await i18n.changeLanguage("en");
  jest.clearAllMocks();
  api.get.mockImplementation(async (p) => ({
    data:
      p === "/users"
        ? [{ id: 12, name: "Target user", role: "Readers", is_active: true }]
        : p === "/permissions"
          ? [permission]
          : p === "/permissions/users/12"
            ? view
            : [],
  }));
  api.put.mockResolvedValue({ data: view });
});
async function open() {
  render(<Management />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Permissions", exact: true }),
  );
  await screen.findByRole("checkbox", { name: "View requests" });
}
test("saves direct grants only, with review version and required reason", async () => {
  await open();
  const checkbox = screen.getByRole("checkbox", { name: "View requests" });
  expect(checkbox).not.toBeChecked();
  expect(screen.getByText(/Inherited from role/)).toBeInTheDocument();
  const save = screen.getByRole("button", { name: "Save permissions" });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reason for access change"), {
    target: { value: "Review direct grant allocation" },
  });
  fireEvent.click(save);
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/permissions/users/12/direct-grants",
      {
        contract_version: 2,
        direct_permissions: [],
        expected_version: view.version,
        reason: "Review direct grant allocation",
      },
    ),
  );
});
test("old backend response cannot enable editing or write effective permission arrays", async () => {
  api.get.mockImplementation(async (p) => ({
    data:
      p === "/users"
        ? [{ id: 12, name: "Target user", role: "Readers", is_active: true }]
        : p === "/permissions"
          ? [permission]
          : p === "/permissions/users/12"
            ? { permissions: [permission.code] }
            : [],
  }));
  render(<Management />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Permissions", exact: true }),
  );
  await screen.findAllByText("Failed to load user permissions.");
  expect(
    screen.getByRole("button", { name: "Save permissions" }),
  ).toBeDisabled();
  expect(api.put).not.toHaveBeenCalled();
});
test("stale write failure disables further saves until fresh review", async () => {
  api.put.mockRejectedValue({
    response: {
      status: 409,
      data: { message: "Access changed. Refresh and review before saving" },
    },
  });
  await open();
  fireEvent.change(screen.getByLabelText("Reason for access change"), {
    target: { value: "Review direct grant allocation" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save permissions" }));
  await screen.findAllByText(
    "Access changed. Refresh and review before saving",
  );
  expect(
    screen.getByRole("button", { name: "Save permissions" }),
  ).toBeDisabled();
});

test("Management exposes the actual Access administrators configuration tab", async () => {
  const fallback = api.get.getMockImplementation();
  api.get.mockImplementation((path, ...args) =>
    path === "/permissions/administration"
      ? Promise.resolve({
          data: {
            installed: false,
            user_id: 7,
            institute_id: 10,
            can_configure: false,
            schema_patch:
              "sql/operator-configuration/permission-administration-schema.sql",
            bootstrap_patch:
              "sql/operator-configuration/permission-administration-bootstrap.sql",
          },
        })
      : fallback(path, ...args),
  );
  render(<Management />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Access administrators",
      exact: true,
    }),
  );
  await screen.findByText(
    "sql/operator-configuration/permission-administration-schema.sql",
  );
  expect(api.get).toHaveBeenCalledWith("/permissions/administration");
});

test("Management exposes the non-live personnel and proposed-role configuration tab", async () => {
  const fallback = api.get.getMockImplementation();
  api.get.mockImplementation((path, ...args) =>
    path === "/permissions/access-model"
      ? Promise.resolve({
          data: {
            installed: false,
            can_edit: false,
            user_id: 7,
            institute_id: 10,
            schema_patch:
              "sql/operator-configuration/access-model-foundation.sql",
            role_code_patch:
              "sql/operator-configuration/access-model-role-codes.sql",
          },
        })
      : fallback(path, ...args),
  );
  render(<Management />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Personnel and access roles",
      exact: true,
    }),
  );
  await screen.findByText(
    "sql/operator-configuration/access-model-foundation.sql",
  );
  expect(
    screen.getByText(/role proposals do not change login/),
  ).toBeInTheDocument();
});
