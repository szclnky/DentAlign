import type { Metadata } from "next";
import { removeService, saveService } from "@/app/actions";
import { Empty, PageHead } from "@/components/bits";
import { Confirm, Field, FormDialog } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listServices, type Service } from "@/lib/clinic";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Services" };
const Fields = ({ s }: { s?: Service }) => <>{s && <input type="hidden" name="id" value={s.id} />}<Field label="Name" name="name" defaultValue={s?.name} /><Field as="textarea" label="Description" name="description" defaultValue={s?.description} maxLength={400} hint="Patients and the assistant both see this." /><Field label="Length in minutes" name="duration" type="number" min={15} max={240} step={5} defaultValue={s?.duration ?? 30} /></>;
export default async function Services() {
  await requireUser("admin");
  const list = await listServices(await getDb());
  return (
    <>
      <PageHead title="Services" sub="Changing a length affects new bookings only."><FormDialog label="Add a service" trigger="Add service" triggerClass="btn btn-primary" action={saveService} submit="Save service"><Fields /></FormDialog></PageHead>
      {list.length ? <ul className="grid gap-3">{list.map((s) => (
        <li key={s.id} className="panel flex flex-wrap items-center justify-between gap-4"><div className="min-w-0"><strong className="font-display text-lg">{s.name}</strong><p className="text-soft">{s.duration} minutes. {s.description}</p></div>
          <div className="flex gap-2"><FormDialog label={`Edit ${s.name}`} trigger="Edit" triggerLabel={`Edit ${s.name}`} triggerClass="btn btn-quiet btn-small" action={saveService} submit="Save service"><Fields s={s} /></FormDialog><Confirm label={`Remove ${s.name}?`} trigger="Remove" triggerLabel={`Remove ${s.name}`} submit="Remove service" action={removeService} values={{ id: s.id }} body="Patients won't be able to book it. Past visits keep their details." /></div></li>
      ))}</ul> : <Empty title="No services yet">Add one so patients can book.</Empty>}
    </>
  );
}
