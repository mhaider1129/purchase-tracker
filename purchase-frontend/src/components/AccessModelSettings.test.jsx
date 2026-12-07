import "../i18n";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import AccessModelSettings from "./AccessModelSettings";
import api from "../api/axios";
jest.mock("../api/axios", () => ({
  get: jest.fn(),
  put: jest.fn(),
  post: jest.fn(),
}));
const roles = [
  {
    id: 1,
    name: "Requester",
    code: "requester",
    permissions: ["stock-requests.create"],
    blocked_reason: null,
  },
  {
    id: 2,
    name: "Procurement operator",
    code: "procurement-operator",
    permissions: ["procurement.update-status"],
    blocked_reason: null,
  },
  {
    id: 3,
    name: "Admin",
    code: "admin",
    permissions: ["permissions.manage"],
    blocked_reason: "OUTSIDE_REVIEWED_ENVELOPE",
  },
];
const directory = {
  installed: true,
  can_edit: true,
  users: [{ id: 7, name: "Fixture staff" }],
  roles,
  departments: [{ id: 10, name: "Fixture department" }],
  warehouses: [{ id: 20, name: "Fixture warehouse" }],
  role_code_patch: "sql/operator-configuration/access-model-role-codes.sql",
};
const base = {
  mode: "PROPOSALS_ONLY_NO_RUNTIME_AUTHORITY",
  user: { id: 7, name: "Fixture staff", role: "Legacy requester" },
  profile: null,
  roles,
  positions_available: true,
  positions: [],
  proposals: [],
  can_propose: true,
  can_revoke: true,
  version: "a".repeat(64),
  live_access: {
    legacy_role: "Legacy requester",
    effective_permissions: ["stock-requests.create"],
    direct_permissions: ["stock-requests.create"],
    data_scopes: {},
  },
};
const row = {
  id: "a".repeat(8) + "-aaaa-4aaa-8aaa-" + "a".repeat(12),
  role_name: "Requester",
  role_code: "requester",
  department_id: 10,
  warehouse_id: null,
  status: "PROPOSED",
  assessment: "READY_FOR_SHADOW_REVIEW",
  valid_from: "2026-12-01T00:00:00.000Z",
  valid_until: "2026-12-02T00:00:00.000Z",
  reason: "Reviewed proposed role only",
};
beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation(async (url) => ({
    data: url === "/permissions/access-model" ? directory : base,
  }));
  api.put.mockResolvedValue({ data: { ...base, changed: true } });
  api.post.mockResolvedValue({
    data: { ...base, changed: true, proposals: [row], version: "b".repeat(64) },
  });
});
async function select() {
  fireEvent.change(await screen.findByLabelText("Select person"), {
    target: { value: "7" },
  });
  await screen.findByRole("form", { name: "Personnel profile" });
}
test("missing setup stays read-only and identifies manual patches", async () => {
  api.get.mockResolvedValue({
    data: {
      installed: false,
      can_edit: false,
      user_id: 1,
      institute_id: 1,
      schema_patch: "sql/operator-configuration/access-model-foundation.sql",
      role_code_patch: directory.role_code_patch,
    },
  });
  render(<AccessModelSettings />);
  await screen.findByText(
    "sql/operator-configuration/access-model-foundation.sql",
  );
  expect(screen.queryByLabelText("Job title")).not.toBeInTheDocument();
  expect(api.put).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
});
test("profile save contains descriptive fields and reviewed version only", async () => {
  render(<AccessModelSettings />);
  await select();
  fireEvent.change(screen.getByLabelText("Job title"), {
    target: { value: "Consultant physician" },
  });
  fireEvent.change(screen.getByLabelText("Profession"), {
    target: { value: "Doctor" },
  });
  fireEvent.change(screen.getByLabelText("Profile change reason"), {
    target: { value: "Reviewed professional profile change" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save personnel profile" }),
  );
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/permissions/access-model/users/7/profile",
      {
        job_title: "Consultant physician",
        profession: "Doctor",
        reason: "Reviewed professional profile change",
        expected_version: "a".repeat(64),
      },
    ),
  );
  expect(api.post).not.toHaveBeenCalled();
  expect(screen.getByText(/Preparation only/)).toBeInTheDocument();
});
test("role proposal requires explicit role, scope, validity and reason; cannot activate access", async () => {
  render(<AccessModelSettings />);
  await select();
  const form = screen.getByRole("form", { name: "Propose access role" });
  fireEvent.change(within(form).getByLabelText("Access role"), {
    target: { value: "1" },
  });
  fireEvent.change(within(form).getByLabelText("Assignment scope"), {
    target: { value: "department" },
  });
  fireEvent.change(
    within(form).getByLabelText("Scoped department or warehouse"),
    { target: { value: "10" } },
  );
  fireEvent.change(within(form).getByLabelText("Valid from"), {
    target: { value: "2026-12-01T12:00" },
  });
  fireEvent.change(within(form).getByLabelText("Valid until"), {
    target: { value: "2026-12-02T12:00" },
  });
  fireEvent.change(within(form).getByLabelText("Role proposal reason"), {
    target: { value: "Reviewed department requester proposal" },
  });
  fireEvent.click(
    within(form).getByRole("button", { name: "Save role proposal" }),
  );
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith(
      "/permissions/access-model/users/7/proposals",
      {
        role_id: 1,
        scope: { type: "department", id: 10 },
        valid_from: new Date("2026-12-01T12:00").toISOString(),
        valid_until: new Date("2026-12-02T12:00").toISOString(),
        reason: "Reviewed department requester proposal",
        expected_version: "a".repeat(64),
      },
    ),
  );
  expect(
    screen.queryByRole("button", { name: /Activate|Enable role/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(/role proposals do not change login/),
  ).toBeInTheDocument();
});
test("revoke withdraws only a proposal and displays current access separately", async () => {
  api.get.mockImplementation(async (url) => ({
    data:
      url === "/permissions/access-model"
        ? directory
        : { ...base, proposals: [row] },
  }));
  api.post.mockResolvedValue({
    data: {
      ...base,
      changed: true,
      proposals: [{ ...row, status: "REVOKED", assessment: "REVOKED" }],
    },
  });
  render(<AccessModelSettings />);
  await select();
  fireEvent.click(screen.getByRole("button", { name: "Revoke proposal" }));
  fireEvent.change(screen.getByLabelText("Revocation reason"), {
    target: { value: "Reviewed withdrawal of proposed role" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm proposal revocation" }),
  );
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith(
      `/permissions/access-model/users/7/proposals/${row.id}/revoke`,
      {
        reason: "Reviewed withdrawal of proposed role",
        expected_version: "a".repeat(64),
      },
    ),
  );
  expect(api.put).not.toHaveBeenCalled();
  expect(
    screen.getByText(/Revoking a proposal does not revoke current access/),
  ).toBeInTheDocument();
});
test("stale errors remove editors until a fresh review", async () => {
  api.put.mockRejectedValue({
    response: { status: 409, data: { message: "Refresh and review again" } },
  });
  render(<AccessModelSettings />);
  await select();
  fireEvent.change(screen.getByLabelText("Profile change reason"), {
    target: { value: "Reviewed descriptive update" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save personnel profile" }),
  );
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("button", { name: "Save personnel profile" }),
  ).not.toBeInTheDocument();
  expect(api.put).toHaveBeenCalledTimes(1);
});

test("explains an empty reviewed role catalogue and provides the organization and policy routes", async () => {
  api.get.mockImplementation(async url => ({
    data: url === "/permissions/access-model" ? directory : {
      ...base,
      roles: [
        { ...roles[0], blocked_reason: "STABLE_CODE_REQUIRED" },
        roles[2],
      ],
    },
  }));
  render(<AccessModelSettings />);
  await select();

  const form = screen.getByRole("form", { name: "Propose access role" });
  expect(within(form).getByLabelText("Access role")).toBeDisabled();
  expect(within(form).getByRole("button", { name: "Save role proposal" })).toBeDisabled();
  expect(within(form).getByRole("status")).toHaveTextContent("No roles are available");
  fireEvent.click(within(form).getByText("Why some access roles are unavailable"));
  expect(within(form).getByText(/Requester · Stable code missing/)).toBeInTheDocument();
  expect(within(form).getByText(/Admin · Not available within reviewed authority/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open organization hierarchy" })).toHaveAttribute("href", "/admin/organization");
  expect(screen.getByRole("link", { name: "Preview approval policies" })).toHaveAttribute("href", "/admin/approval-policies");
  expect(api.post).not.toHaveBeenCalled();
});
