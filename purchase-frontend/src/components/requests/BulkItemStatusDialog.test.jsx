import "../../i18n";
import { act, fireEvent, render, screen } from "@testing-library/react";
import BulkItemStatusDialog from "./BulkItemStatusDialog";
import api from "../../api/axios";
jest.mock("../../api/axios", () => ({ put: jest.fn() }));
const items = [
  { item_id: 11, item_name: "Pump", remaining_quantity: 4 },
  { id: 12, item_name: "Monitor", remaining_quantity: 2 },
  { id: 13, item_name: "Gloves", remaining_quantity: 10 },
];
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const props = () => ({
  items,
  canUpdate: true,
  onClose: jest.fn(),
  onFinished: jest.fn().mockResolvedValue(),
  onBusyChange: jest.fn(),
});
const submit = (status = "not_procured") => {
  fireEvent.change(screen.getByLabelText("Final item status"), {
    target: { value: status },
  });
  fireEvent.change(screen.getByLabelText("Reason / note"), {
    target: { value: "Reviewed final procurement decision" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Apply to selected items" }),
  );
};
beforeEach(() => {
  jest.clearAllMocks();
  api.put.mockResolvedValue({ data: {} });
});
test.each(["completed", "not_procured", "canceled"])(
  "applies %s through the existing endpoint without sending quantity or financial overrides",
  async (status) => {
    const p = props();
    render(<BulkItemStatusDialog {...p} />);
    submit(status);
    await screen.findByText("Updated 3 of 3 selected items.");
    expect(api.put.mock.calls).toEqual(
      items.map((item, index) => [
        `/requested-items/${11 + index}/procurement-status`,
        {
          procurement_status: status,
          procurement_comment: "Reviewed final procurement decision",
        },
      ]),
    );
    expect(p.onFinished).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("button", { name: "Apply to selected items" }),
    ).not.toBeInTheDocument();
  },
);
test("requires a reason and current permission before submitting", () => {
  const p = props();
  const { rerender } = render(<BulkItemStatusDialog {...p} />);
  expect(
    screen.getByRole("button", { name: "Apply to selected items" }),
  ).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reason / note"), {
    target: { value: "   " },
  });
  expect(
    screen.getByRole("button", { name: "Apply to selected items" }),
  ).toBeDisabled();
  rerender(<BulkItemStatusDialog {...p} canUpdate={false} />);
  submit();
  expect(api.put).not.toHaveBeenCalled();
});
test("sends sequential writes, blocks duplicate submissions and cannot dismiss while saving", async () => {
  const first = deferred();
  api.put.mockImplementationOnce(() => first.promise);
  render(<BulkItemStatusDialog {...props()} />);
  submit();
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  fireEvent.submit(
    screen.getByRole("form", { name: "Change selected item status" }),
  );
  expect(api.put).toHaveBeenCalledTimes(1);
  await act(async () => {
    first.resolve({ data: {} });
  });
  await screen.findByText("Updated 3 of 3 selected items.");
  expect(api.put).toHaveBeenCalledTimes(3);
});
test("stops at the first failure, reports partial success and uncertainty, and never retries or sends later items", async () => {
  api.put.mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce({
    response: { status: 409, data: { message: "This request is closed" } },
  });
  const p = props();
  render(<BulkItemStatusDialog {...p} />);
  submit();
  await screen.findByText("Updated 1 of 3 selected items.");
  expect(api.put).toHaveBeenCalledTimes(2);
  expect(
    screen.getByText("Update not confirmed", { exact: false }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Not attempted", { exact: false }),
  ).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("This request is closed");
  expect(
    screen.getByText(/An unconfirmed update may have reached the server/),
  ).toBeInTheDocument();
  expect(p.onFinished).toHaveBeenCalledTimes(1);
});
test("network uncertainty is not automatically retried", async () => {
  api.put.mockRejectedValueOnce(new Error("Network Error"));
  render(<BulkItemStatusDialog {...props()} />);
  submit();
  await screen.findByText("Updated 0 of 3 selected items.");
  expect(api.put).toHaveBeenCalledTimes(1);
});
test("leaving the request stops queued writes after the in-flight update", async () => {
  const first = deferred();
  api.put.mockImplementationOnce(() => first.promise);
  const p = props();
  const { unmount } = render(<BulkItemStatusDialog {...p} />);
  submit();
  unmount();
  await act(async () => {
    first.resolve({ data: {} });
  });
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(p.onFinished).not.toHaveBeenCalled();
});
test("permission loss between writes stops the remaining queue", async () => {
  const first = deferred();
  api.put.mockImplementationOnce(() => first.promise);
  const p = props();
  const { rerender } = render(<BulkItemStatusDialog {...p} />);
  submit();
  rerender(<BulkItemStatusDialog {...p} canUpdate={false} />);
  await act(async () => {
    first.resolve({ data: {} });
  });
  await screen.findByText("Updated 1 of 3 selected items.");
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Permission to update item status is no longer available.",
  );
  expect(screen.getAllByText("Not attempted", { exact: false })).toHaveLength(
    2,
  );
  expect(
    screen.queryByText("Update not confirmed", { exact: false }),
  ).not.toBeInTheDocument();
});
