import i18n from '../i18n';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import RequestDetailWorkspace from './RequestDetailWorkspace';
import api from '../api/axios';
import {getItemMasterReferences,searchGenericItems} from '../api/itemMaster';
jest.mock('../api/axios',()=>({get:jest.fn(),post:jest.fn(),patch:jest.fn()}));
jest.mock('../api/itemMaster',()=>({getItemMasterReferences:jest.fn(),searchGenericItems:jest.fn()}));
jest.mock('../components/ai/AiAssistantDrawer',()=>()=>null);
jest.mock('../components/ai/RequestAiButton',()=>()=>null);
test('approved request exposes the missing resolution workflow from its workspace',async()=>{
  const workspace={request:{id:78,status:'Approved',request_type:'Non-Stock'},items:[{id:12,item_id:12,item_name:'Original wording',requested_quantity:1,purchased_quantity:0,remaining_quantity:1,unit_of_measure:'Piece',request_mode:'free_text',catalog_status:'pending_mapping'}],available_actions:['resolve_item_identity']};
  api.get.mockImplementation(async url=>({data:url.includes('full-details')?workspace:[]}));
  api.post.mockResolvedValue({data:{}});
  getItemMasterReferences.mockResolvedValue({categories:[]});
  searchGenericItems.mockResolvedValue({data:[{id:5,item_code:'GEN-5',generic_name:'Infusion stand',inventory_uom:'EA'}]});
  render(<MemoryRouter initialEntries={['/requests/78']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace />} /></Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button',{name:'Review item identities'}));
  fireEvent.click(screen.getByRole('button',{name:'Resolve identity'}));
  const dialog=screen.getByRole('dialog',{name:'Resolve requested item identity'});
  expect(within(dialog).getByText('Original wording')).toBeInTheDocument();
  fireEvent.click(await within(dialog).findByRole('button',{name:/GEN-5 Infusion stand/}));
  fireEvent.change(within(dialog).getByLabelText('Resolution / referral reason'),{target:{value:'Steward confirmed'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Save identity resolution'}));
  await waitFor(()=>expect(api.post).toHaveBeenCalledWith('/requests/78/items/12/resolve-identity',{generic_item_id:5,reason:'Steward confirmed'}));
});

test('server-provided request action context remains visible when switching detail tabs', async () => {
  api.post.mockClear();
  const workspace = {
    request: { request_id: 79, request_status: 'Approved', next_required_action: 'Review quote', assigned_to_name: 'Ahmed', current_bottleneck: 'Supplier response' },
    items: [], available_actions: [],
  };
  api.get.mockImplementation(async () => ({ data: workspace }));
  render(<MemoryRouter initialEntries={['/requests/79']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace />} /></Routes></MemoryRouter>);
  const context = within(await screen.findByRole('region', { name: /Current request context|operationalWorkspace.actionContext/ }));
  expect(context.getByText('Review quote')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: /^Timeline/ }));
  expect(context.getByText('Review quote')).toBeInTheDocument();
  expect(context.getByText('Ahmed')).toBeInTheDocument();
  expect(context.getByText('Supplier response')).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

test('overview shortcuts switch tabs without requiring mutation permissions', async () => {
 await i18n.changeLanguage('en');
 api.post.mockClear();
 api.get.mockImplementation(async () => ({data:{request:{request_id:80,request_status:'Pending'},items:[],approvals:[],attachments:[],available_actions:[]}}));
 render(<MemoryRouter initialEntries={['/requests/80']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace />} /></Routes></MemoryRouter>);
 fireEvent.click(await screen.findByRole('button',{name:/Review approvals/}));
 expect(screen.getByRole('tab',{name:/^Approvals/})).toHaveAttribute('aria-selected','true');
 expect(screen.queryByRole('button',{name:'Mark Request as Completed'})).not.toBeInTheDocument();
 expect(api.post).not.toHaveBeenCalled();
});

test('item focus and clear filters work without enabling procurement mutations', async () => {
 await i18n.changeLanguage('en');
 api.post.mockClear();
 const items=[{item_id:1,item_name:'Pump',requested_quantity:3,purchased_quantity:1,remaining_quantity:2,generic_item_id:11,procurement_status:'pending'}, {item_id:2,item_name:'Rejected stand',requested_quantity:2,purchased_quantity:0,remaining_quantity:2,approval_status:'Rejected'}];
 api.get.mockImplementation(async () => ({data:{request:{request_id:81,request_status:'Pending'},items,available_actions:[]}}));
 render(<MemoryRouter initialEntries={['/requests/81']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace />} /></Routes></MemoryRouter>);
 fireEvent.click(await screen.findByRole('tab',{name:/^Items/}));
 fireEvent.click(screen.getByRole('button',{name:'Remaining quantity 1'}));
 expect(screen.getByText('Pump')).toBeInTheDocument();
 expect(screen.queryByText('Rejected stand')).not.toBeInTheDocument();
 fireEvent.change(screen.getByRole('searchbox',{name:'Search items'}),{target:{value:'missing'}});
 expect(screen.getByText('No items match the current filters.')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Clear item filters'}));
 expect(screen.getByText('Rejected stand')).toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Register'})).not.toBeInTheDocument();
 expect(api.post).not.toHaveBeenCalled();
});

test('approval filters stay read-only in the request workspace', async () => {
 await i18n.changeLanguage('en'); api.post.mockClear();
 api.get.mockImplementation(async () => ({data:{request:{request_id:82},items:[],available_actions:[],approvals:[{approval_id:1,status:'Pending',is_active:true,approver_name:'Ahmed'},{approval_id:2,status:'Approved',approver_name:'Sara'}]}}));
 render(<MemoryRouter initialEntries={['/requests/82']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace />} /></Routes></MemoryRouter>);
 fireEvent.click(await screen.findByRole('tab',{name:/^Approvals/}));
 fireEvent.click(screen.getByRole('button',{name:'Decisions 1'}));
 expect(screen.queryByText('Ahmed')).not.toBeInTheDocument();
 expect(screen.getByText('Sara')).toBeInTheDocument();
 expect(api.post).not.toHaveBeenCalled();
});

test('Arabic workspace translates procurement controls without changing original UOM or API quantities', async () => {
 await i18n.changeLanguage('ar');
 api.post.mockClear();
 const workspace={request:{request_id:90,request_status:'Submitted',approval_status:'Pending',current_bottleneck:'Approval level 3',next_required_action:'Awaiting Hassanin approval'},items:[{item_id:12,item_name:'Hook',requested_quantity:30,purchased_quantity:0,remaining_quantity:30,unit_of_measure:'Piece',request_mode:'approved_free_text_exception'}],available_actions:['register_procurement_entry']};
 api.get.mockImplementation(async url=>({data:url.includes('full-details')?workspace:[]}));
 api.post.mockResolvedValue({data:{}});
 render(<MemoryRouter initialEntries={['/requests/90']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace />} /></Routes></MemoryRouter>);
 fireEvent.click(await screen.findByRole('button',{name:'تسجيل عملية شراء'}));
 expect(screen.getByText('تسجيل حركة شراء')).toBeInTheDocument();
 expect(screen.getByText('وحدة قياس الشراء')).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('الكمية المشتراة'),{target:{value:'2'}});
 fireEvent.change(screen.getByLabelText('تكلفة وحدة الشراء'),{target:{value:'25'}});
 fireEvent.click(screen.getByRole('button',{name:'حفظ الحركة'}));
 await waitFor(()=>expect(api.post).toHaveBeenCalledWith('/requests/90/items/12/procurement-events',expect.objectContaining({procurement_quantity:2,procurement_unit_of_measure:'Piece',units_per_package:1})));
 await act(async()=>{await i18n.changeLanguage('en');});
});

test.each([
 [false, true, 0, false, /Fully purchasing the items does not complete delivery/],
 [false, true, 1, false, /pending technical inspection/],
 [false, false, 0, false, /Required approvals/],
 [false, true, 0, true, /evidence is inconsistent/],
 [true, true, 0, false, null],
])('completion button follows verified readiness, not fully purchased quantities (%s,%s,%s,%s)',async(canComplete,approved,pendingInspection,evidenceGap,reason)=>{
 await i18n.changeLanguage('en');
 const workspace={request:{request_id:1463,request_status:'Fully Procured',procurement_status:'Fully Procured',approval_status:'Approved'},items:[{item_id:12,item_name:'Blanket',requested_quantity:30,purchased_quantity:30,remaining_quantity:0,procurement_status:'purchased'}],completion:{can_complete:canComplete,approved_demand:approved,legacy_inspection_pending_count:pendingInspection,evidence_gap:evidenceGap,items:[]},available_actions:['mark_request_completed']};
 api.get.mockImplementation(async url=>({data:url.includes('full-details')?workspace:[]}));
 render(<MemoryRouter initialEntries={['/requests/1463']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace/>}/></Routes></MemoryRouter>);
 const button=await screen.findByRole('button',{name:'Mark Completed'});
 expect(button.disabled).toBe(!canComplete);
 expect(button.getAttribute('aria-describedby')).toBe(canComplete ? null : 'request-completion-blocker');
 expect(screen.queryByText(reason || /Fully purchasing the items does not complete delivery/) === null).toBe(canComplete);
 expect(screen.queryByText('Partially Procured')).not.toBeInTheDocument();
});


test('final legacy decisions expose reviewed closure without claiming delivery',async()=>{
 await i18n.changeLanguage('en');
 const closure={can_close:true,snapshot:'a'.repeat(64),items:[{id:1,item_name:'Biopsy tray',quantity:'5',purchased_quantity:'1',procurement_status:'completed',unit_of_measure:'Piece'},{id:2,item_name:'Declined ampoule',quantity:'50',purchased_quantity:'0',procurement_status:'not_procured',unit_of_measure:'Piece'}]};
 const workspace={request:{request_id:800,request_status:'Partially Procured',approval_status:'Approved'},items:[],completion:{can_complete:false,approved_demand:true,final_disposition_closure:closure,items:[]},available_actions:['mark_request_completed']};
 let closed=false;
 api.get.mockImplementation(async url=>({data:url.includes('full-details')?(closed?{...workspace,request:{...workspace.request,request_status:'Closed'},available_actions:[],completion:{...workspace.completion,final_disposition_closure:{can_close:false},stored_status:'Closed',legacy_completion_without_fulfillment:true}}:workspace):[]}));
 api.patch.mockImplementation(async()=>{closed=true;return {data:{status:'Closed'}};});
 const prompt=jest.spyOn(window,'prompt').mockReturnValue('Final decisions reviewed; outstanding quantities are not supplied.');
 render(<MemoryRouter initialEntries={['/requests/800']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace/>}/></Routes></MemoryRouter>);
 const buttons=await screen.findAllByRole('button',{name:'Close with exceptions'});
 expect(buttons[0]).toBeEnabled();
 fireEvent.click(buttons[0]);
 await waitFor(()=>expect(api.patch).toHaveBeenCalledWith('/requests/800/mark-completed',{resolution:'final_dispositions',reason:'Final decisions reviewed; outstanding quantities are not supplied.',snapshot:'a'.repeat(64)}));
 expect(prompt.mock.calls[0][0]).toContain('1/5 Piece');
 await screen.findByText('Closed');
 expect(screen.queryByRole('button',{name:'Close with exceptions'})).not.toBeInTheDocument();
 expect(screen.getByText(/Outstanding or unverified fulfillment remains recorded/)).toBeInTheDocument();
 prompt.mockRestore();
});

test.each([null,'short'])('cancelled or insufficient closure reason does not submit (%s)',async reason=>{
 jest.clearAllMocks();await i18n.changeLanguage('en');
 const workspace={request:{request_id:800},items:[],completion:{can_complete:false,items:[],final_disposition_closure:{can_close:true,snapshot:'b'.repeat(64),items:[]}},available_actions:['mark_request_completed']};
 api.get.mockImplementation(async url=>({data:url.includes('full-details')?workspace:[]}));
 const prompt=jest.spyOn(window,'prompt').mockReturnValue(reason),alert=jest.spyOn(window,'alert').mockImplementation(()=>{});
 render(<MemoryRouter initialEntries={['/requests/800']}><Routes><Route path="/requests/:requestId" element={<RequestDetailWorkspace/>}/></Routes></MemoryRouter>);
 fireEvent.click((await screen.findAllByRole('button',{name:'Close with exceptions'}))[0]);
 expect(api.patch).not.toHaveBeenCalled();
 prompt.mockRestore();alert.mockRestore();
});
