import { SOLVED, applyMove, applyMoves, invert } from "./cube.js";

const rightTrigger = "R U R' U'";
const insertRight = "U R U' R' U' F' U F";
const makeCross = "F R U R' U' F'";
const swapEdges = "R U R' U R U2 R' U";
const cycleCorners = "U R U' L' U R' U' L";
const twistCorner = "R' D' R D";

const chapters = [
  {
    title: "底层黄十字",
    goal: "底面四条黄棱围成十字，每条棱的侧色与旁边的中心同色。",
    hold: "白中心朝上，黄中心朝下。先找只有两个色块的黄棱，把四个黄色贴面送到白中心四周，做成“小花”。",
    method:
      "黄贴面朝下时先腾空正上方的花瓣位，转所在侧面 180°；黄贴面在中层时，腾空它将要到达的顶层位置，转相邻的面 90° 让黄色朝上。若棱在顶层或底层、黄色却朝侧面，先转该侧面一格，让棱进入中层再处理。",
    next: "小花完成后看每片花瓣的侧色。转 U 对齐同色侧中心，再把该面转 180°，将这条棱送到底面。逐条对齐，直到四个侧面各有一条同色竖线。",
    example:
      "示例中的四条花瓣都已对准各自的中心，依次转前、右、后、左面各半圈。跟着观察黄色怎样从顶层移到底层。",
    formula: "对齐一条，转该侧面 180°",
    moves: "F2 R2 B2 L2",
  },
  {
    title: "归位底层角块",
    goal: "底面成为完整的黄色面，四侧最下面的一行也各自同色。",
    hold: "黄面朝下。找一块带黄色的顶层角，按另外两种颜色找到它的两个侧中心。将这两个侧面握在前、右，转 U，把角放到右前上方。",
    method:
      "连续做右手四步，每四步结束再看一次右前下角。只要目标角在正确的顶层准备位，重复 1、3 或 5 组即可将它装入底层。",
    next: "若目标角困在底层，先把它握在右前下，做一组将它带到顶层，再对准目标槽。如果四个角都黄朝下，仍需逐侧核对底行。",
    example:
      "右前上角正好在目标槽上方。做完一组，检查角块的三个贴面，再检查上一课的十字。",
    formula: rightTrigger,
    moves: rightTrigger,
  },
  {
    title: "填满中层四棱",
    goal: "下方两层全部复原，前后左右各有两行颜色与中心一致。",
    hold: "顶层寻找不含白色的棱。将棱移到前上方，使朝前的贴面与前中心同色。看这条棱朝上的颜色属于左中心还是右中心。",
    method:
      "目标在右就用右插 U R U′ R′ U′ F′ U F；目标在左用镜像左插 U′ L′ U L U F U′ F′。始终保持相同前面，做完整组再检查。",
    next: "若顶层找不到合适棱，而中层还有错位或翻转的棱，先把错棱放在前右，做右插将它带到顶层，再重新对齐并插入。",
    example:
      "示例顶层前棱的侧色已对准前中心，朝上的颜色属于右面。先转 U 暂时让开目标槽，再跟完整个右插。",
    formula: insertRight,
    moves: insertRight,
  },
  {
    title: "做出顶层白十字",
    goal: "白中心与四条顶棱组成白十字，此时先只观察顶面的棱。",
    hold: "白面朝上。从正上方看白棱的位置，忽略角块。如果是直线，把它握成左右向；如果是折角，把两条白棱握在左方与后方。",
    method:
      "保持前面，做一组公式，再看白棱的形状。只有中心白点时，从任一前面做一组；得到折角或直线后，重新持方再做。",
    next: "从白点经折角、横线到十字，最多三组。已经有白十字就进入下一课。",
    example:
      "本例从左右横线开始。第一步是转 F，最后一步是 F′，两步之间夹着熟悉的右手四步。",
    formula: makeCross,
    moves: makeCross,
  },
  {
    title: "对齐白十字侧色",
    goal: "四条顶棱的白色都朝上，四个侧色也各自与中心吻合。",
    hold: "先尝试 U、U2 或 U′，寻找能让两条或四条顶棱侧色吻合的位置。若相邻两条已对好，转动整颗魔方，使正确的两条位于后方与右方。",
    method:
      "公式对调前上棱和左上棱。若只有相对的两条正确，先做一组，再转 U 寻找相邻的正确棱，将其放在后、右，再做一组。",
    next: "看四个侧面的顶边中格，逐一核对中心。角块会随公式移动，可以留到下一课。",
    example:
      "两个待交换的顶棱位于前、左。播放到结尾，看它们的侧色如何回到同色中心上方。",
    formula: swapEdges,
    moves: swapEdges,
  },
  {
    title: "定位四个顶角",
    goal: "四个顶角都在属于自己的三个中心之间，白色可以暂时朝侧面。",
    hold: "寻找位置正确的角，例如白、绿、红角应当位于这三个中心的交界处。只看颜色组合。通过水平转动整颗魔方，把正确角放在右前上。",
    method:
      "做一组公式，它会保留右前上角的位置，并轮换另外三个顶角。还没有全部到位时，保持握法再做一组。",
    next: "如果一开始没有正确角，从任一前面做一组，再找正确角。如果四角都已在各自的三色交界处，可直接练最后一课。",
    example:
      "观察作为基准的右前上角；另外三个角完成一轮换位，四条已对齐的顶棱最终也会保持正确。",
    formula: cycleCorners,
    moves: cycleCorners,
  },
  {
    title: "翻正顶角并收尾",
    goal: "所有白角朝上，六面复原，四侧顶行也与中心对齐。",
    hold: "白面朝上，把一个白色尚未朝上的角放在右前上。选定前中心后保持整颗魔方的朝向。",
    method:
      "重复 R′ D′ R D，每次做满四步，直到当前角的白色朝上，通常要两组或四组。只转 U、U′ 或 U2，把下一个未翻好的角送到同一个右前上位置。",
    next: "中途底层会显得混乱，继续完成各角的整组操作。在所有白色都朝上后，仅转顶层使四侧与中心对齐。不要漏掉每组最后的 D。",
    example:
      "本例有两个方向错误的顶角。先做两组四步，转 U 换角，再做四组，最后 U′ 对齐。可用下方步数按钮跳到换角前后。",
    formula: twistCorner,
    moves: [
      twistCorner,
      twistCorner,
      "U",
      twistCorner,
      twistCorner,
      twistCorner,
      twistCorner,
      "U'",
    ].join(" "),
  },
];

