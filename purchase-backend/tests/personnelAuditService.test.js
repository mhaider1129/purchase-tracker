"use strict";
const {writePersonnelEvent}=require("../services/personnelAuditService");
test("writes UUID to dedicated personnel history in existing transaction",async()=>{
 const id="550e8400-e29b-41d4-a716-446655440000";
 const client={query:jest.fn().mockResolvedValueOnce({rows:[{transaction_id:"123"}]}).mockResolvedValueOnce({rows:[{id}]})};
 await writePersonnelEvent({client,entityType:"personnel",entityId:id,instituteId:1,actorUserId:2,action:"PERSONNEL_REGISTERED",reason:"Approved registration",afterData:{personnel_number:"1"}});
 expect(client.query).toHaveBeenLastCalledWith(expect.stringContaining("INSERT INTO wici_personnel.personnel_events"),[id,1,2,"PERSONNEL_REGISTERED","Approved registration",'{"personnel_number":"1"}']);
});
