"use strict";
const requireAuditTransaction=require("../utils/requireAuditTransaction");
async function writePersonnelEvent({client,entityType,entityId,action,actorUserId,instituteId,reason,afterData}) {
 if(entityType!=="personnel" || action!=="PERSONNEL_REGISTERED") throw new TypeError("Unsupported personnel event");
 await requireAuditTransaction(client);
 return (await client.query("INSERT INTO wici_personnel.personnel_events(personnel_id,institute_id,actor_id,action,reason,after_data) VALUES($1,$2,$3,$4,$5,$6::jsonb) RETURNING id",[entityId,instituteId,actorUserId,action,reason,JSON.stringify(afterData)])).rows[0];
}
module.exports={writePersonnelEvent};