// Each lesson starts exactly where the previous lesson's demonstration ends.
// Building the chain backwards guarantees a legal starting position.
let target = SOLVED;
export const LESSONS = chapters.map((chapter, index) => ({
  ...chapter,
  index,
  moves: chapter.moves.split(" "),
}));
for (let index = LESSONS.length - 1; index >= 0; index -= 1) {
  const lesson = LESSONS[index];
  lesson.target = target;
  lesson.start = applyMoves(target, invert(lesson.moves));
  target = lesson.start;
}

// Alternate drills cover common starting cases. Taking a drill backwards from a
// verified target puts its demonstration and its practice button on the same state.
function makeDrill(
  lesson,
  title,
  example,
  moves,
  target = lesson.target,
  completion = "本例目标已达成",
) {
  const sequence = moves.split(" ");
  return {
    title,
    example,
    moves: sequence,
    target,
    start: applyMoves(target, invert(sequence)),
    completion,
  };
}

for (const lesson of LESSONS) {
  lesson.drills = [
    {
      title: "主线 · " + lesson.title,
      example: lesson.example,
      moves: lesson.moves,
      start: lesson.start,
      target: lesson.target,
      completion: "本课目标已达成",
    },
  ];
}

const petals = LESSONS[0];
const petalGoal = "四片花瓣已集齐，可接着练主线";
petals.drills.push(
  makeDrill(
    petals,
    "花瓣准备 · 黄色在底面",
    "盯住黄绿棱：它现在位于前下边，黄色朝下，正上方的前上边是空花瓣位。前面转半圈，把黄色送到白中心旁边。",
    "F2",
    petals.start,
    petalGoal,
  ),
  makeDrill(
    petals,
    "花瓣准备 · 黄色在中层",
    "黄绿棱在左前边，黄色朝左，前上方有空位。正对绿色前面看，顺时针转一格，就能让黄色朝上。",
    "F",
    petals.start,
    petalGoal,
  ),
  makeDrill(
    petals,
    "花瓣准备 · 黄色在顶层侧面",
    "黄绿棱在右上边，黄色朝右。R′ 把它移到前右中层，U 把空花瓣位送到前上边，F′ 让黄色朝上。观察另外三片花瓣怎样被保留。",
    "R' U F'",
    petals.start,
    petalGoal,
  ),
  makeDrill(
    petals,
    "花瓣准备 · 黄色在底层侧面",
    "黄绿棱位于右下边，黄色朝右。R 移它到前右中层，F′ 把它送上去，R′ 接回第一步暂时移走的那片花瓣。",
    "R F' R'",
    petals.start,
    petalGoal,
  ),
);

