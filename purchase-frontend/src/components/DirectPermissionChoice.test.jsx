import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import DirectPermissionChoice from "./DirectPermissionChoice";
jest.mock("../utils/useUiTranslation", () => () => (s) => s);
const permission = {
  code: "requests.view-all",
  name: "View requests",
  description: "Request read access",
};
const breakdown = {
  can_edit: true,
  permissions: [permission.code],
  editable_permissions: [permission.code],
  inherited_permissions: [permission.code],
  implicit_permissions: [],
  sources: [{ code: permission.code, role_name: "Readers" }],
};
test("inherited access is displayed without silently selecting a direct grant", () => {
  const onToggle = jest.fn();
  render(
    <DirectPermissionChoice
      permission={permission}
      selected={false}
      breakdown={breakdown}
      onToggle={onToggle}
    />,
  );
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.getByText(/Effective access.*Yes/)).toBeInTheDocument();
  expect(screen.getByText(/Inherited from role.*Readers/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(onToggle).toHaveBeenCalledWith(permission.code);
});
test("direct and inherited overlap stays visible", () => {
  render(
    <DirectPermissionChoice
      permission={permission}
      selected
      breakdown={breakdown}
    />,
  );
  expect(screen.getByRole("checkbox")).toBeChecked();
  expect(screen.getByText(/Removing a direct grant/)).toBeInTheDocument();
});
test("unconfigured or outside-envelope choices cannot be changed", () => {
  const onToggle = jest.fn();
  render(
    <DirectPermissionChoice
      permission={permission}
      selected={false}
      breakdown={{ ...breakdown, editable_permissions: [] }}
      onToggle={onToggle}
    />,
  );
  expect(screen.getByRole("checkbox")).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(onToggle).not.toHaveBeenCalled();
});
test("implicit administrator access is never a direct checkbox grant", () => {
  render(
    <DirectPermissionChoice
      permission={permission}
      selected={false}
      breakdown={{
        ...breakdown,
        can_edit: false,
        inherited_permissions: [],
        implicit_permissions: [permission.code],
      }}
    />,
  );
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.getByRole("checkbox")).toBeDisabled();
  expect(screen.getByText(/Implicit administrator/)).toBeInTheDocument();
});

test("unsaved edits show projected access separately from current effective access", () => {
  render(
    <DirectPermissionChoice
      permission={permission}
      selected={true}
      breakdown={{ ...breakdown, permissions: [], inherited_permissions: [] }}
    />,
  );
  expect(screen.getByText(/Effective access.*No/)).toBeInTheDocument();
  expect(
    screen.getByText(/Effective access after save.*Yes/),
  ).toBeInTheDocument();
});
