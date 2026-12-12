import React from "react";
import { render, screen, within } from "@testing-library/react";
import api from "../api/axios";
import "../i18n";
import CompletedAssignedRequestsPage from "./CompletedAssignedRequestsPage";

jest.mock("../api/axios", () => ({ get: jest.fn() }));

test("shows procurement outcomes even if the completion report says awaiting procurement", async () => {
  const completion = { category: "awaiting_procurement" };
  api.get.mockResolvedValue({
    data: { data: [
      { id: 1576, status: "Completed", fully_procured: true, assigned_procurement_finalized: true, completion },
      { id: 1577, status: "Partially Procured", fully_procured: false, assigned_procurement_finalized: true, completion },
      { id: 1578, status: "Closed", fully_procured: false, completion },
    ] },
  });
  render(<CompletedAssignedRequestsPage />);

  await screen.findByText("Fully Procured");
  const cards = screen.getAllByRole("article");
  expect(within(cards[0]).getByText("Fully Procured")).toBeInTheDocument();
  expect(within(cards[1]).getByText("Procurement finalized")).toBeInTheDocument();
  expect(within(cards[2]).getByText("Closed")).toBeInTheDocument();
  expect(screen.queryByText("Awaiting procurement")).not.toBeInTheDocument();
});