const corner = LESSONS[1];
corner.drills.push(
  makeDrill(
    corner,
    "角块在顶层，黄色朝上",
    "右前上角的黄色朝上。面向绿色，不要改握法，连做三组右手四步；每满四步再检查右前下槽。",
    Array(3).fill(rightTrigger).join(" "),
  ),
  makeDrill(
    corner,
    "角块已在底层，方向错误",
    "右前下槽里的三种颜色正确，但黄色朝右。先用一组右手四步将角块带到顶层，再做一组把它正确插回。",
    [rightTrigger, rightTrigger].join(" "),
  ),
);

const middle = LESSONS[2];
middle.drills.push(
  makeDrill(
    middle,
    "目标在左，练习左插",
    "前上棱的侧色已经对准绿色前中心，朝上的橙色属于左中心。沿左侧的镜像路径，把它送入左前槽。",
    "U' L' U L U F U' F'",
  ),
);

const cross = LESSONS[3];
cross.drills.push(
  makeDrill(
    cross,
    "两条白棱呈折角",
    "从上方看，白棱分别在左方、后方。完成第一组会得到左右横线；保持前面，再做一组组成白十字。",
    [makeCross, makeCross].join(" "),
  ),
  makeDrill(
    cross,
    "顶面没有朝上的白棱",
    "从中心白点开始，先做一组得到右前折角，再转 U2 将它调整到左后。继续两组：第一组得到左右横线，第二组完成十字。",
    [makeCross, "U2", makeCross, makeCross].join(" "),
  ),
);

const edges = LESSONS[4];
edges.drills.push(
  makeDrill(
    edges,
    "仅两条相对的顶棱正确",
    "开始时左、右棱正确。先做一组，再转 U，使后、左两棱正确。接下来把红色右面当新前面做同一公式；演示保留绿色前面，第二组用原来的 B 来表示新握法中的 R。",
    [swapEdges, "U", swapEdges.replaceAll("R", "B")].join(" "),
  ),
);

const corners = LESSONS[5];
corners.drills.push(
  makeDrill(
    corners,
    "四角都不在自己的位置",
    "先从绿色前面做一组，右后上角将回到正确的三色交界处。用红色作新前面，把该角握到右前上，再做一组。演示按原来的朝向标记，新握法的 R、L 分别对应 B、F。",
    [
      cycleCorners,
      cycleCorners.replace(/[RL]/g, (face) => (face === "R" ? "B" : "F")),
    ].join(" "),
  ),
);

export function buildFrames(lesson) {
  const frames = [lesson.start];
  for (const move of lesson.moves) {
    frames.push(applyMove(frames[frames.length - 1], move));
  }
  return frames;
}
