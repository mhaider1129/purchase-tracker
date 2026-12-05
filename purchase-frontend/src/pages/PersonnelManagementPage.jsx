import React, {useCallback,useEffect,useState} from "react";
import api from "../api/axios";
import useUiTranslation from "../utils/useUiTranslation";

const defaultForm=()=>({display_name_en:"",display_name_ar:"",engagement_type:"EMPLOYEE",
  valid_from:new Date().toISOString().slice(0,10),reason:""});
export default function PersonnelManagementPage(){
  const tr=useUiTranslation();
  const [context,setContext]=useState(null),[items,setItems]=useState([]);
  const [cursor,setCursor]=useState("0"),[history,setHistory]=useState([]);
  const [next,setNext]=useState(null),[form,setForm]=useState(defaultForm);
  const [showForm,setShowForm]=useState(false),[busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const load=useCallback(async(activeCursor="0")=>{
    setLoading(true);setError("");
    try{
      const [ctx,result]=await Promise.all([api.get("/personnel/context"),
        api.get("/personnel",{params:{limit:25,after:activeCursor}})]);
      setContext(ctx.data);setItems(result.data.items||[]);setNext(result.data.nextCursor);
    }catch(e){setContext(null);setItems([]);setError(e.response?.data?.message||"Personnel service unavailable. Confirm the development schema and permissions.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{load(cursor);},[cursor,load]);
  const submit=async(event)=>{
    event.preventDefault();if(busy||!context)return;
    setBusy(true);setError("");setNotice("");
    try{
      const payload={...form,display_name_en:form.display_name_en.trim()||null,
        display_name_ar:form.display_name_ar.trim()||null,institute_id:context.institute_id};
      const response=await api.post("/personnel",payload);
      setNotice("Personnel registered: PER-"+String(response.data.person.personnel_number).padStart(6,"0"));
      setForm(defaultForm());setShowForm(false);setCursor("0");setHistory([]);await load("0");
    }catch(e){setError(e.response?.data?.message||"Registration failed. No changes were confirmed.");}
    finally{setBusy(false);}
  };
  const input="w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 dark:text-slate-900";
  return <main className="mx-auto max-w-6xl space-y-5 p-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">{tr("Personnel Management")}</h1>
        <p className="text-sm text-slate-600">{tr("Governance / Personnel directory")}</p></div>
      <button type="button" disabled={!context||loading} onClick={()=>setShowForm(x=>!x)}
        className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
        {showForm?tr("Close registration"):tr("Register personnel")}</button>
    </header>
    <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
      {tr("Development only. Registration does not grant login access, roles, positions, clinical authority, or request approvals.")}
    </p>
    {context&&<p className="rounded-lg border p-3 text-sm">
      {tr("Authorized institute")}: {context.institute_name||context.institute_id} (#{context.institute_id})
    </p>}
    {error&&<p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}
    {notice&&<p role="status" className="rounded bg-green-50 p-3 text-green-800">{notice}</p>}
    {showForm&&context&&<form onSubmit={submit} className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold">{tr("New personnel")}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block text-sm">{tr("English name")}
          <input maxLength={200} className={input} value={form.display_name_en}
            onChange={e=>setForm({...form,display_name_en:e.target.value})}/></label>
        <label className="block text-sm">{tr("Arabic name")}
          <input maxLength={200} dir="rtl" className={input} value={form.display_name_ar}
            onChange={e=>setForm({...form,display_name_ar:e.target.value})}/></label>
        <label className="block text-sm">{tr("Engagement type")}
          <select className={input} value={form.engagement_type} onChange={e=>setForm({...form,engagement_type:e.target.value})}>
            {["EMPLOYEE","CONTRACTOR","CONSULTANT","VISITING","OTHER"].map(x=><option key={x} value={x}>{x}</option>)}
          </select></label>
        <label className="block text-sm">{tr("Affiliation start date")}
          <input required type="date" className={input} value={form.valid_from}
            onChange={e=>setForm({...form,valid_from:e.target.value})}/></label>
      </div>
      <label className="block text-sm">{tr("Registration reason (10-500 characters)")}
        <textarea required minLength={10} maxLength={500} className={input} rows={2} value={form.reason}
          onChange={e=>setForm({...form,reason:e.target.value})}/></label>
      <button type="submit" disabled={busy||(!form.display_name_en.trim()&&!form.display_name_ar.trim())||form.reason.trim().length<10}
        className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
        {busy?tr("Saving..."):tr("Register")}</button>
    </form>}
    <section className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">{tr("Personnel directory")}</h2>
        <button type="button" onClick={()=>load(cursor)} className="rounded border px-3 py-1 text-sm" disabled={loading}>{tr("Refresh")}</button>
      </div>
      {loading?<p role="status">{tr("Loading...")}</p>:
       <div className="overflow-x-auto"><table className="min-w-full text-left text-sm">
        <thead className="border-b bg-slate-100"><tr>
          {["Personnel number","Name","Status"].map(x=><th key={x} className="p-3">{tr(x)}</th>)}
        </tr></thead>
        <tbody>{items.map(p=><tr key={p.id} className="border-b">
          <td className="p-3 font-mono">PER-{String(p.personnel_number).padStart(6,"0")}</td>
          <td className="p-3">{p.display_name_en||p.display_name_ar}{p.display_name_en&&p.display_name_ar?<span className="block text-xs text-slate-600" dir="rtl">{p.display_name_ar}</span>:null}</td>
          <td className="p-3">{p.status}</td>
        </tr>)}</tbody>
       </table>{!items.length&&<p className="p-4 text-slate-500">{tr("No personnel registered for your institute.")}</p>}</div>}
      <div className="mt-3 flex items-center gap-3">
        <button type="button" disabled={!history.length||loading} className="rounded border px-3 py-1 disabled:opacity-40" onClick={()=>{
          const h=[...history];const previous=h.pop();setHistory(h);setCursor(previous);
        }}>{tr("Previous")}</button>
        <button type="button" disabled={!next||loading} className="rounded border px-3 py-1 disabled:opacity-40" onClick={()=>{
          setHistory(h=>[...h,cursor]);setCursor(next);
        }}>{tr("Next")}</button>
      </div>
    </section>
  </main>;
}
