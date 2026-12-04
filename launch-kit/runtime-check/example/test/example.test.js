import assert from "node:assert/strict";
import test from "node:test";

test("the example job passes independently of the install observation", () => {
  assert.equal([2, 3].reduce((sum, value) => sum + value, 0), 5);
});
