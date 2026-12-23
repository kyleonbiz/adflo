/**
 * Customer quotes for the home page. EMPTY ON PURPOSE: add a quote here only when a real customer or pilot has said it and agreed
 * to be named (docs/pilot-plan.md asks for this in week 5). While the list is empty the quote strip is not shown at all.
 * Never write or paraphrase a quote on someone's behalf.
 */
export interface Quote { text: string; name: string; role: string; company: string }

export const QUOTES: Quote[] = [];
