import { expect, test } from "bun:test";
import { addDays, today } from "@shared/dates";
import { createMeal } from "@server/services/catalog/meals";
import { getDays, moveSlot, setSlot } from "@server/services/planning/plan";
import { mealReminder, sendMealReminder } from "@server/services/push/meals";

// other test files share the database: these days are far ahead
const day = (n: number) => addDays(today(), 250 + n);
const slot = (date: string, moment: "midi" | "soir") => getDays(date, 1).slots.find((s) => s.moment === moment)!;
const plat = (name: string) => createMeal({ name, kind: "plat", status: "regular", notes: null });

test("a planned meal asks for a reminder, which names it; servings and meals are kept", () => {
  const curry = plat("Curry rappel");
  setSlot({ date: day(0), moment: "soir", servings: 3, entries: [{ mealId: curry.id }] });
  expect(slot(day(0), "soir").remind).toBe(false);
  expect(mealReminder(slot(day(0), "soir"))).toBeNull();

  setSlot({ date: day(0), moment: "soir", remind: true });
  const s = slot(day(0), "soir");
  expect(s.remind).toBe(true);
  expect(s.servings).toBe(3);
  expect(s.entries.map((e) => e.mealName)).toEqual(["Curry rappel"]);
  expect(mealReminder(s)).toEqual({ title: "Ce soir", body: "Curry rappel (3 pers.)" });

  setSlot({ date: day(0), moment: "soir", remind: false });
  expect(slot(day(0), "soir").remind).toBe(false);
});

test("the reminder follows a moved meal, and goes with the slot's last meal", () => {
  const tarte = plat("Tarte rappel");
  setSlot({ date: day(2), moment: "midi", entries: [{ mealId: tarte.id }], remind: true });
  moveSlot({ from: { date: day(2), moment: "midi" }, to: { date: day(3), moment: "soir" } });
  expect(slot(day(2), "midi").remind).toBe(false);
  expect(slot(day(3), "soir").remind).toBe(true);

  setSlot({ date: day(3), moment: "soir", entries: [] });
  setSlot({ date: day(3), moment: "soir", entries: [{ mealId: tarte.id }] });
  expect(slot(day(3), "soir").remind).toBe(false);
});

test("nothing is sent for a slot without a reminder", async () => {
  expect(await sendMealReminder("midi", day(5))).toBe(0);
});
