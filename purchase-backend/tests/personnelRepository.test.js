"use strict";
const { listPersonnel } = require("../repositories/personnelRepository");
describe("personnel directory repository candidate", () => {
  test("rejects missing or invalid scope without querying", async () => {
    const db = { query: jest.fn() };
    for (const instituteIds of [undefined, [], [0], ["1"], [1.5]])
      await expect(listPersonnel(db,{instituteIds})).rejects.toThrow();
    expect(db.query).not.toHaveBeenCalled();
  });
  test("uses parameterized institute scope and stable cursor", async () => {
    const db = { query: jest.fn().mockResolvedValue({rows:[
      {personnel_number:"9007199254740993"}, {personnel_number:"9007199254740994"}
    ]}) };
    const result = await listPersonnel(db,{instituteIds:[2,2,3],limit:1});
    expect(db.query.mock.calls[0][1]).toEqual([[2,3],"0",2]);
    expect(result.nextCursor).toBe("9007199254740993");
    expect(result.items).toHaveLength(1);
  });
  test("rejects invalid pagination", async () => {
    const db = {query:jest.fn()};
    await expect(listPersonnel(db,{instituteIds:[1],after:"9223372036854775808"})).rejects.toThrow();
    expect(db.query).not.toHaveBeenCalled();
  });
});
