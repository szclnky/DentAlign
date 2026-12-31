import type { Metadata } from "next";
import { reindexKnowledge, removeKnowledge, saveKnowledge } from "@/app/actions";
import { Empty, PageHead } from "@/components/bits";
import { DocumentFields } from "@/components/document-fields";
import { ActionButton, Confirm, FormDialog } from "@/components/ui";
import { KB_CATEGORIES, listDocuments } from "@/lib/ai/knowledge";
import { aiMode } from "@/lib/ai/provider";
import { requireUser } from "@/lib/auth";
import { formatStamp } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Knowledge" };
export default async function Knowledge() {
  await requireUser("admin");
  const list = await listDocuments(await getDb()), mode = aiMode();
  const stale = list.filter((d) => d.indexed < d.chunks).length;
  return (
    <>
      <PageHead title="Knowledge" sub="What the assistant may answer from. Services, dentists and hours are read from your settings automatically."><FormDialog label="Add a document" trigger="Add document" triggerClass="btn btn-primary" action={saveKnowledge} submit="Save document"><DocumentFields categories={KB_CATEGORIES} /></FormDialog></PageHead>
      {mode !== "gemini" && <p className="mb-4 rounded-xl bg-[#fdf0cf] px-4 py-3">{mode === "mock" ? "Test mode: no Gemini key is set, so the assistant matches keywords and doesn't use an AI model." : "No AI service is set up, so the assistant gives direct matches from these documents."}</p>}
      {stale > 0 && mode === "gemini" && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#fdf0cf] px-4 py-3"><p>{stale} document{stale > 1 ? "s are" : " is"} missing from AI search.</p><ActionButton action={reindexKnowledge} busy="Rebuilding…">Rebuild search</ActionButton></div>}
      {list.length ? <ul className="grid gap-3">{list.map((d) => (
        <li key={d.id} className="panel"><div className="flex flex-wrap items-start justify-between gap-3"><div><strong className="font-display text-lg">{d.title}</strong><p className="text-soft">{d.category}, updated {formatStamp(d.updatedAt)}</p></div>
          <div className="flex gap-2"><FormDialog label="Edit document" trigger="Edit" triggerLabel={`Edit ${d.title}`} triggerClass="btn btn-quiet btn-small" action={saveKnowledge} submit="Save document"><DocumentFields doc={d} categories={KB_CATEGORIES} /></FormDialog><Confirm label={`Remove "${d.title}"?`} trigger="Remove" triggerLabel={`Remove ${d.title}`} submit="Remove document" action={removeKnowledge} values={{ id: d.id }} body="The assistant will stop using it right away." /></div></div>
          <details className="mt-2"><summary className="link w-fit">Read text</summary><p className="mt-2 max-w-[75ch] whitespace-pre-line break-words">{d.content}</p></details></li>
      ))}</ul> : <Empty title="No documents yet">Add clinic FAQs or policies so the assistant can answer from them.</Empty>}
    </>
  );
}
