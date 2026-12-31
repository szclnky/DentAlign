"use client";
import { useState } from "react";
import { summarizeInsights } from "@/app/actions";
import { ActionForm, Submit } from "./ui";

export function AiSummary({ range }: { range: { from: string; to: string; group: string } }) {
  const [text, setText] = useState("");
  return (
    <section className="panel"><h2>AI interpretation</h2><p className="mb-3 mt-1 text-soft">Written by an AI model from the totals on this page only. It can be wrong, so check it against the numbers.</p>
      {text && <p className="rise mb-4 max-w-[75ch] whitespace-pre-line border-l-4 border-aqua pl-4">{text}</p>}
      <ActionForm action={summarizeInsights} onDone={(r) => setText(r.text ?? "")}>{Object.entries(range).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<Submit className="btn-quiet" busy="Writing…">{text ? "Write again" : "Write a summary"}</Submit></ActionForm></section>
  );
}
