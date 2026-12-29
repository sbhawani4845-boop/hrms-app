// =========================================================
// Attendance machine "push" endpoint (ZKTeco / eSSL ADMS protocol).
// The machine calls:
//   GET  /iclock/cdata?SN=...            → we reply with its settings
//   POST /iclock/cdata?SN=...&table=ATTLOG → punch lines, we save them
//   GET  /iclock/getrequest?SN=...       → "OK" (no commands for now)
// A machine is matched to a company by its serial number (Attendance →
// Machines in the app); a punch is matched to an employee by Machine ID or code.
// Machines can't add the /functions/v1 prefix, so they reach this through the
// relay in relay/worker.js (which also accepts plain HTTP for older machines).
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const OFFSET = Deno.env.get("PUNCH_TZ_OFFSET") ?? "+05:30"; // machines send local time (India by default)

const text = (s: string, status = 200) => new Response(s, { status, headers: { "content-type": "text/plain" } });

type Device = { company_id: string; id: string; data: Record<string, unknown> };

async function findDevice(sn: string): Promise<Device | null> {
  const { data, error } = await db.from("records").select("company_id,id,data").eq("coll", "devices").eq("data->>sn", sn).limit(1);
  if (error) throw error;
  return (data && data[0]) as Device | null;
}

// update "last sync" at most every 5 minutes (machines check in every few seconds)
async function touch(dev: Device) {
  const last = Date.parse(String(dev.data.lastSync ?? "")) || 0;
  if (Date.now() - last < 5 * 60 * 1000) return;
  await db.from("records").update({ data: { ...dev.data, lastSync: new Date().toISOString() } })
    .eq("company_id", dev.company_id).eq("coll", "devices").eq("id", dev.id);
}

function options(sn: string) {
  return [
    `GET OPTION FROM: ${sn}`,
    "ATTLOGStamp=None", "OPERLOGStamp=9999", "ATTPHOTOStamp=None",
    "ErrorDelay=30", "Delay=10", "TransTimes=00:00;14:05", "TransInterval=1",
    "TransFlag=TransData AttLog", "Realtime=1", "Encrypt=None",
  ].join("\n");
}

async function savePunches(dev: Device, body: string): Promise<number> {
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return 0;
  const { data: emps, error } = await db.from("records").select("id,data").eq("company_id", dev.company_id).eq("coll", "employees");
  if (error) throw error;
  const byPin: Record<string, string> = {};
  for (const e of emps ?? []) {
    const d = e.data as Record<string, unknown>;
    if (d.deviceId) byPin[String(d.deviceId)] = e.id;
    if (d.code) byPin[String(d.code)] = e.id;
  }
  const rows = [];
  for (const line of lines) {
    // PIN <tab> YYYY-MM-DD HH:MM:SS <tab> status <tab> verify ...
    const [pin, ts] = line.split("\t");
    const empId = byPin[(pin ?? "").trim()];
    const m = (ts ?? "").match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(:\d{2})?)/);
    if (!empId || !m) continue;
    const at = new Date(`${m[1]}T${m[2].length === 5 ? m[2] + ":00" : m[2]}${OFFSET}`).toISOString();
    rows.push({
      company_id: dev.company_id, coll: "punches", id: `${empId}|${at}`, emp_id: empId,
      data: { empId, at, src: String(dev.data.sn ?? "machine") },
    });
  }
  if (rows.length) {
    const { error: e2 } = await db.from("records").upsert(rows, { onConflict: "company_id,coll,id", ignoreDuplicates: true });
    if (e2) throw e2;
  }
  await touch({ ...dev, data: { ...dev.data, lastSync: "" } });
  return lines.length; // the machine expects the number of lines it sent
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^.*\/iclock/, ""); // "/cdata", "/getrequest", ...
    const sn = url.searchParams.get("SN") ?? "";
    if (!sn) return text("Missing SN", 400);
    const dev = await findDevice(sn);
    if (!dev) return text("Unknown device: add this serial number under Attendance → Machines", 403);

    if (path.startsWith("/cdata")) {
      if (req.method === "GET") { await touch(dev); return text(options(sn)); }
      const table = url.searchParams.get("table") ?? "";
      const body = await req.text();
      if (table !== "ATTLOG") return text("OK");
      return text(`OK: ${await savePunches(dev, body)}`);
    }
    await touch(dev);
    return text("OK"); // getrequest, devicecmd, ping
  } catch (e) {
    console.error(e);
    return text("ERROR", 500);
  }
});
