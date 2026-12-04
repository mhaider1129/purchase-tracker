"use strict";
// Internal candidate only. Do not mount routes until authorization and schema
// readiness are implemented and verified. Scope must come from server policy.
function instituteScope(ids) {
  if (!Array.isArray(ids) || !ids.length ||
      ids.some(id => !Number.isSafeInteger(id) || id <= 0 || id > 2147483647))
    throw new TypeError("Explicit authorized institute scope required");
  return [...new Set(ids)];
}
async function listPersonnel(db, { instituteIds, limit = 50, after = "0" }) {
  const scope = instituteScope(instituteIds);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 ||
      typeof after !== "string" || !/^[0-9]{1,19}$/.test(after) ||
      BigInt(after) > 9223372036854775807n)
    throw new TypeError("Invalid pagination");
  const result = await db.query(
    `SELECT p.id,p.personnel_number::text,p.display_name_en,p.display_name_ar,
       p.status,p.revision::text
     FROM wici_personnel.personnel p
     WHERE p.personnel_number > $2::bigint
       AND EXISTS (SELECT 1 FROM wici_personnel.personnel_affiliations a
         WHERE a.personnel_id=p.id AND a.institute_id=ANY($1::integer[])
         AND a.status='ACTIVE' AND daterange(a.valid_from,a.valid_until,'[)') @> CURRENT_DATE)
     ORDER BY p.personnel_number LIMIT $3`,
    [scope,after,limit+1]
  );
  const items = result.rows.slice(0,limit);
  return { items, nextCursor: result.rows.length > limit ? items[items.length-1].personnel_number : null };
}
module.exports = { listPersonnel };
