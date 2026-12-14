"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { validateSubmission, type FieldErrors } from "@/lib/forms/logic";
import type { FormTemplate } from "@/lib/forms/types";
import { boxStyle, splitFields } from "@/lib/forms/page";
import { FieldInput } from "./field-input";

/** Inputs placed on the paper take the size of their box, so the form reads as the page it was copied from. */
const ON_PAGE = "[&_input]:h-full [&_input]:min-h-0 [&_input]:py-0 [&_input]:text-[11px] [&_input]:leading-tight [&_input]:bg-white/90 [&_textarea]:h-full [&_textarea]:resize-none [&_textarea]:bg-white/90 [&_textarea]:text-[11px] [&_[data-slot=select-trigger]]:h-full [&_[data-slot=select-trigger]]:bg-white/90 [&_[data-slot=select-trigger]]:text-[11px]";

/** Fill out a form. Validation runs on submit, and the same rules guard what gets stored. */
export function FillFormDialog({
  open, form, initialValues, initialBy, onOpenChange, onSubmit,
}: {
  open: boolean;
  form: FormTemplate | null;
  /** Answers to start with, and who is filling it in, for a form opened from a contact. */
  initialValues?: Record<string, string>;
  initialBy?: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: Record<string, string>, submittedBy: string) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(initialValues ?? {});
  const [by, setBy] = useState(initialBy ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});

  const close = (o: boolean) => {
    if (!o) { setValues({}); setBy(""); setErrors({}); }
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl">
        {form && (
          <>
            <div className="border-b px-5 py-4 pr-14">
              <DialogTitle>{form.name}</DialogTitle>
              <DialogDescription className="mt-1">
                {form.description || "Fill in the fields below."}
              </DialogDescription>
            </div>
            <form
              noValidate
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                const found = validateSubmission(form, values);
                setErrors(found);
                if (Object.keys(found).length > 0) return;
                onSubmit(values, by);
                close(false);
              }}
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                <div className="space-y-1.5">
                  <Label htmlFor="fill-by">Your name</Label>
                  <Input id="fill-by" autoComplete="off" value={by} onChange={(e) => setBy(e.target.value)} maxLength={80} />
                </div>
                {form.page ? (
                  <>
                    <div className="relative w-full overflow-hidden rounded-lg border bg-white" style={{ aspectRatio: `${form.page.width} / ${form.page.height}` }} data-testid="fill-page">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a stored data URL, not a remote image */}
                      <img src={form.page.src} alt="" className="absolute inset-0 size-full object-fill" />
                      {splitFields(form.fields).placed.map((f) => (
                        <div key={f.id} className={`absolute ${ON_PAGE}`} style={boxStyle(f.box)}>
                          <Label htmlFor={`fill-${f.id}`} className="sr-only">{f.label}{f.required && " (required)"}</Label>
                          <FieldInput field={f} value={values[f.id] ?? ""} error={errors[f.id]} onChange={(v) => setValues((s) => ({ ...s, [f.id]: v }))} />
                        </div>
                      ))}
                    </div>
                    {splitFields(form.fields).placed.map((f) => errors[f.id] && <p key={f.id} id={`fill-${f.id}-error`} role="alert" className="text-xs text-destructive">{f.label}: {errors[f.id]}</p>)}
                    {splitFields(form.fields).unplaced.map((f) => (
                      <div key={f.id} className="space-y-1.5">
                        <Label htmlFor={`fill-${f.id}`}>{f.label}{f.required && <span className="text-destructive"> *</span>}</Label>
                        <FieldInput field={f} value={values[f.id] ?? ""} error={errors[f.id]} onChange={(v) => setValues((s) => ({ ...s, [f.id]: v }))} />
                        {errors[f.id] && <p id={`fill-${f.id}-error`} role="alert" className="text-xs text-destructive">{errors[f.id]}</p>}
                      </div>
                    ))}
                  </>
                ) : form.fields.map((f) => (
                  <div key={f.id} className="space-y-1.5">
                    <Label htmlFor={`fill-${f.id}`}>{f.label}{f.required && <span className="text-destructive"> *</span>}</Label>
                    <FieldInput field={f} value={values[f.id] ?? ""} error={errors[f.id]} onChange={(v) => setValues((s) => ({ ...s, [f.id]: v }))} />
                    {errors[f.id] && <p id={`fill-${f.id}-error`} role="alert" className="text-xs text-destructive">{errors[f.id]}</p>}
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 border-t px-5 py-3">
                <Button type="button" variant="outline" onClick={() => close(false)}>Cancel</Button>
                <Button type="submit">Submit</Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
