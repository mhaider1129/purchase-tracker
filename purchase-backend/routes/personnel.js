"use strict";
// Development-only personnel module. Never changes legacy role or request authority.
const express = require("express");
const pool = require("../config/db");
const withTransaction = require("../utils/withTransaction");
const { getPermissionsForUserId } = require("../utils/permissionService");
const { listPersonnel } = require("../repositories/personnelRepository");
const { createService } = require("../services/personnelService");
const router = express.Router();
const fail = (statusCode, code, message) => Object.assign(new Error(message), {statusCode,code});
const enabled = () => {
  if (process.env.PERSONNEL_GOVERNANCE_ENABLED !== "true" || process.env.NODE_ENV === "production") return false;
  // Test suites use an in-memory database fixture and never reach a real cluster.
  if (process.env.NODE_ENV === "test" && process.env.JEST_WORKER_ID) return true;
  const ref=process.env.PERSONNEL_DEV_PROJECT_REF;
  if (!/^[a-z0-9]{20}$/.test(ref||"") || ref==="ytzvnbwrgvkkixtgnjcg") return false;
  try {
    const url=new URL(process.env.DATABASE_URL);
    const host=url.hostname.toLowerCase(),user=decodeURIComponent(url.username);
    return host===`db.${ref}.supabase.co` ||
      (host.endsWith(".pooler.supabase.com") && user===`postgres.${ref}`);
  } catch (_) {return false;}
};
async function actorScope(db, actorId, instituteId) {
  const actor = (await db.query(
    "SELECT id,institute_id,is_active FROM public.users WHERE id=$1", [actorId]
  )).rows[0];
  if (!actor?.is_active || !Number.isInteger(actor.institute_id))
    throw fail(403,"PERSONNEL_DENIED","Active institute account required");
  // Provisional strict bootstrap: existing permission administrators only.
  // No new permission or automatic grants are provisioned by this module.
  const effective = await getPermissionsForUserId(actor.id, db);
  if (!effective.permissions.includes("permissions.manage"))
    throw fail(403,"PERSONNEL_DENIED","Explicit permission management authority required");
  if (instituteId != null && actor.institute_id !== instituteId)
    throw fail(403,"PERSONNEL_SCOPE_DENIED","Cross-institute registration is not enabled");
  return actor.institute_id;
}
async function assertReady(db) {
  const q = await db.query(`SELECT
    to_regclass('wici_personnel.personnel') IS NOT NULL AS personnel,
    to_regclass('wici_personnel.personnel_affiliations') IS NOT NULL AS affiliations,
    to_regclass('wici_personnel.personnel_events') IS NOT NULL AS events,
    CASE WHEN to_regnamespace('wici_personnel') IS NULL THEN false
      ELSE has_schema_privilege(current_user,'wici_personnel','USAGE') END AS schema_allowed`);
  const s = q.rows[0];
  if (!s?.personnel || !s.affiliations || !s.events || !s.schema_allowed)
    throw fail(503,"PERSONNEL_SCHEMA_REQUIRED","Personnel development schema not installed or accessible");
  const p=await db.query(`SELECT
    (has_table_privilege(current_user,'wici_personnel.personnel','SELECT') AND has_table_privilege(current_user,'wici_personnel.personnel','INSERT')) AS person,
    (has_table_privilege(current_user,'wici_personnel.personnel_affiliations','SELECT') AND has_table_privilege(current_user,'wici_personnel.personnel_affiliations','INSERT')) AS affiliation,
    (has_table_privilege(current_user,'wici_personnel.personnel_events','INSERT') AND has_column_privilege(current_user,'wici_personnel.personnel_events','id','SELECT')) AS audit`);
  if (!p.rows[0]?.person || !p.rows[0]?.affiliation || !p.rows[0]?.audit)
    throw fail(503,"PERSONNEL_PRIVILEGES_REQUIRED","Required least-privilege database grants are absent");
  return true;
}
const service = () => createService({
  pool,
  authorize: async (db,{actorId,instituteId}) => {
    await actorScope(db,actorId,instituteId);
    return true;
  },
  assertReady
});
router.use((req,res,next) => enabled() ? next() :
  res.status(503).json({code:"PERSONNEL_MODULE_DISABLED",message:"Personnel development feature is disabled"}));
const send=(work)=>async(req,res,next)=>{try{res.json(await work(req));}catch(e){next(e);}};
router.get("/context",send(req=>withTransaction(async db=>{
  const instituteId=await actorScope(db,req.user.id);
  await assertReady(db);
  const institute=(await db.query("SELECT name FROM public.institutes WHERE id=$1",[instituteId])).rows[0];
  return {institute_id:instituteId,institute_name:institute?.name||null,can_register:true,
    mode:"DEVELOPMENT_PERSONNEL_ONLY_NO_RUNTIME_AUTHORITY"};
},{pool})));
router.get("/",send(req=>withTransaction(async db=>{
  const instituteId=await actorScope(db,req.user.id);
  await assertReady(db);
  const limit=req.query.limit===undefined?25:Number(req.query.limit);
  const after=req.query.after===undefined?"0":req.query.after;
  if (!Number.isInteger(limit) || limit<1 || limit>100 || typeof after!=="string")
    throw fail(400,"INVALID_PERSONNEL_PAGINATION","Invalid directory pagination");
  return listPersonnel(db,{instituteIds:[instituteId],limit,after});
},{pool})));
router.post("/",send(async req=>{
  const result=await service().register(req.user.id,req.body);
  return {success:true,...result};
}));
module.exports=router;
