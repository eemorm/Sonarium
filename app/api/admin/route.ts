import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorized } from "@/lib/admin-auth";
import { today } from "@/lib/catalog";
import { applyJob, editable, fromCsv, readForm, tableRows, toCsv } from "@/lib/review";
import { tables, tableNames, validateArchive } from "@/lib/schema";
import { archive, mutate } from "@/lib/store";

const limit = 1_500_000;
const disabled = () => new NextResponse("Administrator credentials required.", { status: 403 });

export async function GET(request: NextRequest) {
  if (!authorized(request.headers.get("authorization"))) return disabled();
  const db = await archive();
  const table = request.nextUrl.searchParams.get("table");
  const csv = request.nextUrl.searchParams.get("format") === "csv";
  if (csv && (!table || !editable(table))) return new NextResponse("Choose a valid archive table.", { status: 400 });
  const body = csv && table && editable(table) ? toCsv(table, db) : JSON.stringify(db, null, 2);
  return new NextResponse(body, { headers: {
    "Content-Disposition": `attachment; filename="${csv ? table : "sonarium" }.${csv ? "csv" : "json"}"`,
    "Content-Type": csv ? "text/csv; charset=utf-8" : "application/json", "Cache-Control": "no-store",
  } });
}

function validateChanges(payload: z.infer<typeof tables.import_jobs.shape.payload>) {
  for (const change of payload.changes) {
    if (!editable(change.table)) throw new Error("Invalid proposed table.");
    tables[change.table].parse(change.row);
  }
}

export async function POST(request: NextRequest) {
  if (!authorized(request.headers.get("authorization"))) return disabled();
  const origin = request.headers.get("origin");
  const configured = process.env.SONARIUM_ORIGIN;
  if (!origin || origin !== (configured ? new URL(configured).origin : request.nextUrl.origin)) {
    return new NextResponse("The request origin does not match the archive.", { status: 403 });
  }
  if (Number(request.headers.get("content-length")) > limit) return new NextResponse("Import exceeds the 1.5 MB limit.", { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) return new NextResponse("A form body is required.", { status: 400 });
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return new NextResponse("Import exceeds the 1.5 MB limit.", { status: 413 });
    }
    parts.push(new Uint8Array(value));
  }

  const returnTo = new URL("/admin", origin);
  try {
    const form = await new Response(new Blob(parts), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
    const action = form.get("action");
    const table = String(form.get("table") ?? "");
    const id = String(form.get("id") ?? "");
    if (editable(table)) returnTo.searchParams.set("table", table);
    await mutate(db => {
      if (action === "revise") {
        const job = db.import_jobs.find(job => job.id === id && job.state === "pending");
        if (!job) throw new Error("Only pending jobs can be revised.");
        const payload = tables.import_jobs.shape.payload.parse(JSON.parse(String(form.get("payload") ?? "")));
        validateChanges(payload);
        job.payload = payload;
      } else if (action === "approve" || action === "reject") {
        const notes = String(form.get("notes") ?? "").trim().slice(0, 12000);
        applyJob(db, id, action === "approve" ? "approved" : "rejected", notes);
      } else if (action === "stage") {
        const payload = String(form.get("payload") ?? "");
        const format = form.get("format");
        let raw: unknown;
        if (format === "csv") {
          if (!editable(table)) throw new Error("Choose the target CSV table.");
          raw = { adapter: "csv", payload: { changes: fromCsv(table, payload), evidence: [] } };
        } else {
          const parsed = JSON.parse(payload);
          if (parsed && typeof parsed === "object" && "sources" in parsed) {
            const snapshot = validateArchive(parsed);
            raw = { adapter: "json", payload: { changes: tableNames.filter(editable).flatMap(table => tableRows(snapshot, table).map(row => ({ table, row }))), evidence: [] } };
          } else {
            raw = parsed;
          }
        }
        const input = z.strictObject({ adapter: z.string().min(1).max(500), payload: tables.import_jobs.shape.payload }).parse(raw);
        if (!input.payload.changes.length && !input.payload.evidence.length) throw new Error("The import contains no metadata.");
        validateChanges(input.payload);
        db.import_jobs.push({ ...input, id: randomUUID(), created_on: today(), state: "pending" });
      } else if (editable(table)) {
        const data = tableRows(db, table);
        const index = data.findIndex(row => row.id === id);
        if (action === "delete" && index >= 0) data.splice(index, 1);
        else if (action === "create" || action === "edit") {
          const row = readForm(table, form);
          if (action === "edit") {
            if (index < 0 || row.id !== id) throw new Error("The entry ID cannot be changed.");
            data[index] = row;
          } else {
            data.push(row);
          }
        } else throw new Error("The requested entry or operation is unavailable.");
      } else throw new Error("Invalid archive operation.");
    });
    returnTo.searchParams.set("notice", "Changes saved.");
  } catch (error) {
    const detail = error instanceof z.ZodError ? error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join(" · ") :
      error instanceof Error && !("code" in error) ? error.message : "The database could not save this operation.";
    returnTo.searchParams.set("error", detail.slice(0, 550));
  }
  return NextResponse.redirect(returnTo, { status: 303, headers: { "Cache-Control": "no-store" } });
}
