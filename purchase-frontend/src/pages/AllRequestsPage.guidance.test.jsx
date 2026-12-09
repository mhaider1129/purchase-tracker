import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import i18n from "../i18n";
import api from "../api/axios";
import AllRequestsPage from "./AllRequestsPage";

jest.mock("../api/axios", () => ({
  get: jest.fn(),
  post: jest.fn(),
  patch: jest.fn(),
}));
jest.mock("../hooks/useCurrentUser", () => () => ({
  user: { role: "Requester", permissions: [] },
}));

beforeEach(async () => {
  jest.clearAllMocks();
  localStorage.clear();
  await i18n.changeLanguage("en");
});
const mount = () =>
  render(
    <MemoryRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AllRequestsPage />
    </MemoryRouter>,
  );

test("keeps progress visible in detailed and summary views without exposing restricted actions", async () => {
  const requests = [
    {
      id: 42,
      request_type: "IT",
      status: "Approved",
      justification: "Clinical workstation",
      assigned_user_name: "Ahmed",
      assigned_user_role: "SCM",
      created_at: "2026-10-01T10:00:00Z",
    },
  ];
  api.get.mockImplementation((url) =>
    Promise.resolve({
      data: url === "/requests" ? { data: requests, total: 1 } : [],
    }),
  );
  mount();
  const guidance = await screen.findByRole("region", {
    name: "Request progress and next action",
  });
  expect(within(guidance).getByText("Ahmed (SCM)")).toBeTruthy();
  expect(
    within(guidance).getByText(/Follow procurement progress/),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Summary" }));
  expect(
    screen.getByRole("region", { name: "Request progress and next action" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Open Workspace" }).getAttribute("href"),
  ).toBe("/requests/42");
  expect(
    screen.queryByRole("button", { name: "Delete Permanently" }),
  ).toBeNull();
  expect(screen.queryByRole("button", { name: "Remind Approver" })).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
  expect(api.patch).not.toHaveBeenCalled();
});

test("empty-state clear filters reloads the list with cleared API parameters", async () => {
  api.get.mockImplementation((url) =>
    Promise.resolve({
      data: url === "/requests" ? { data: [], total: 0 } : [],
    }),
  );
  mount();
  await screen.findByText(/No requests found for the selected filters/);
  fireEvent.change(
    screen.getByPlaceholderText("ID, requester, project, or keyword"),
    { target: { value: "missing" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  await waitFor(() =>
    expect(
      api.get.mock.calls.some(
        ([url, options]) =>
          url === "/requests" && options.params.search === "missing",
      ),
    ).toBe(true),
  );
  await screen.findByText(/No requests found for the selected filters/);
  api.get.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() =>
    expect(
      api.get.mock.calls.some(
        ([url, options]) => url === "/requests" && options.params.search === "",
      ),
    ).toBe(true),
  );
});

test('Arabic filters preserve canonical request-type values sent to the API', async () => {
  await i18n.changeLanguage('ar');
  api.get.mockImplementation((url) => Promise.resolve({ data: url === '/requests' ? { data: [], total: 0 } : [] }));
  mount();
  await screen.findByRole('heading', { name: 'البحث عن الطلبات' });
  fireEvent.click(screen.getByRole('button', { name: 'المزيد من عوامل التصفية' }));
  expect(screen.getByText('جميع المراحل الحالية')).toBeInTheDocument();
  expect(screen.getByText('مرجع الصيانة')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('نوع الطلب'), { target: { value: 'Medical Device' } });
  fireEvent.click(screen.getByRole('button', { name: 'تطبيق عوامل التصفية' }));
  await waitFor(() => expect(api.get.mock.calls.some(([url, options]) => url === '/requests' && options.params.request_type === 'Medical Device')).toBe(true));
});

test('historically fully purchased request displays full purchasing progress rather than fulfillment completion',async()=>{
 api.get.mockImplementation(async url=>({data:url==='/requests'?{data:[{id:1463,status:'Fully Procured',request_type:'Non-Stock',assigned_to:7,assigned_user_name:'Buyer'}],total:1}:[]}));
 mount();
 const guidance=await screen.findByRole('region',{name:'Request progress and next action'});
 expect(within(guidance).getByText('Fully Procured')).toBeInTheDocument();
 expect(within(guidance).queryByText('Partially Procured')).not.toBeInTheDocument();
 expect(within(guidance).queryByText('Completed')).not.toBeInTheDocument();
});

test('closed exception requests show history guidance and ignore stale procurement instructions',async()=>{
 api.get.mockImplementation(async url=>({data:url==='/requests'?{data:[{id:800,status:'Closed',request_type:'Non-Stock',assigned_to:7,next_required_action:'Register procurement progress',current_approver_role:'SCM'}],total:1}:[]}));
 mount();const guidance=await screen.findByRole('region',{name:'Request progress and next action'});
 expect(within(guidance).getByText('Closed')).toBeInTheDocument();
 expect(within(guidance).getByText(/Request closed. Open the workspace/)).toBeInTheDocument();
 expect(within(guidance).queryByText('Register procurement progress')).not.toBeInTheDocument();
});

test("keeps fully procured urgent requests in normal order with completed requests", async () => {
  const common = { request_type: "IT Item", status: "Approved" };
  const requests = [
    { ...common, id: 10 },
    { ...common, id: 11, status: "Fully Procured", is_urgent: true },
    { ...common, id: 12, status: "Completed", is_urgent: true },
    { ...common, id: 13, status: "Partially Procured", is_urgent: true },
  ];
  api.get.mockImplementation(async url => ({
    data: url === "/requests" ? { data: requests, total: requests.length } : [],
  }));

  mount();
  await screen.findAllByRole("link", { name: "Open Workspace" });
  expect(screen.getAllByRole("link", { name: "Open Workspace" }).map(link => link.getAttribute("href")))
    .toEqual(["/requests/13", "/requests/10", "/requests/11", "/requests/12"]);
  expect(screen.getAllByText("Urgent", { exact: true })).toHaveLength(1);
});

test("accounts for every matching request using status totals across pages", async () => {
  api.get.mockImplementation((url) => Promise.resolve({
    data: url === "/requests" ? {
      data: [],
      total: 1450,
      status_summary: [
        { status: "approved", count: 264, urgent: 10 },
        { status: "pending", count: 250, urgent: 4 },
        { status: "completed", count: 800, urgent: 0 },
        { status: "available_in_stock", count: 50, urgent: 0 },
        { status: "rejected", count: 48, urgent: 0 },
        { status: "canceled", count: 18, urgent: 0 },
        { status: "closed", count: 15, urgent: 0 },
        { status: "fully_procured", count: 4, urgent: 0 },
        { status: null, count: 1, urgent: 0 },
      ],
    } : [],
  }));
  mount();
  const overview = within(screen.getByRole("region", { name: "Request overview" }));
  await overview.findByText("1,450");
  expect(overview.getAllByRole("definition").reduce(
    (total, cell) => total + Number(cell.textContent.replace(/,/g, "")), 0,
  )).toBe(1450);
  expect(overview.getAllByRole("term").map(term => term.textContent)).toEqual([
    "Pending", "Approved", "Completed", "Rejected", "Cancelled", "Closed", "Fully Procured", "Unknown Status",
  ]);
  expect(overview.getAllByRole("definition").map(cell => cell.textContent)).toEqual([
    "250", "264", "850", "48", "18", "15", "4", "1",
  ]);
  expect(overview.getByText("14")).toBeInTheDocument();
  expect(api.get.mock.calls.filter(([url]) => url === "/requests")).toEqual([
    ["/requests", { params: expect.objectContaining({ include_status_summary: true, limit: 10 }) }],
  ]);
});
