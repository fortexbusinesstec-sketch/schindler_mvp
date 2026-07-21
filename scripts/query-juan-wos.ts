import { createClient } from "@libsql/client";
import { config } from "dotenv";
config();

async function main() {
  const db = createClient({ url: process.env.TURSO_URL!, authToken: process.env.TURSO_TOKEN! });
  const tables = await db.execute(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`);
  console.log("=== TABLES ===");
  console.log(tables.rows.map((r) => r.name).join("\n"));

  try {
    const audits = await db.execute(`SELECT action, entity_id, metadata_json FROM audit_events WHERE action LIKE '%TEMPLATE%' LIMIT 20`);
    console.log("\n=== AUDIT TEMPLATE ===", JSON.stringify(audits.rows, null, 2));
  } catch (e) { console.log("audit err", String(e)); }

  for (const id of ["743ac1c5-aacf-4470-9c43-e07b256421e4", "WO-1784522039516-FRFZ", "WO-1784520963004-O1EY"]) {
    const wo = await db.execute({ sql: `SELECT * FROM work_orders WHERE id = ?`, args: [id] });
    console.log(`\n=== ${id} ===`, JSON.stringify(wo.rows[0], null, 2));
  }

  // change log for these
  const clog = await db.execute(`SELECT id, work_order_id, operation, revision, payload_json FROM mobile_change_log WHERE work_order_id IN ('743ac1c5-aacf-4470-9c43-e07b256421e4','WO-1784522039516-FRFZ','WO-1784520963004-O1EY') ORDER BY id`);
  console.log("\n=== CHANGE LOG ===", JSON.stringify(clog.rows, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
