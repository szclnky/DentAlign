"use client";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/app/actions";

// ---------- Toasts ----------
type Toast = { id: number; ok: boolean; text: string };
const ToastContext = createContext<(ok: boolean, text: string) => void>(() => {});
export const useToast = () => use(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const next = useRef(0);
  const drop = (id: number) => setList((l) => l.filter((t) => t.id !== id));
  const show = useCallback((ok: boolean, text: string) => {
    const id = next.current++;
    setList((l) => [...l.slice(-2), { id, ok, text }]);
    setTimeout(() => drop(id), ok ? 5000 : 9000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:left-auto sm:right-6 sm:items-end">
        {list.map((t) => (
          <div key={t.id} className="toast pointer-events-auto flex max-w-md items-start gap-3 rounded-xl bg-ink py-3 pl-4 pr-2 text-white shadow-lg">
            {t.ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-aqua" aria-hidden /> : <CircleAlert className="mt-0.5 size-5 shrink-0 text-gum" aria-hidden />}
            <p>{t.text}</p>
            <button type="button" onClick={() => drop(t.id)} aria-label="Dismiss message" className="-my-1 grid size-9 shrink-0 place-items-center rounded-md hover:bg-white/10"><X className="size-4" aria-hidden /></button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

// ---------- Forms ----------
export type Action = (f: FormData) => Promise<Result>;
const FormContext = createContext<{ pending: boolean; fields: Record<string, string> }>({ pending: false, fields: {} });

/** Submits to the server, keeps what was typed when something fails, and blocks double submits. */
export function ActionForm({ action, children, onDone, className, reset }: { action: Action; children: ReactNode; onDone?: (r: Result) => void; className?: string; reset?: boolean }) {
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const toast = useToast();
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [fields]);
  return (
    <FormContext value={{ pending, fields }}>
      <form ref={ref} noValidate className={className} onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const form = e.currentTarget, data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
        start(async () => {
          let r: Result;
          try { r = await action(data); } catch { r = { ok: false, message: "Couldn't reach the server. Check your connection and try again." }; }
          setFields(r?.fields ?? {});
          setError(r?.ok === false ? r.message ?? "" : "");
          if (!r?.ok) return;
          if (r.message) toast(true, r.message);
          if (reset) form.reset();
          onDone?.(r);
          if (r.redirect) router.push(r.redirect);
        });
      }}>
        {error && <p role="alert" className="rise mb-4 flex items-start gap-2 rounded-lg bg-gum-soft px-3 py-2.5 font-medium text-danger"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{error}</p>}
        {children}
      </form>
    </FormContext>
  );
}

export function Submit({ children, className = "btn-primary", busy = "Saving…", disabled }: { children: ReactNode; className?: string; busy?: string; disabled?: boolean }) {
  const { pending } = use(FormContext);
  return <button type="submit" disabled={pending || disabled} aria-busy={pending} className={`btn ${className}`}>{pending ? busy : children}</button>;
}

type FieldProps = { label: string; name: string; hint?: string; rows?: number; as?: "input" | "textarea" | "select"; children?: ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">;
export function Field({ label, name, hint, as: Tag = "input", children, className = "", ...rest }: FieldProps) {
  const id = useId();
  const error = use(FormContext).fields[name];
  const props = { id, name, className: "input", "aria-invalid": !!error, "aria-describedby": error || hint ? `${id}-note` : undefined, ...rest } as object;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {Tag === "input" ? <input {...props} /> : Tag === "textarea" ? <textarea {...props} /> : <select {...props}>{children}</select>}
      {(error || hint) && <p id={`${id}-note`} className={`mt-1 text-[0.9375rem] ${error ? "font-medium text-danger" : "text-soft"}`}>{error ?? hint}</p>}
    </div>
  );
}
export function FieldError({ name }: { name: string }) {
  const error = use(FormContext).fields[name];
  return error ? <p role="alert" className="mt-1 text-[0.9375rem] font-medium text-danger">{error}</p> : null;
}

// ---------- Dialogs ----------
/** Native dialog: focus is trapped inside, Escape closes it and focus returns to the button. */
export function Dialog({ label, trigger, triggerClass = "btn btn-quiet", triggerLabel, children, kind = "modal" }: {
  label: string; trigger: ReactNode; triggerClass?: string; triggerLabel?: string; children: (close: () => void) => ReactNode; kind?: "modal" | "drawer";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useLayoutEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" className={triggerClass} aria-label={triggerLabel} aria-haspopup="dialog" onClick={() => setOpen(true)}>{trigger}</button>
      <dialog ref={ref} className={kind} aria-labelledby={id} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={id}>{label}</h2>
          <button type="button" onClick={close} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-lg text-soft hover:bg-mist hover:text-ink"><X className="size-5" aria-hidden /></button>
        </div>
        {open && children(close)}
      </dialog>
    </>
  );
}

/** A form inside a dialog that closes itself when saved. */
export function FormDialog({ label, trigger, triggerClass, triggerLabel, action, children, submit = "Save", busy }: {
  label: string; trigger: ReactNode; triggerClass?: string; triggerLabel?: string; action: Action; children: ReactNode; submit?: string; busy?: string;
}) {
  return (
    <Dialog {...{ label, trigger, triggerClass, triggerLabel }}>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          {children}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" className="btn btn-quiet" onClick={close}>Close</button>
            <Submit busy={busy}>{submit}</Submit>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function Confirm({ label, body, trigger, triggerClass = "btn btn-danger btn-small", triggerLabel, action, values, submit, reason, busy = "Working…" }: {
  label: string; body: ReactNode; trigger: ReactNode; triggerClass?: string; triggerLabel?: string; action: Action; values: Record<string, string>; submit: string; reason?: string; busy?: string;
}) {
  return (
    <Dialog {...{ label, trigger, triggerClass, triggerLabel }}>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <div>{body}</div>
          {Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {reason && <Field label={reason} name="reason" maxLength={300} />}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" className="btn btn-quiet" onClick={close}>Go back</button>
            <Submit className="btn-danger" busy={busy}>{submit}</Submit>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

/** One button that runs one action. */
export function ActionButton({ action, values = {}, children, className = "btn-primary btn-small", busy = "Working…" }: { action: Action; values?: Record<string, string>; children: ReactNode; className?: string; busy?: string }) {
  return (
    <ActionForm action={action}>
      {Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Submit className={className} busy={busy}>{children}</Submit>
    </ActionForm>
  );
}
