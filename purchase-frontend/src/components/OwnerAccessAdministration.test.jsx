import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import OwnerAccessAdministration from "./OwnerAccessAdministration";
import api from "../api/axios";
jest.mock("../api/axios", () => ({ get: jest.fn(), put: jest.fn() }));
jest.mock("../utils/useUiTranslation", () => () => (s) => s);
const permissions = [
  { code: "requests.view-all", name: "View requests" },
  { code: "finance.verify", name: "Verify finance" },
];
const directory = {
  configured: true,
  users: [
    { id: 42, name: "Staff" },
    { id: 1, name: "Owner" },
  ],
  permissions,
};
const view = {
  user_id: 42,
  administration_mode: "INSTITUTE_OWNER",
  contract_version: 2,
  version: "a".repeat(64),
  direct_permissions: [],
  permissions: [],
  inherited_permissions: [],
  implicit_permissions: [],
  can_edit: true,
  editable_permissions: permissions.map((p) => p.code),
  critical_permissions: ["finance.verify"],
  critical_confirmation: "CHANGE ACCESS FOR USER 42",
};
beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation(async (p) => ({
    data: p === "/permissions/owner-administration" ? directory : view,
  }));
  api.put.mockResolvedValue({
    data: { ...view, direct_permissions: ["requests.view-all"] },
  });
});
async function open() {
  render(<OwnerAccessAdministration />);
  await screen.findByRole("combobox");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "42" } });
  await screen.findByRole("checkbox", { name: "View requests" });
}
function reason() {
  fireEvent.change(screen.getByLabelText("Reason for access change"), {
    target: { value: "Reviewed selected staff access" },
  });
}
function review() {
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "I reviewed these grants and revocations for the selected person.",
    }),
  );
}
test("owner preview requires a reason and review, sends direct grants and current version", async () => {
  await open();
  const save = screen.getByRole("button", {
    name: "Save owner access changes",
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "View requests" }));
  reason();
  expect(save).toBeDisabled();
  review();
  fireEvent.click(save);
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/permissions/owner-administration/users/42/direct-grants",
      {
        contract_version: 2,
        direct_permissions: ["requests.view-all"],
        expected_version: view.version,
        reason: "Reviewed selected staff access",
        critical_confirmation: "",
      },
    ),
  );
  expect(await screen.findByRole("status")).toHaveTextContent(
    "saved and audited",
  );
});
test("critical grants require exact per-target confirmation", async () => {
  await open();
  fireEvent.click(screen.getByRole("checkbox", { name: "Verify finance" }));
  reason();
  review();
  const save = screen.getByRole("button", {
    name: "Save owner access changes",
  });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Critical access confirmation"), {
    target: { value: "CHANGE ACCESS FOR USER 42" },
  });
  expect(save).toBeEnabled();
});
test("missing opt-in stays read only and shows the manual setup path", async () => {
  api.get.mockResolvedValue({
    data: {
      configured: false,
      setup_patch: "sql/operator-configuration/owner-access-administration.sql",
    },
  });
  render(<OwnerAccessAdministration />);
  expect(
    await screen.findByText(/manual owner capability setup/),
  ).toBeInTheDocument();
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
});
test("self editing explains the precise restriction", async () => {
  api.get.mockImplementation(async (p) => ({
    data:
      p === "/permissions/owner-administration"
        ? directory
        : {
            ...view,
            can_edit: false,
            read_only_reason: "SELF_EDIT_PROHIBITED",
            editable_permissions: [],
          },
  }));
  await open();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Self editing is prohibited",
  );
  expect(
    screen.getByRole("checkbox", { name: "View requests" }),
  ).toBeDisabled();
});
test("stale save invalidates the editor and requires a fresh review", async () => {
  api.put.mockRejectedValue({
    response: { data: { message: "Access changed; refresh" } },
  });
  await open();
  fireEvent.click(screen.getByRole("checkbox", { name: "View requests" }));
  reason();
  review();
  fireEvent.click(
    screen.getByRole("button", { name: "Save owner access changes" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Access changed");
  expect(
    screen.queryByRole("button", { name: "Save owner access changes" }),
  ).not.toBeInTheDocument();
});
test("obsolete target response cannot populate the new selection", async () => {
  let resolve;
  api.get.mockImplementation((p) =>
    p === "/permissions/owner-administration"
      ? Promise.resolve({ data: directory })
      : new Promise((r) => {
          resolve = r;
        }),
  );
  const utils = render(<OwnerAccessAdministration />);
  await screen.findByRole("combobox");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "42" } });
  utils.unmount();
  resolve({ data: view });
  await Promise.resolve();
  expect(api.put).not.toHaveBeenCalled();
});
