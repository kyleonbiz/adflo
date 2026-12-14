import { z } from "zod";
import { FIELD_TYPES } from "./types";
import { MAX_PAGE_CHARS } from "./page";

const unit = z.number().min(0).max(1);
const boxSchema = z.object({ x: unit, y: unit, w: unit, h: unit }).refine((b) => b.x + b.w <= 1.0001 && b.y + b.h <= 1.0001, {
  message: "A field box must stay on the page",
});
const pageSchema = z.object({
  src: z.string().startsWith("data:image/jpeg;base64,").max(MAX_PAGE_CHARS, "The page photo is too large"),
  width: z.number().int().positive().max(5000),
  height: z.number().int().positive().max(5000),
});

const fieldSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().trim().min(1, "Every field needs a label").max(80, "Keep labels under 80 characters"),
    type: z.enum(FIELD_TYPES.map((t) => t.value) as [string, ...string[]]),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1, "Options cannot be empty").max(60, "Keep options under 60 characters")).max(20, "At most 20 options"),
    box: boxSchema.optional(),
  })
  .refine((f) => f.type !== "select" || f.options.length >= 2, {
    path: ["options"], message: "A dropdown needs at least two options",
  });

export const formBuilderSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a form name").max(120, "Keep it under 120 characters"),
    description: z.string().trim().max(300, "Keep it under 300 characters"),
    fields: z.array(fieldSchema).min(1, "Add at least one field").max(30, "At most 30 fields"),
    documentTemplate: z.string().max(4000, "Keep the template under 4000 characters"),
    page: pageSchema.optional(),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    for (const f of v.fields) {
      const key = f.label.trim().toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["fields"], message: `Two fields are called "${f.label.trim()}". Labels must be unique.` });
      seen.add(key);
    }
  });

export type FormBuilderValues = z.output<typeof formBuilderSchema>;
