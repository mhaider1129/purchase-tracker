import "../i18n";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import RequestDetailWorkspace from "./RequestDetailWorkspace";
import api from "../api/axios";
jest.mock("../api/axios", () => ({ get: jest.fn(), put: jest.fn() }));
jest.mock("../components/ai/AiAssistantDrawer", () => () => null);
jest.mock("../components/ai/RequestAiButton", () => () => null);
const items = [
  {
    item_id: 31,
    item_name: "Pump",
    requested_quantity: 10,
    supplier_name: "North Medical",
    purchased_quantity: 1,
    remaining_quantity: 4,
  },
  {
    id: 32,
    item_name: "Monitor",
    requested_quantity: 2,
    supplier_name: "North Medical",
    remaining_quantity: 2,
  },
  {
    id: 33,
    item_name: "Rejected line",
    approval_status: "Rejected",
    remaining_quantity: 3,
  },
];
function mount(allowed = true, workspace = {}) {
  const data = {
    request: { request_id: 800, request_status: "Approved" },
    items,
    available_actions: allowed ? ["mark_item_unable_to_procure"] : [],
    ...workspace,
  };
  api.get.mockImplementation(async (url) => ({
    data: url.includes("full-details")
      ? {
          ...data,
          request: {
            ...data.request,
            request_id: Number(url.match(/requests\/(\d+)/)[1]),
          },
        }
      : [],
  }));
  render(
    <MemoryRouter initialEntries={["/requests/800"]}>
      <Link to="/requests/801">Open another request</Link>
      <Link to="/requests/800">Return to original request</Link>
      <Routes>
        <Route
          path="/requests/:requestId"
          element={<RequestDetailWorkspace />}
        />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  api.put.mockResolvedValue({ data: {} });
});
async function openItems() {
  fireEvent.click(await screen.findByRole("tab", { name: /^Items/ }));
}
test("selects only visible eligible lines, supports mixed selection, and clears selection when filters change", async () => {
  mount();
  await openItems();
  const all = screen.getByRole("checkbox", {
    name: "Select all visible eligible items",
  });
  expect(
    screen.getByRole("checkbox", { name: "Select Rejected line (#33)" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select Pump (#31)" }));
  expect(all.indeterminate).toBe(true);
  fireEvent.click(all);
  expect(screen.getByText("2 items selected")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Item", exact: true }));
  expect(
    screen.getByRole("checkbox", { name: "Select Pump (#31)" }),
  ).toBeChecked();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search items" }), {
    target: { value: "Pump" },
  });
  await screen.findByText("0 items selected");
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select all visible eligible items" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Change selected item status" }),
  );
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText(/Pump \(#31\)/)).toBeInTheDocument();
  expect(within(dialog).queryByText(/Monitor \(#32\)/)).not.toBeInTheDocument();
});
test("sorts quantities numerically and combines column filters with visible selection", async () => {
  mount();
  await openItems();
  const requestedHeader = screen.getByRole("columnheader", { name: "Requested" });
  const requested = within(requestedHeader).getByRole("button", { name: "Requested" });
  const order = () => screen.getAllByRole("checkbox", { name: /^Select .*\(#/ }).map(input => input.getAttribute("aria-label"));

  fireEvent.click(requested);
  expect(requestedHeader).toHaveAttribute("aria-sort", "ascending");
  expect(order()).toEqual(["Select Monitor (#32)", "Select Pump (#31)", "Select Rejected line (#33)"]);
  fireEvent.click(requested);
  expect(requestedHeader).toHaveAttribute("aria-sort", "descending");
  expect(order()).toEqual(["Select Pump (#31)", "Select Monitor (#32)", "Select Rejected line (#33)"]);
  fireEvent.click(requested);
  expect(requestedHeader).not.toHaveAttribute("aria-sort");

  const all = screen.getByRole("checkbox", { name: "Select all visible eligible items" });
  fireEvent.click(all);
  fireEvent.change(screen.getByRole("searchbox", { name: "Filter by Supplier" }), { target: { value: "north" } });
  expect(order()).toEqual(["Select Pump (#31)", "Select Monitor (#32)"]);
  expect(screen.getByText("0 items selected")).toBeInTheDocument();

  fireEvent.change(screen.getByRole("spinbutton", { name: "Filter by Requested" }), { target: { value: "2" } });
  expect(order()).toEqual(["Select Monitor (#32)"]);
  fireEvent.click(all);
  expect(screen.getByText("1 items selected")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear item filters" }));
  expect(order()).toEqual(["Select Pump (#31)", "Select Monitor (#32)", "Select Rejected line (#33)"]);
  expect(screen.getByText("0 items selected")).toBeInTheDocument();
});

test("submits exactly the selected IDs, refreshes once, clears selection and preserves single-item actions", async () => {
  mount();
  await openItems();
  expect(
    screen.getAllByRole("button", { name: "Close as Completed" }),
  ).toHaveLength(2);
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select all visible eligible items" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Change selected item status" }),
  );
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Final item status"), {
    target: { value: "canceled" },
  });
  fireEvent.change(within(dialog).getByLabelText("Reason / note"), {
    target: { value: "These lines are no longer required" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Apply to selected items" }),
  );
  await within(dialog).findByText("Updated 2 of 2 selected items.");
  await waitFor(() =>
    expect(
      api.get.mock.calls.filter(
        ([url]) => url === "/requests/800/full-details",
      ),
    ).toHaveLength(2),
  );
  expect(api.put.mock.calls.map(([url]) => url)).toEqual([
    "/requested-items/31/procurement-status",
    "/requested-items/32/procurement-status",
  ]);
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(screen.getByText("0 items selected")).toBeInTheDocument();
});
test("view-only users do not receive bulk selection or status controls", async () => {
  mount(false);
  await openItems();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Change selected item status" }),
  ).not.toBeInTheDocument();
  expect(api.put).not.toHaveBeenCalled();
});

test("leaving and returning to a request cannot reopen a stale reviewed batch", async () => {
  mount();
  await openItems();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select all visible eligible items" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Change selected item status" }),
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Open another request" }));
  await screen.findByText("Request #801");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("link", { name: "Return to original request" }),
  );
  await screen.findByText("Request #800");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText("0 items selected")).toBeInTheDocument();
  expect(api.put).not.toHaveBeenCalled();
});
test("recovering from a failed post-save refresh cannot offer the previous batch again", async () => {
  mount();
  await openItems();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select Pump (#31)" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Change selected item status" }),
  );
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Reason / note"), {
    target: { value: "Reviewed final item decision" },
  });
  api.get.mockRejectedValueOnce(new Error("Refresh failed"));
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Apply to selected items" }),
  );
  await screen.findByText("Unable to open request");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("Request #800");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText("0 items selected")).toBeInTheDocument();
  expect(api.put).toHaveBeenCalledTimes(1);
});

test("shows the server's reason when stock procurement registration is unavailable", async () => {
  mount(false, { own_stock_procurement_block: "approval_pending" });
  await openItems();
  expect(screen.getByText("Procurement registration opens after all request approvals are complete.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Register", exact: true })).not.toBeInTheDocument();
});
