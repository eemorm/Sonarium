import { z } from "zod";
import { archive } from "@/lib/store";
import { adminEnabled, authorized } from "@/lib/admin-auth";
import { candidates, columns, editable, tableRows, titleOf } from "@/lib/review";
import { references, tableNames, type Archive, type Table } from "@/lib/schema";
import { Empty, External, Section } from "../ui";
import { headers } from "next/headers";
import Link from "next/link";

export const metadata = { title: "Administration", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const human = (value: string) => value.replaceAll("_", " ");

function Editor({ db, table, row }: { db: Archive; table: Exclude<Table, "import_jobs">; row?: Record<string, unknown> }) {
  const foreign = references(table);
  return <form action="/api/admin" method="post" className="admin-form">
    <input type="hidden" name="table" value={table} />
    {row && <input type="hidden" name="id" value={String(row.id)} />}
    {columns(table).map(({ name, type, optional }) => {
      const key = `field-${name}`;
      const value = String(row?.[name] ?? (name === "id" ? "" : type instanceof z.ZodBoolean ? "false" : ""));
      const target = foreign[name];
      const choices = target ? tableRows(db, target).map(item => [String(item.id), titleOf(item)] as const)
        : type instanceof z.ZodEnum ? type.options.map(item => [String(item), String(item)] as const)
          : type instanceof z.ZodBoolean ? [["false", "No"], ["true", "Yes"]] : undefined;
      const long = ["biography", "notes"].includes(name);
      return <label key={name} className={long ? "wide" : undefined}>{human(name)}
        {choices ? <select name={key} defaultValue={value} required={!optional}>
          {type instanceof z.ZodBoolean ? null : <option value="">{optional ? "Unknown / none" : "Choose…"}</option>}
          {choices.map(([id, title]) => <option value={id} key={id}>{title} {target ? `(${id})` : ""}</option>)}
        </select> : long ? <textarea name={key} rows={3} defaultValue={value} /> :
          <input name={key} defaultValue={value} required={!optional} readOnly={Boolean(row && name === "id")}
            type={type instanceof z.ZodNumber ? "number" : name.endsWith("url") || name === "url" || name === "website" ? "url" : "text"} />}
      </label>;
    })}
    <button name="action" value={row ? "edit" : "create"}>{row ? "Save changes" : "Create entry"}</button>
  </form>;
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ table?: string; notice?: string; error?: string }> }) {
  const params = await searchParams;
  if (!adminEnabled() || !authorized((await headers()).get("authorization"))) {
    return <div className="wrap interior"><h1>Administration</h1><p className="note">Set ADMIN_PASSWORD in .env.local to enable the admin dashboard. See the project README for setup.</p></div>;
  }
  const db = await archive();
  const table = params.table && editable(params.table) ? params.table : "artists";
  const rows = tableRows(db, table);
  return <div className="wrap interior">
    <p className="eyebrow">Archive administration</p><h1>Manage the catalogue</h1>
    {typeof params.error === "string" && <p className="note" role="alert">{params.error}</p>}
    {typeof params.notice === "string" && <p className="note" role="status">{params.notice}</p>}
    <div className="actions"><Link className="text-link" href="/api/admin">Export JSON</Link>
      <Link className="text-link" href={`/api/admin?format=csv&table=${table}`}>Export {human(table)} CSV</Link>
      <a className="text-link" href="#import">Stage an import</a><a className="text-link" href="#review">Review queue ({db.import_jobs.filter(job => job.state === "pending").length})</a>
    </div>
    <Section title="Database entries">
      <form className="filters"><label>Table<select name="table" defaultValue={table}>
        {tableNames.filter(editable).map(name => <option key={name} value={name}>{human(name)} ({db[name].length})</option>)}
      </select></label><button>Open table</button></form>
      <details className="admin-entry"><summary>Create entry</summary><Editor db={db} table={table} /></details>
      {rows.map(row => <details className="admin-entry" key={String(row.id)}><summary>{titleOf(row)} <small className="muted">({String(row.id)})</small></summary>
        <Editor db={db} table={table} row={row} />
        {typeof row.url === "string" && <External url={row.url}>Open original source</External>}
        {typeof row.source_id === "string" && <External url={db.sources.find(source => source.id === row.source_id)?.url}>Open original source</External>}
        <details><summary>Delete entry</summary><p>Remove the entry after clearing any relationships that reference it.</p>
          <form action="/api/admin" method="post" className="admin-form">
            <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={String(row.id)} />
            <button name="action" value="delete">Confirm deletion</button>
          </form>
        </details>
      </details>)}
    </Section>
    <Section title="Stage an import" id="import">
      <p>Paste a Sonarium import proposal, a snapshot, or a CSV with headers from the target table. Staged records require approval before publication.</p>
      <form action="/api/admin" method="post" className="admin-form">
        <label>Format<select name="format"><option value="json">JSON</option><option value="csv">CSV</option></select></label>
        <label>CSV target table<select name="table" defaultValue={table}>{tableNames.filter(editable).map(name => <option key={name} value={name}>{human(name)}</option>)}</select></label>
        <label className="wide">Import contents<textarea name="payload" rows={7} required maxLength={1500000} /></label>
        <button name="action" value="stage">Stage for review</button>
      </form>
    </Section>
    <Section title="Import review" id="review">
      {db.import_jobs.length ? [...db.import_jobs].reverse().map(job => <details className="admin-entry" key={job.id} open={job.state === "pending"}>
        <summary>{job.adapter} · {job.created_on} · {job.state} · {job.payload.changes.length} changes</summary>
        <ul className="source-list">{job.payload.evidence.map(evidence => <li key={evidence.key}>
          <External url={evidence.url}>{evidence.title}</External>{evidence.notes && <small>{evidence.notes}</small>}
        </li>)}</ul>
        {job.payload.changes.map((change, index) => <details className="admin-entry" key={index}>
          <summary>{change.table} · {titleOf(change.row)} · {candidates(db, change).length} possible matches</summary>
          {candidates(db, change).map(item => <p key={String(item.id)} className="muted">Existing entry {String(item.id)}</p>)}
          <pre>{JSON.stringify(change.row, null, 2)}</pre>
        </details>)}
        {job.state === "pending" && <details className="admin-entry">
          <summary>Revise proposal and resolve duplicates</summary>
          <p>Remove duplicate rows and update their relationship IDs to point at the existing entries.</p>
          <form action="/api/admin" method="post" className="admin-form">
            <input type="hidden" name="id" value={job.id} />
            <label className="wide">Proposal JSON<textarea name="payload" rows={10} required defaultValue={JSON.stringify(job.payload, null, 2)} /></label>
            <button name="action" value="revise">Save revision</button>
          </form>
        </details>}
        {job.notes && <p>{job.notes}</p>}
        {job.state === "pending" && <form action="/api/admin" method="post" className="admin-form">
          <input type="hidden" name="id" value={job.id} />
          <label>Review notes<input name="notes" maxLength={1000} /></label>
          <button name="action" value="approve">Approve</button>
          <button name="action" value="reject">Reject</button>
        </form>}
      </details>) : <Empty>No import jobs have been staged.</Empty>}
    </Section>
  </div>;
}
