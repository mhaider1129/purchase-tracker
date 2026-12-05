import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import api from "../api/axios";
import PersonnelManagementPage from "./PersonnelManagementPage";

jest.mock("../api/axios", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("../utils/useUiTranslation", () => () => (key) => key);

test("renders personnel context and directory data, then registers in the server-provided institute", async () => {
  const person = {
    id: "person",
    personnel_number: "7",
    display_name_en: "Fixture person",
    status: "ACTIVE",
  };
  api.get.mockImplementation(async (url) => ({
    data: url === "/personnel/context"
      ? { institute_id: 1, institute_name: "Fixture institute", can_register: true }
      : { items: [person], nextCursor: null },
  }));
  api.post.mockResolvedValue({
    data: { success: true, person, affiliation: { id: "affiliation", status: "ACTIVE" } },
  });

  render(
    <MemoryRouter initialEntries={["/admin/personnel"]}>
      <Routes>
        <Route path="/admin/personnel" element={<PersonnelManagementPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByText("Fixture person")).toBeInTheDocument();
  expect(screen.getByText(/Fixture institute/)).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith("/personnel", { params: { limit: 25, after: "0" } });

  fireEvent.click(screen.getByRole("button", { name: "Register personnel" }));
  fireEvent.change(screen.getByLabelText("English name"), { target: { value: "New person" } });
  fireEvent.change(screen.getByLabelText(/Registration reason/), { target: { value: "Development fixture" } });
  fireEvent.click(screen.getByRole("button", { name: "Register", exact: true }));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/personnel", expect.objectContaining({
    institute_id: 1,
    display_name_en: "New person",
    display_name_ar: null,
    engagement_type: "EMPLOYEE",
    reason: "Development fixture",
  })));
  expect(await screen.findByText("Personnel registered: PER-000007")).toBeInTheDocument();
});
