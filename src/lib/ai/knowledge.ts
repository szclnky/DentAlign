import type { Db, Queryable } from "../db";
import { audit, UserError } from "../appointments";
import { liveFacts } from "../clinic";
import { embed, embeddingModel } from "./provider";

export const KB_CATEGORIES = ["FAQ", "Services", "Dentists", "Hours", "Policies", "Education"];
export const MAX_DOC_CHARS = 60_000;
export type Passage = { title: string; content: string; matched: number; inTitle: number };

export function chunk(text: string, max = 700) {
  const out: string[] = [];
  let buf = "";
  const pieces = text.replace(/\r/g, "").split(/\n{2,}/).flatMap((p) => (p.length > max ? (p.match(new RegExp(`[\\s\\S]{1,${max}}(?=\\s|$)|[\\s\\S]{1,${max}}`, "g")) ?? []) : [p]));
  for (const p of pieces.map((x) => x.trim()).filter(Boolean)) {
    if (buf && buf.length + p.length > max) { out.push(buf); buf = ""; }
    buf = buf ? `${buf}\n\n${p}` : p;
  }
  if (buf) out.push(buf);
  return out;
}

const tryEmbed = (chunks: string[], title: string) =>
  embed(chunks, { kind: "document", title }).catch(() => null); // Saved without vectors; keyword search still works.

/** Returns whether the document was also indexed for meaning-based search. */
export async function saveDocument(db: Db, actor: string | null, o: { id?: string; title: string; category: string; content: string }) {
  if (o.content.length > MAX_DOC_CHARS) throw new UserError("This document is too long. Split it into documents of up to 60,000 characters.");
  const chunks = chunk(o.content);
  if (!chunks.length) throw new UserError("Add some text to the document.");
  const vectors = await tryEmbed(chunks, o.title);
  await db.tx(async (q) => {
    let id = o.id;
    if (id) {
      const [r] = await q.query("update kb_documents set title = $2, category = $3, content = $4, updated_at = now() where id = $1 returning id", [id, o.title, o.category, o.content]);
      if (!r) throw new UserError("Document not found.");
    } else [{ id }] = await q.query<{ id: string }>("insert into kb_documents (title, category, content) values ($1, $2, $3) returning id", [o.title, o.category, o.content]);
    await q.query("delete from kb_chunks where document_id = $1", [id]);
    for (const [i, c] of chunks.entries())
      await q.query("insert into kb_chunks (document_id, position, content, embedding, embedding_model) values ($1, $2, $3, $4::vector, $5)",
        [id, i, c, vectors ? `[${vectors[i].join(",")}]` : null, vectors ? embeddingModel() : null]);
    if (actor) await audit(q, actor, o.id ? "Knowledge updated" : "Knowledge added", o.title);
  });
  return !!vectors;
}

export async function deleteDocument(db: Db, actor: string, id: string) {
  const [r] = await db.query<{ title: string }>("delete from kb_documents where id = $1 returning title", [id]);
  if (r) await audit(db, actor, "Knowledge removed", r.title);
}

export const listDocuments = (q: Queryable) =>
  q.query<{ id: string; title: string; category: string; content: string; updatedAt: Date; chunks: number; indexed: number }>(
    `select d.id, d.title, d.category, d.content, d.updated_at as "updatedAt", count(c.id)::int as chunks,
       count(c.id) filter (where c.embedding_model = $1)::int as indexed
     from kb_documents d left join kb_chunks c on c.document_id = d.id group by d.id order by d.category, d.title`, [embeddingModel()]);

/** Hybrid retrieval: meaning (vectors) and keywords, merged by rank. Live clinic facts always compete too. */
export async function retrieve(q: Queryable, question: string, limit = 5): Promise<{ passages: Passage[]; terms: number }> {
  const facts = await liveFacts(q);
  const vector = await embed([question], { kind: "query" }).then((v) => `[${v[0].join(",")}]`).catch(() => null);
  const rows = await q.query<Passage & { terms: number }>(
    `with words as (select tsvector_to_array(to_tsvector('english', $1)) as w),
     docs as (
       select c.id::text as id, d.title, c.content, d.title || ' ' || c.content as full_text, c.embedding, c.embedding_model
         from kb_chunks c join kb_documents d on d.id = c.document_id
       union all
       select 'live-' || f.title, f.title, f.content, f.title || ' ' || f.content, null, null from unnest($2::text[], $3::text[]) as f(title, content)
     ),
     scored as (
       select docs.*, (select count(*)::int from unnest(words.w) x where x = any(tsvector_to_array(to_tsvector('english', full_text)))) as matched,
         (select count(*)::int from unnest(words.w) x where x = any(tsvector_to_array(to_tsvector('english', title)))) as in_title,
         coalesce(array_length(words.w, 1), 0) as terms
       from docs, words
     ),
     by_word as (select id, row_number() over (order by matched + in_title desc, length(content)) as r from scored where matched > 0),
     by_meaning as (select id, row_number() over (order by embedding <=> $4::vector) as r from scored where $4::vector is not null and embedding_model = $5)
     select s.title, s.content, s.matched, s.in_title as "inTitle", s.terms from scored s left join by_word k on k.id = s.id left join by_meaning m on m.id = s.id
     where k.r is not null or m.r <= 10
     order by coalesce(1.0 / (20 + k.r), 0) + coalesce(1.0 / (20 + m.r), 0) desc limit ${limit}`,
    [question, facts.map((f) => f.title), facts.map((f) => f.content), vector, embeddingModel()]);
  return { passages: rows.map(({ title, content, matched, inTitle }) => ({ title, content, matched, inTitle })), terms: rows[0]?.terms ?? 0 };
}
