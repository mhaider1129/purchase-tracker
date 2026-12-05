"use strict";
const express=require("express"), request=require("supertest");
const mock={query:jest.fn(),connect:jest.fn()};
jest.mock("../config/db",()=>mock);
jest.mock("../utils/permissionService",()=>({getPermissionsForUserId:jest.fn()}));
jest.mock("../repositories/personnelRepository",()=>({listPersonnel:jest.fn()}));
const {getPermissionsForUserId}=require("../utils/permissionService");
const {listPersonnel}=require("../repositories/personnelRepository");
const router=require("../routes/personnel");
const app=express();app.use(express.json());app.use("/api/personnel",(req,res,next)=>{
  if(!req.headers["x-test-actor"])return res.status(401).json({code:"INVALID_TOKEN"});
  req.user={id:Number(req.headers["x-test-actor"])};next();
},router);
app.use((error,req,res,next)=>res.status(error.statusCode||500).json({code:error.code,message:error.message}));
const initialMode = process.env.NODE_ENV;
const initialFlag = process.env.PERSONNEL_GOVERNANCE_ENABLED;
beforeEach(()=>{
 jest.clearAllMocks();
 process.env.NODE_ENV="development";
 process.env.PERSONNEL_GOVERNANCE_ENABLED="true";
 mock.query.mockImplementation(async sql=>{
  if(sql.includes("FROM public.users"))return {rows:[{id:7,institute_id:1,is_active:true}]};
  if(sql.includes("to_regclass"))return {rows:[{personnel:true,affiliations:true,events:true,schema_allowed:true}]};
  if(sql.includes("has_table_privilege"))return {rows:[{person:true,affiliation:true,audit:true}]};
  if(sql.includes("FROM public.institutes"))return {rows:[{name:"Fixture institute"}]};
  if(sql.includes("INSERT INTO wici_personnel.personnel("))return {rows:[{id:"person",personnel_number:"7"}]};
  if(sql.includes("INSERT INTO wici_personnel.personnel_affiliations"))return {rows:[{id:"affiliation",status:"ACTIVE"}]};
  if(sql.includes("INSERT INTO wici_personnel.personnel_events"))return {rows:[{id:"event"}]};
  return {rows:[]};
 });
 const client={query:mock.query,release:jest.fn()};
 mock.connect.mockResolvedValue(client);
 getPermissionsForUserId.mockResolvedValue({permissions:["permissions.manage"]});
 listPersonnel.mockResolvedValue({items:[],nextCursor:null});
});
afterEach(()=>{
 process.env.NODE_ENV=initialMode;
 if (initialFlag === undefined) delete process.env.PERSONNEL_GOVERNANCE_ENABLED;
 else process.env.PERSONNEL_GOVERNANCE_ENABLED=initialFlag;
});
test("anonymous access rejected",async()=>{await request(app).get("/api/personnel").expect(401);expect(mock.connect).not.toHaveBeenCalled();});
test("feature disabled fails closed",async()=>{
 process.env.PERSONNEL_GOVERNANCE_ENABLED="false";
 await request(app).get("/api/personnel").set("x-test-actor","7").expect(503);
 expect(mock.connect).not.toHaveBeenCalled();
});
test("production deployment cannot enable personnel writes",async()=>{
 const mode=process.env.NODE_ENV;
 process.env.NODE_ENV="production";
 try{
  await request(app).post("/api/personnel").set("x-test-actor","7").send({}).expect(503);
  expect(mock.connect).not.toHaveBeenCalled();
 }finally{process.env.NODE_ENV=mode;}
});
test("unprivileged actor cannot enumerate personnel",async()=>{
 getPermissionsForUserId.mockResolvedValue({permissions:[]});
 await request(app).get("/api/personnel").set("x-test-actor","7").expect(403);
 expect(listPersonnel).not.toHaveBeenCalled();
});
test("directory uses server institute scope only",async()=>{
 await request(app).get("/api/personnel?institute_id=2").set("x-test-actor","7").expect(200, {items:[],nextCursor:null});
 expect(listPersonnel).toHaveBeenCalledWith(expect.anything(),{instituteIds:[1],limit:25,after:"0"});
});
test("missing schema fails closed",async()=>{
 mock.query.mockImplementation(async sql=>{
  if(sql.includes("FROM public.users"))return {rows:[{id:7,institute_id:1,is_active:true}]};
  if(sql.includes("to_regclass"))return {rows:[{personnel:false}]};
  return {rows:[]};
 });
 await request(app).get("/api/personnel").set("x-test-actor","7").expect(503);
 expect(listPersonnel).not.toHaveBeenCalled();
});

const registration = {
 display_name_en: "Fixture person", display_name_ar: null, institute_id: 1,
 engagement_type: "EMPLOYEE", valid_from: "2026-01-01", reason: "Development fixture",
};

test("context and registration return the fields consumed by the personnel page", async () => {
 await request(app).get("/api/personnel/context").set("x-test-actor","7").expect(200, {
  institute_id: 1, institute_name: "Fixture institute", can_register: true,
  mode: "DEVELOPMENT_PERSONNEL_ONLY_NO_RUNTIME_AUTHORITY",
 });
 await request(app).post("/api/personnel").set("x-test-actor","7").send(registration).expect(200, {
  success: true, person: { id: "person", personnel_number: "7" },
  affiliation: { id: "affiliation", status: "ACTIVE" },
 });
 expect(mock.query).toHaveBeenCalledWith("COMMIT");
});

test("cross-institute POST is denied before any personnel, affiliation, or audit writes", async () => {
 const result = await request(app).post("/api/personnel").set("x-test-actor","7")
  .send({ ...registration, institute_id: 2 }).expect(403);
 expect(result.body.code).toBe("PERSONNEL_SCOPE_DENIED");
 expect(mock.query).not.toHaveBeenCalledWith(expect.stringContaining("INSERT INTO"), expect.anything());
 expect(mock.query).toHaveBeenCalledWith("ROLLBACK");
 expect(mock.query).not.toHaveBeenCalledWith("COMMIT");
});
