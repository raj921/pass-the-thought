import { expect, test } from "vitest";
import { ANIMALS } from "./animals";
import { NAMES } from "../lib/describe";

test("everyone who can join has a drawing", () => {
  expect(Object.keys(ANIMALS).sort()).toEqual([...NAMES].sort());
});
