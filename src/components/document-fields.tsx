"use client";
import { useState } from "react";
import { Field } from "./ui";

/** Text files are read in the browser into the box, so the admin always sees what will be saved. */
export function DocumentFields({ doc, categories }: { doc?: { id: string; title: string; category: string; content: string }; categories: string[] }) {
  const [content, setContent] = useState(doc?.content ?? "");
  const [problem, setProblem] = useState("");
  return (
    <>
      {doc && <input type="hidden" name="id" value={doc.id} />}
      <Field label="Title" name="title" defaultValue={doc?.title} maxLength={120} />
      <Field as="select" label="Category" name="category" defaultValue={doc?.category}>{categories.map((c) => <option key={c}>{c}</option>)}</Field>
      <div><label className="mb-1 block font-semibold" htmlFor="kb-file">Load from a text file (optional)</label>
        <input id="kb-file" type="file" accept=".txt,.md,text/plain,text/markdown" aria-describedby="kb-file-note" className="input pt-2" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (!/\.(txt|md)$/i.test(f.name) || f.size > 200_000) return setProblem("Choose a .txt or .md file up to 200 KB.");
          const text = await f.text();
          if (text.includes("\u0000") || text.includes("\uFFFD")) return setProblem("That file isn't plain text.");
          setProblem(""); setContent(text);
        }} />
        <p id="kb-file-note" className={`mt-1 text-[0.9375rem] ${problem ? "font-medium text-danger" : "text-soft"}`}>{problem || "Loads .txt or .md into the box below so you can check it first."}</p></div>
      <Field as="textarea" label="Text" name="content" rows={10} value={content} onChange={(e: { target: { value: string } }) => setContent(e.target.value)} hint="Use only clinic-approved information. Leave out patient details." />
    </>
  );
}
