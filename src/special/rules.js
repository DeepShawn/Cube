import { clockScramble } from "./clock-rules.js";
import { squareScramble } from "./square-rules.js";
export function specialScramble(id) {
  if (id === "clock") return clockScramble();
  if (id === "sq1") return squareScramble();
  throw Error("未知机构");
}
export function inverseClock(moves) {
  return moves
    .slice()
    .reverse()
    .map((m) =>
      m === "y2" ? m : m.slice(0, -1) + (m.endsWith("+") ? "-" : "+"),
    );
}
export const SPECIAL_LESSONS = {
  clock: [
    {
      title: "认针组与相邻四表",
      body: "把 12 点朝上。UL 表示左上针升起，其余针按下。拨动该针旁的轮时，正面左上 2×2 四个表盘同步；背面的相连角针朝相反方向走。",
      goal: "对照背面的右上角，从例题起点将两面的表针拨回 12 点。",
      moves: ["UL2+"],
    },
    {
      title: "一侧六表与整面九表",
      body: "U 表示两枚上针一起升起；U1+ 会带动正面上两排。ALL 表示四针升起，九个表盘一起走，原有相对位置保持。",
      goal: "先调整上面两排，再用整面一次对齐。",
      moves: ["U2-", "ALL1+"],
    },
    {
      title: "翻面与任意目标",
      body: "y2 表示保持 12 点朝上，把背面翻到前方。依次设置指明的针组和旋转量，最后翻回原朝向核对两个面。",
      goal: "比较翻面前后的角表联动，跟随四步将 18 个表针同时拨正。",
      moves: ["UR3+", "y2", "R2-", "y2"],
    },
  ],
  sq1: [
    {
      title: "识别块宽与 30° 转层",
      body: "上层和下层各分成 12 个扇区。一个棱块占一格，一个角块占连续两格。正对各层，(x,y) 分别转动上下层 x、y 格，一格是 30°。",
      goal: "同时调整上下层，让侧色与中层重新对齐。",
      moves: ["(1,-1)"],
    },
    {
      title: "寻找合法切线",
      body: "斜线 / 表示右半体翻转 180°。两层在切线的两个交点都要有块缝；若切线穿过任何角块，先转层重新对齐。",
      goal: "观看切片如何将半层楔块互换，同时翻转腰层，再回到方形。",
      moves: ["/", "(3,0)"],
    },
    {
      title: "方形后的角棱置换",
      body: "归成立方外形后，还要检查每个角、棱的侧色与腰层。此例先对齐切线，用两次切片交换两对角块，棱块最终回到原位。",
      goal: "跟随五步，检查首尾的八个棱块及腰层。",
      moves: ["(0,2)", "/", "(-2,-2)", "/", "(2,0)"],
    },
  ],
};
