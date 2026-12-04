"use strict";
// Inactive service candidate. No default authority or readiness bypass.
const withTransaction = require("../utils/withTransaction");
const requireAuditTransaction = require("../utils/requireAuditTransaction");
const { writeAuditEvent } = require("./auditService");
const fail = (statusCode,code,message) => Object.assign(new Error(message),{statusCode,code});
function positiveId(value) {
  if (!Number.isInteger(value) || value<1 || value>2147483647)
    throw fail(400,"INVALID_PERSONNEL_ID","Positive integer required");
  return value;
}
function name(value) {
  if (value == null) return null;
  if (typeof value !== "string" || value.trim().length>200)
    throw fail(400,"INVALID_PERSONNEL_NAME","Name must be at most 200 characters");
  return value.trim() || null;
}
function validate(body) {
  const keys=["display_name_en","display_name_ar","institute_id","engagement_type","valid_from","reason"];
  if (!body || typeof body!=="object" || Array.isArray(body) ||
      Object.keys(body).some(k=>!keys.includes(k)) || keys.some(k=>!Object.hasOwn(body,k)))
    throw fail(400,"INVALID_PERSONNEL_BODY","Explicit registration fields required");
  const en=name(body.display_name_en), ar=name(body.display_name_ar);
  if (!en && !ar) throw fail(400,"PERSONNEL_NAME_REQUIRED","At least one name required");
  if (!["EMPLOYEE","CONTRACTOR","CONSULTANT","VISITING","OTHER"].includes(body.engagement_type))
    throw fail(400,"INVALID_ENGAGEMENT","Invalid engagement type");
  const date=body.valid_from;
  if (typeof date!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date || date.startsWith("0000"))
    throw fail(400,"INVALID_AFFILIATION_DATE","Valid calendar date required");
  if (typeof body.reason!=="string" || body.reason.trim().length<10 || body.reason.trim().length>500)
    throw fail(400,"PERSONNEL_REASON_REQUIRED","Reason must contain 10–500 characters");
  return {...body,display_name_en:en,display_name_ar:ar,institute_id:positiveId(body.institute_id),reason:body.reason.trim()};
}
function createService({pool,authorize,assertReady,audit=writeAuditEvent}={}) {
  if (!pool?.connect || typeof authorize!=="function" || typeof assertReady!=="function")
    throw new TypeError("Pool, server authorization and schema readiness are mandatory");
  async function register(actorId,body) {
    actorId=positiveId(actorId);
    const b=validate(body);
    return withTransaction(async db=>{
      if (await authorize(db,{actorId,instituteId:b.institute_id,permission:"personnel.create"})!==true)
        throw fail(403,"PERSONNEL_DENIED","Registration not authorized");
      if (await assertReady(db)!==true)
        throw fail(503,"PERSONNEL_SCHEMA_REQUIRED","Verified personnel schema required");
      const person=(await db.query(
        "INSERT INTO wici_personnel.personnel(display_name_en,display_name_ar,created_by,updated_by) VALUES($1,$2,$3,$3) RETURNING id,personnel_number::text,status,revision::text",
        [b.display_name_en,b.display_name_ar,actorId])).rows[0];
      const affiliation=(await db.query(
        "INSERT INTO wici_personnel.personnel_affiliations(personnel_id,institute_id,engagement_type,valid_from,is_primary,status,created_by) VALUES($1,$2,$3,$4,true,CASE WHEN $4::date>CURRENT_DATE THEN 'PLANNED' ELSE 'ACTIVE' END,$5) RETURNING id,status,revision::text",
        [person.id,b.institute_id,b.engagement_type,b.valid_from,actorId])).rows[0];
      await requireAuditTransaction(db);
      // UUID target compatibility must be certified by assertReady before use.
      await audit({client:db,entityType:"personnel",entityId:person.id,action:"PERSONNEL_REGISTERED",
        actorUserId:actorId,instituteId:b.institute_id,reason:b.reason,
        afterData:{personnel_number:person.personnel_number,affiliation_id:affiliation.id,affiliation_status:affiliation.status}});
      return {person,affiliation};
    },{pool});
  }
  return {register};
}
module.exports={createService};
