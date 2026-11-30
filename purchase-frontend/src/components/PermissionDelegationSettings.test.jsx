import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PermissionDelegationSettings from "./PermissionDelegationSettings";
import api from "../api/axios";
jest.mock("../api/axios", () => ({ get: jest.fn(), put: jest.fn() }));
jest.mock("../utils/useUiTranslation", () => () => (s) => s);
const view = {
  installed: true,
  user_id: 1,
  institute_id: 10,
  can_configure: true,
  version: "a".repeat(64),
  owners: [
    {
      user_id: 1,
      name: "Owner",
      eligible: true,
      grantable_permissions: ["requests.view-all"],
    },
  ],
  delegations: [],
  users: [
    { id: 1, name: "Owner" },
    { id: 2, name: "Eligible manager" },
  ],
  permissions: [{ code: "requests.view-all", name: "View requests" }],
};
beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockResolvedValue({ data: view });
  api.put.mockResolvedValue({
    data: {
      ...view,
      version: "b".repeat(64),
      delegations: [
        {
          user_id: 2,
          name: "Eligible manager",
          active: true,
          eligible: true,
          grantable_permissions: ["requests.view-all"],
        },
      ],
    },
  });
});
test("missing schema shows exact manual SQL paths without an enabled form", async () => {
  api.get.mockResolvedValue({
    data: {
      installed: false,
      user_id: 1,
      institute_id: 10,
      can_configure: false,
      schema_patch:
        "sql/operator-configuration/permission-administration-schema.sql",
      bootstrap_patch:
        "sql/operator-configuration/permission-administration-bootstrap.sql",
    },
  });
  render(<PermissionDelegationSettings />);
  await screen.findByText(/permission-administration-schema.sql/);
  expect(
    screen.getByText(/permission-administration-bootstrap.sql/),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save administrator delegation" }),
  ).not.toBeInTheDocument();
  expect(api.put).not.toHaveBeenCalled();
});
test("owner can review and save only explicit selected permissions with reason and version", async () => {
  render(<PermissionDelegationSettings />);
  fireEvent.change(await screen.findByLabelText("Permission administrator"), {
    target: { value: "2" },
  });
  expect(screen.getByRole("option", { name: "Owner (#1)" })).toBeDisabled();
  const save = screen.getByRole("button", {
    name: "Save administrator delegation",
  });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "View requests" }));
  fireEvent.change(screen.getByLabelText("Reason for configuration change"), {
    target: { value: "Reviewed institute delegation" },
  });
  fireEvent.click(save);
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith("/permissions/administration/2", {
      active: true,
      grantable_permissions: ["requests.view-all"],
      expected_version: view.version,
      reason: "Reviewed institute delegation",
    }),
  );
});
test("revocation sends an empty list and explains existing access is retained", async () => {
  render(<PermissionDelegationSettings />);
  fireEvent.change(await screen.findByLabelText("Permission administrator"), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Delegation active" }));
  fireEvent.change(screen.getByLabelText("Reason for configuration change"), {
    target: { value: "Reviewed authority revocation" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save administrator delegation" }),
  );
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/permissions/administration/2",
      expect.objectContaining({ active: false, grantable_permissions: [] }),
    ),
  );
  expect(
    screen.getByText(/existing business permissions remain unchanged/),
  ).toBeInTheDocument();
});
test("failed or stale save disables further editing until refreshed", async () => {
  api.put.mockRejectedValue({
    response: {
      status: 409,
      data: { message: "Refresh configuration review" },
    },
  });
  render(<PermissionDelegationSettings />);
  fireEvent.change(await screen.findByLabelText("Permission administrator"), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "View requests" }));
  fireEvent.change(screen.getByLabelText("Reason for configuration change"), {
    target: { value: "Reviewed institute delegation" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save administrator delegation" }),
  );
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("button", { name: "Save administrator delegation" }),
  ).not.toBeInTheDocument();
});
