"use strict";
const {createService}=require("../services/personnelService");
const body={display_name_en:"Test",display_name_ar:null,institute_id:1,engagement_type:"EMPLOYEE",valid_from:"2026-01-01",reason:"Approved registration"};
function fixture(audit=jest.fn().mockResolvedValue({}),allowed=true){
 const db={release:jest.fn(),query:jest.fn(async sql=>{
  if(sql.includes("INSERT INTO wici_personnel.personnel("))return {rows:[{id:"person-id",personnel_number:"1"}]};
  if(sql.includes("INSERT INTO wici_personnel.personnel_affiliations"))return {rows:[{id:"aff-id",status:"ACTIVE"}]};
  if(sql.includes("pg_current_xact_id"))return {rows:[{transaction_id:"123"}]};
  return {rows:[]};
 })};
 const service=createService({pool:{connect:async()=>db},authorize:async()=>allowed,assertReady:async()=>true,audit});
 return {db,service,audit};
}
test("registration commits with shared audit client",async()=>{
 const {db,service,audit}=fixture();
 await service.register(1,body);
 expect(audit).toHaveBeenCalledWith(expect.objectContaining({client:db,entityId:"person-id",instituteId:1}));
 expect(db.query).toHaveBeenCalledWith("COMMIT");
 expect(db.release).toHaveBeenCalled();
});
test("audit failure rolls back",async()=>{
 const {db,service}=fixture(jest.fn().mockRejectedValue(new Error("audit failed")));
 await expect(service.register(1,body)).rejects.toThrow("audit failed");
 expect(db.query).toHaveBeenCalledWith("ROLLBACK");
 expect(db.query).not.toHaveBeenCalledWith("COMMIT");
});
test("denied registration never inserts",async()=>{
 const {db,service}=fixture(undefined,false);
 await expect(service.register(1,body)).rejects.toMatchObject({statusCode:403});
 expect(db.query.mock.calls.some(([sql])=>sql.startsWith("INSERT"))).toBe(false);
});
test("invalid calendar date rejected",async()=>{
 const {service,db}=fixture();
 await expect(service.register(1,{...body,valid_from:"2026-02-30"})).rejects.toThrow();
 expect(db.query).not.toHaveBeenCalled();
});
