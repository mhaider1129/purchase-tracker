"use strict";
// Exercise the real guard for these transaction tests.
jest.unmock("../utils/requireAuditTransaction");
const {writePersonnelEvent}=require("../services/personnelAuditService");
test("writes UUID audit target using shared transaction",async()=>{
 const client={query:jest.fn().mockResolvedValueOnce({rows:[{transaction_id:"123"}]}).mockResolvedValueOnce({rows:[{id:"event"}]})};
 const id="550e8400-e29b-41d4-a716-446655440000";
 await expect(writePersonnelEvent({client,entityType:"personnel",entityId:id,action:"PERSONNEL_REGISTERED",actorUserId:1,instituteId:1,reason:"Approved registration",afterData:{personnel_number:"1"}})).resolves.toEqual({id:"event"});
 expect(client.query.mock.calls[1][0]).toContain("wici_personnel.personnel_events");
 expect(client.query.mock.calls[1][1][0]).toBe(id);
});
test("rejects missing transaction before insert",async()=>{
 const client={query:jest.fn().mockResolvedValue({rows:[{transaction_id:null}]})};
 await expect(writePersonnelEvent({client,entityType:"personnel",action:"PERSONNEL_REGISTERED"})).rejects.toThrow();
 expect(client.query).toHaveBeenCalledTimes(1);
});
