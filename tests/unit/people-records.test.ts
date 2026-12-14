import { describe, expect, it } from "vitest";
import { fileLines, fileSummary, fileText, manualRecord, recordProblem, reviewState, withRecord, MAX_RECORDS } from "@/lib/people/records";
import { personFromForm, summarize, validatePerson } from "@/lib/people/logic";
import type { Person } from "@/lib/people/types";

const T = "2026-12-14";
const person = (o: Partial<Person> = {}): Person => ({ id: "p1", name: "Sam Rivera", role: "Electrician", kind: "employee", status: "active", email: "", phone: "", startedOn: "2024-03-01", endedOn: null, notes: "", createdOn: "2024-03-01", ...o });
const form = (o: Record<string, string> = {}) => ({ name: "Sam Rivera", role: "", kind: "employee", status: "active", email: "", phone: "", startedOn: "", endedOn: "", notes: "", ...o });

describe("recording in a personnel file", () => {
  it("needs words, a real date and a known kind", () => {
    expect(recordProblem({ on: T, kind: "review", text: "  " })).toBe("Say what happened.");
    expect(recordProblem({ on: "2026-13-40", kind: "review", text: "Annual review" })).toBe("Use a real date.");
    expect(recordProblem({ on: T, kind: "gossip", text: "x" })).toBe("Pick what kind of entry this is.");
    expect(recordProblem({ on: T, kind: "review", text: "Annual review", nextReviewOn: "soon" })).toBe("Use a real date for the next review.");
    expect(recordProblem({ on: T, kind: "training", text: "First aid refresher" })).toBeNull();
    expect(manualRecord("r1", { on: T, kind: "safety", text: "Ladder\n  safety   talk" })).toEqual({ id: "r1", on: T, kind: "safety", text: "Ladder safety talk" });
    expect(manualRecord("r1", { on: T, kind: "safety", text: "" })).toBeNull();
  });

  it("adds a line, and a review with a next-review date sets when the next one is due", () => {
    const rec = manualRecord("r1", { on: T, kind: "review", text: "Annual review" })!;
    const reviewed = withRecord(person(), rec, "2027-12-14");
    expect(reviewed.records).toEqual([rec]);
    expect(reviewed.nextReviewOn).toBe("2027-12-14");
    const training = withRecord(reviewed, manualRecord("r2", { on: T, kind: "training", text: "OSHA 10" })!, "2030-01-01");
    expect(training.nextReviewOn).toBe("2027-12-14"); // only a review moves it
    expect(training.records).toHaveLength(2);
  });

  it("keeps the newest lines when a file is very long", () => {
    let p = person();
    for (let i = 0; i < MAX_RECORDS + 5; i++) p = withRecord(p, { id: `r${i}`, on: T, kind: "note", text: `n${i}` });
    expect(p.records).toHaveLength(MAX_RECORDS);
    expect(p.records!.at(-1)!.id).toBe(`r${MAX_RECORDS + 4}`);
  });
});

describe("reading a file", () => {
  it("lists newest first, with when they started and left from their own record", () => {
    const p = person({ status: "former", endedOn: "2026-06-30", records: [
      { id: "a", on: "2025-01-10", kind: "review", text: "First review" },
      { id: "b", on: "2026-02-01", kind: "training", text: "Forklift" },
    ] });
    expect(fileLines(p).map((l) => [l.kind, l.on])).toEqual([["left", "2026-06-30"], ["training", "2026-02-01"], ["review", "2025-01-10"], ["joined", "2024-03-01"]]);
  });

  it("works out last review, counts and whether the next review is due", () => {
    const p = person({ nextReviewOn: "2026-12-20", records: [
      { id: "a", on: "2025-01-10", kind: "review", text: "First" }, { id: "b", on: "2026-01-10", kind: "review", text: "Second" },
      { id: "c", on: "2026-02-01", kind: "training", text: "Forklift" }, { id: "d", on: "2026-03-01", kind: "safety", text: "Toolbox talk" },
    ] });
    expect(fileSummary(p, T)).toMatchObject({ entries: 4, reviews: 2, trainings: 1, safety: 1, lastReview: "2026-01-10", nextReview: "2026-12-20", state: "soon" });
    expect(reviewState(person({ nextReviewOn: "2026-12-01" }), T)).toBe("overdue");
    expect(reviewState(person({ nextReviewOn: "2027-06-01" }), T)).toBeNull();
    expect(reviewState(person({ nextReviewOn: null }), T)).toBeNull();
    expect(reviewState(person({ status: "former", nextReviewOn: "2026-01-01" }), T)).toBeNull(); // former people raise nothing
  });

  it("makes a plain document with the summary and every line", () => {
    const text = fileText(person({ nextReviewOn: "2027-01-05", records: [{ id: "a", on: "2026-01-10", kind: "review", text: "Annual review, meets expectations" }] }), T);
    expect(text.startsWith("PERSONNEL FILE: SAM RIVERA")).toBe(true);
    expect(text).toContain("Last review:");
    expect(text).toContain("Next review due:");
    expect(text).toContain("[Review] Annual review, meets expectations");
    expect(text).toContain("[Started]");
  });
});

describe("the people list and form with personnel files", () => {
  it("counts people whose review is due or overdue, and not former people", () => {
    const list = [person({ id: "a", nextReviewOn: "2026-12-01" }), person({ id: "b", nextReviewOn: "2026-12-30" }), person({ id: "c", nextReviewOn: "2027-09-01" }), person({ id: "d", status: "former", nextReviewOn: "2026-01-01" })];
    expect(summarize(list, [], T).reviewsDue).toBe(2);
  });
  it("checks the next-review date and keeps the file when a person is edited", () => {
    expect(validatePerson(form({ nextReviewOn: "tomorrow" })).nextReviewOn).toBe("Enter a valid date");
    expect(validatePerson(form({ nextReviewOn: "2027-01-05" }))).toEqual({});
    const before = person({ records: [{ id: "a", on: T, kind: "note", text: "Kept" }] });
    const after = personFromForm(form({ nextReviewOn: "2027-01-05" }), before.id, T, before.createdOn, before);
    expect(after.records).toEqual(before.records);
    expect(after.nextReviewOn).toBe("2027-01-05");
    expect(personFromForm(form(), before.id, T, before.createdOn).records).toBeUndefined();
  });
});
