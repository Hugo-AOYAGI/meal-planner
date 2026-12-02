import { expect, test } from "bun:test";
import { addDays, today } from "@shared/dates";
import { createMeal } from "@server/services/catalog/meals";
import { listFridge } from "@server/services/fridge/leftovers";
import { getDays, moveSlot, setSlot } from "@server/services/planning/plan";

// other test files share the database: these days are far ahead
const day = (n: number) => addDays(today(), 150 + n);
const slot = (date: string, moment: "midi" | "soir") => getDays(date, 1).slots.find((s) => s.moment === moment)!;
const plat = (name: string) => createMeal({ name, kind: "plat", status: "regular", notes: null });

test("a meal moved to an empty day leaves its own day empty, with its servings", () => {
  const gratin = plat("Gratin déplacé");
  setSlot({ date: day(0), moment: "soir", servings: 3, entries: [{ mealId: gratin.id }] });
  moveSlot({ from: { date: day(0), moment: "soir" }, to: { date: day(2), moment: "midi" } });
  expect(slot(day(0), "soir").entries).toEqual([]);
  const moved = slot(day(2), "midi");
  expect(moved.entries.map((e) => e.mealName)).toEqual(["Gratin déplacé"]);
  expect(moved.servings).toBe(3);
});

test("a meal moved onto a planned day swaps with it", () => {
  const soupe = plat("Soupe échangée");
  const tarte = plat("Tarte échangée");
  setSlot({ date: day(4), moment: "soir", entries: [{ mealId: soupe.id }] });
  setSlot({ date: day(5), moment: "soir", entries: [{ mealId: tarte.id }] });
  moveSlot({ from: { date: day(4), moment: "soir" }, to: { date: day(5), moment: "soir" } });
  expect(slot(day(4), "soir").entries.map((e) => e.mealName)).toEqual(["Tarte échangée"]);
  expect(slot(day(5), "soir").entries.map((e) => e.mealName)).toEqual(["Soupe échangée"]);
});

test("the portions kept by a moved meal are cooked on its new day", () => {
  const chili = plat("Chili déplacé");
  const yesterday = addDays(today(), -1);
  setSlot({ date: yesterday, moment: "soir", entries: [{ mealId: chili.id, keep: 2 }] });
  expect(listFridge().some((l) => l.name === "Chili déplacé")).toBe(true);
  moveSlot({ from: { date: yesterday, moment: "soir" }, to: { date: day(7), moment: "soir" } });
  expect(listFridge().some((l) => l.name === "Chili déplacé")).toBe(false); // not cooked yet
  expect(slot(day(7), "soir").entries[0]!.keep).toBe(2);
});
