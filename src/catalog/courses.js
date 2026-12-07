import { apply, applyAll, inverse, notation, same } from "./engine.js";

// Recognise the mechanism from the selected model. For example, an edge-turning
// Helicopter Cube and a corner-turning Skewb share a silhouette, not a lesson.
const profiles = {
  cube: {
    name: "中心条与组合棱",
    track:
      "先看中心，再查同色对的棱条。中心未拼齐时，把一条内层移到工作面，在工作面接好同色中心条，再把内层送回。组合棱未齐时跟踪一对棱翼的两个面色。",
    compare:
      "将内层推出，转一下相交的外面，再按原方向的逆向送回内层。观察被带出的中心条和留下的块。",
    final:
      "先检查已经拼好的中心，再检查每组棱翼的两个侧色。只有中心与棱组都齐后才进入外层三阶步骤。偶数阶遇到最后的奇偶情形时保留当前局面，交给该型号的求解页处理。",
  },
  combo: {
    name: "组合切割的独立转轴",
    track:
      "从最长的切缝追到另一端，把面切层和额外的角切层分开。找一块跨两条切线的实体作标记，记录它相对已齐中心的方向。",
    compare:
      "先用普通面层把目标块移到附加转轴附近，再观察附加轴转动一格会带走哪些小块。",
    final:
      "大块轮廓归位后还要检查附加切缝两侧的小贴片，必要时用设置步把它们送到同一工作区。",
  },
  cuboid: {
    name: "截面、层宽与半转",
    track:
      "沿着轴看截面，先数宽和高。矩形截面在保持长方体的转法中只做 180°，按钮用 ² 标出。优先检查长边端面与同一层两端是否对齐。",
    compare:
      "比较移动端层和相邻切层之后的横条位置。有编号的层由指定外面向内数，在复原一条横条之前先记住它属于哪一对侧面。",
    final:
      "如端面已经对好，优先观察相交的矩形侧层。每做一次半转就核对长边两端；若三个边长均不同，三个方向的外层都按半转处理。",
  },
  skewb: {
    name: "角轴与中心配位",
    track:
      "以相交的三个面命名转轴。例如 DRF 是下、右、前三面的共同角。先锁定一个三色角，检查相邻角的三色集合，再检查围在它旁边的中心。",
    compare:
      "选择通过相邻角的第二个转轴，把目标中心送入其作用范围。观察哪些三色角虽然仍在原槽，朝向却已改变。",
    final:
      "第一面必须同时满足四个角的侧色和中心。若大部分角已经正确，用两个相交角轴做局部循环，并在每次完成后检查原先正确的角。",
  },
  helicopter: {
    name: "棱轴与中心片轨道",
    track:
      "沿一条实体棱观察转轴。先选定这条棱两侧的颜色和一片三角中心，检查它能随哪些棱轴到达相邻面。这里演示模型提供的完整定位转，不强行穿过错位的切缝。",
    compare:
      "以两条在顶点相会的棱作工作区，先移动中心片，再让第二条棱作用，最后恢复第一条棱的位置。",
    final:
      "先看三色角，再按轨道比较三角中心片。Curvy Copter 的附加曲边块也需要检查；实物的非整步错切不在本展开图的整步练习中。",
  },
  dino: {
    name: "角轴下的棱块循环",
    track:
      "在一个角的三个面上找出同时靠近尖角的棱块，两色组合决定它们属于哪条棱。把选择的三条棱作为一个工作区。",
    compare:
      "交替选用两个相邻角轴，比较同一棱块的两个贴面；只看其中一张贴纸容易把朝向相反的块误判为归位。",
    final:
      "优先保留已正确的一组棱，移动准备步时记录它们是否离开工作区，最后撤回准备步核对。",
  },
  morph: {
    name: "四面体外形下的切层",
    track:
      "先沿真实切缝确认转轴。外观看似三角面的区块可能相当于立方机构的角或棱；两张或三张贴纸始终一起移动时，把它们当作同一实体。",
    compare:
      "让一条轴转一步，挑出位置改变的块，再检查与它相交的另一条轴。把整个块连同多张色片一起送回，不能只追一张面色。",
    final:
      "一面出现整片同色后仍需沿两条相邻侧边检查对色。若外形或侧色不合，应返回实体块的三向朝向继续判断。",
  },
  tetra: {
    name: "顶轴、底面和相邻三角面",
    track:
      "固定一个三角面作为底面，取一个底角的相邻两面作方向标记。先核对底层边界上跨面的色组，再处理高层或附加切层。",
    compare:
      "把工作块送到同一顶点附近，用相交的两个转轴比较哪些小三角共同移动。多层型号要注意编号代表的切层深度。",
    final:
      "检查底面外缘和邻面最下行，两者同时对好才算底层完成。无独立尖端的型号直接检查主体，有多层切割则逐层从外向内辨认。",
  },
  fto: {
    name: "三角面的四面角与棱",
    track:
      "在八面体上选两个相邻的三角面固定握法。普通 FTO 的顶角接触四个面，棱接触两个面，中心片只有一个面色。先从这些实体块里找出仍错位的一类。",
    compare:
      "保持已经对好的三角区域，使用相交转轴把一片错位中心移到工作区，观察相邻的一组棱角是否也被带动。",
    final:
      "一个三角面看起来统一后，再核对三个侧边的相邻色。若角已部分复原，优先选保留已齐区域的设置步，将剩余块集中处理。",
  },
  octa: {
    name: "八面体切轴与共享顶点",
    track:
      "八张三角面在展开图中沿边相邻。用一个顶点和两张相邻面固定参考；依次比较每个多色块的色组和绕顶点的顺序。",
    compare:
      "先移动只涉及目标片的一层，再借相交轴移入新片，最后撤回设置步。名称相同的面转不能直接替代其他型号的角转。",
    final:
      "绕同一顶点核对各个相邻面；单面配平而顶点侧色不连续时，应继续检查多色块的朝向和位置。",
  },
  mega: {
    name: "五边形星与相邻环带",
    track:
      "选择一个五边形面作底，用五条同底色的双面棱围出星形。再检查每条棱的另一种颜色正对相应邻面，最后补齐星形间的角和邻接棱。",
    compare:
      "用相邻的五边形面搭成一个工作槽。层数较多时先拼中心和棱组，再用外层建立五角星。",
    final:
      "沿着底面的五条边依次检查已完成环带的侧色。中心、棱与角的侧面必须连续后，才能把参考面移向下一圈。",
  },
  dodeca: {
    name: "十二面体的环带与切层",
    track:
      "用一个五边形面和它的一条共享棱确定朝向。找出这款型号的实际转轴，再看目标块位于五边形内部、共享边还是三面交点。",
    compare:
      "相同的十二面体外形既可能面转、也可能角转。先比较同一组几何块在两个轴下的移动轨迹，识别能互换的位置。",
    final:
      "围绕基准面逐个核对邻面。若某个单色中心片已就位但两侧颜色对不上，检查共享棱的另一侧和工作区内的角块。",
  },
  icosa: {
    name: "二十面体上的五面交点",
    track:
      "选一个五个三角面相会的顶点，按顺时针记下它们在模型中的顺序。先辨认沿顶点转、沿面转或沿其他切轴转的工作区，再选择要追踪的块。",
    compare:
      "切换到相交的轴时保持同一参考三角面，观察选定块是否进入第二个轴的作用区域，防止在相似的三角面之间认错方向。",
    final:
      "先逐张检查围绕基准顶点的三角面，再核对向外扩展的第二圈。若一面内全同色，仍要检验与周围面共享的多色实体块。",
  },
};
function profileFor(row) {
  const id = row.id;
  if (/^pg-\d+x\d+x\d+x?$/.test(id)) return profiles.cube;
  if (id.startsWith("pg-cuboid-")) return profiles.cuboid;
  if (id.includes("pyramorphix") || id.includes("morphix"))
    return profiles.morph;
  if (id.includes("helicopter") || id.includes("curvy-copter"))
    return profiles.helicopter;
  if (id.includes("skewb") && row.family === "立方异形") return profiles.skewb;
  if (id === "pg-dino") return profiles.dino;
  if (id.includes("fto")) return profiles.fto;
  if (
    /(megaminx|gigaminx|teraminx|petaminx|examinx|zetaminx|yottaminx)$/.test(id)
  )
    return profiles.mega;
  return (
    {
      正阶: profiles.combo,
      立方异形: profiles.combo,
      四面体: profiles.tetra,
      八面体: profiles.octa,
      十二面体: profiles.dodeca,
      二十面体: profiles.icosa,
    }[row.family] || profiles.combo
  );
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const order = (model, name) =>
  model.turns[name].reduce((n, c) => (n / gcd(n, c.length)) * c.length, 1);
const op = (name) => [name, 1];
const cache = new WeakMap();
function counts(model, state) {
  const counts = Array(model.faceNames.length).fill(0);
  for (let i = 0; i < state.length; i++)
    if (state[i] !== model.solved[i]) counts[model.solved[i]]++;
  return counts;
}
function different(a, b) {
  return a.some((v, i) => v !== b[i]);
}
function chooseAxes(model, row) {
  const legal = model.selectable,
    inner = legal.find((n) => /^2/.test(n)),
    outer =
      (row.family === "长方体" &&
        legal.find((n) => !n.endsWith("²") && !/^\d/.test(n))) ||
      legal[0];
  const first = inner || outer;
  // Opposite faces and parallel nested slices can commute. Select the second
  // axis by its actual permutation on colours instead of its spelling.
  const s = model.solved,
    firstState = apply(model, s, op(first));
  let second = legal.find(
    (b) =>
      b !== first &&
      different(
        apply(model, firstState, op(b)),
        apply(model, apply(model, s, op(b)), op(first)),
      ),
  );
  if (!second) second = legal.find((b) => b !== first) || first;
  return { first, second, outer };
}
export function buildCatalogCourses(model, row) {
  if (cache.has(model)) return cache.get(model);
  const { first, second, outer } = chooseAxes(model, row),
    profile = profileFor(row);
  const a = op(first),
    b = op(second);
  const sequence = [a, b, ...inverse([a, b]).reverse()];
  const entries = [
    {
      title: profile.name,
      recognize: profile.track,
      method:
        "先正对 " +
        outer +
        " 的转轴。这一档在模型中转 " +
        360 / order(model, outer) +
        "°。从例题起点只转一次；跟踪同一实体在两个邻面的贴片。",
      check: "完成后逐一观察沿该转层周围的面，归位块的两个侧色也要接回邻面。",
      moves: [op(outer)],
    },
    {
      title: "设置工作区并恢复参照面",
      recognize: profile.compare,
      method:
        "先做 " +
        notation(a) +
        " 把工作块带到第二条轴能触及的位置，再做 " +
        notation(b) +
        "，最后撤回第一步。注意撤回后哪些块回到原槽。",
      check: "先核对被借用的那一层，再检查两条切轴交会处的目标块。",
      moves: [a, b, ...inverse([a])],
    },
    {
      title: "对照局部换位后的邻面",
      recognize: profile.final,
      method:
        "依次做两步设置，再按原顺序分别做反向转动。两个相交的转轴通常不能交换次序。按步观察哪些块离开后又返回。",
      check: "用展开图一次检查所有面，包括暂时看不到的背面。",
      moves: sequence,
    },
  ];
  const courses = entries.map((entry) => {
    const target = model.solved,
      start = applyAll(model, target, inverse(entry.moves));
    const perFace = counts(model, start),
      unaffected = model.faceNames.filter((_, i) => perFace[i] === 0);
    // Every sample starts in a reachable state and is checked against this exact model.
    if (!same(applyAll(model, start, entry.moves), target))
      throw Error("课程演示回放错误：" + row.name);
    return {
      ...entry,
      start,
      target,
      check:
        entry.check +
        " 本例起点有 " +
        perFace.reduce((a, b) => a + b, 0) +
        " 张贴片偏离目标面。" +
        (unaffected.length
          ? "可用 " + unaffected.slice(0, 3).join("、") + " 面作起点参照。"
          : "从第一步的工作轴开始检查。"),
    };
  });
  cache.set(model, courses);
  return courses;
}
export function diagnoseCatalogState(model, state) {
  const perFace = counts(model, state),
    total = perFace.reduce((a, b) => a + b, 0);
  if (!total)
    return {
      text: "各面已经复原。可选择一个例题，练习后再回到自己的局面。",
      course: 0,
    };
  const dirty = model.faceNames.filter((_, i) => perFace[i] > 0);
  const fixed = model.faceNames.filter((_, i) => perFace[i] === 0);
  const orbits = Object.values(model.pieces || {}),
    wrongBlocks = {};
  for (const orbit of orbits)
    for (const stickers of orbit) {
      if (stickers.some((i) => model.solved[i] !== state[i]))
        wrongBlocks[stickers.length] = (wrongBlocks[stickers.length] || 0) + 1;
    }
  const blocks = Object.entries(wrongBlocks).map(
    ([size, num]) => size + " 面色块 " + num + " 个",
  );
  return {
    text:
      "当前 " +
      dirty.length +
      " 个面尚有错色，共 " +
      total +
      " 张贴片。" +
      (fixed.length
        ? "先用 " + fixed.slice(0, 2).join("、") + " 面确定持方。"
        : "先固定 " + dirty[0] + " 面与一条相邻棱。") +
      (blocks.length ? "按块检查：" + blocks.join("，") + "。" : "") +
      "需要当前局面的完整步骤时，在求解页载入练习局面。",
    course: total < state.length / 3 ? 2 : 1,
  };
}
