import test from "node:test";
import assert from "node:assert/strict";
import { average5, effective, formatTime } from "../src/records.js";
const row = (ms, penalty = "OK") => ({ ms, penalty });
test("计时按百分秒显示，罚时与原始成绩分别存储", () => {
  assert.equal(formatTime(62129), "1:02.12");
  assert.equal(effective(row(10000, "+2")), 12000);
  assert.equal(formatTime(effective(row(999, "DNF"))), "DNF");
});
test("最近 Ao5 去掉一头一尾，第二个 DNF 使整组无效", () => {
  const group = [
    row(11000),
    row(9000, "+2"),
    row(13000),
    row(8000),
    row(10000, "DNF"),
  ];
  assert.equal(average5(group.slice(0, 4)), null);
  assert.equal(average5([...group, row(100)]), (11000 + 11000 + 13000) / 3);
  assert.equal(average5([row(1, "DNF"), ...group.slice(1)]), Infinity);
});
