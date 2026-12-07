import React, {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { applyMove, SOLVED } from "./cube.js";
import "./cube-view.css";
import { useMirrorMode, useDimensions } from "./mirror/mode.jsx";
import { mirrorSurfaces, HEIGHT_FACES } from "./mirror/geometry.js";
import { Button } from "./ui.jsx";

const FACES = {
  U: { normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  R: { normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  F: { normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  D: { normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  L: { normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  B: { normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
};

const FACE_NAMES = Object.keys(FACES);
const HOME = { yaw: 0.64, pitch: 0.47 };
const PALETTE = {
  U: ["#fffef2", "#e8ebde"],
  R: ["#fa6658", "#df4539"],
  F: ["#40d49a", "#19ae7d"],
  D: ["#ffe779", "#f4cb52"],
  L: ["#ffb568", "#f49848"],
  B: ["#719bff", "#5181ec"],
};
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const add = (a, b) => a.map((v, i) => v + b[i]);
const scale = (v, k) => v.map((x) => x * k);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function rotate(v, axis, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return add(
    add(scale(v, c), scale(cross(axis, v), s)),
    scale(axis, dot(axis, v) * (1 - c)),
  );
}

const stickers = FACE_NAMES.flatMap((face, f) => {
  const { normal, right, down } = FACES[face];
  return Array.from({ length: 9 }, (_, n) => {
    const column = (n % 3) - 1,
      row = Math.floor(n / 3) - 1;
    const cubie = add(normal, add(scale(right, column), scale(down, row)));
    return {
      id: f * 9 + n,
      face,
      cubie,
      center: add(cubie, scale(normal, 0.5)),
      normal,
      right,
      down,
    };
  });
});

const innerSurfaces = [];
for (const x of [-1, 0, 1])
  for (const y of [-1, 0, 1])
    for (const z of [-1, 0, 1]) {
      if (!x && !y && !z) continue;
      const cubie = [x, y, z];
      for (const face of FACE_NAMES) {
        const { normal, right, down } = FACES[face];
        if (dot(normal, cubie) === 1) continue;
        innerSurfaces.push({
          id: "-" + innerSurfaces.length,
          face,
          cubie,
          center: add(cubie, scale(normal, 0.5)),
          normal,
          right,
          down,
          inner: true,
        });
      }
    }
const allSurfaces = [...stickers, ...innerSurfaces];

// A face is clockwise when observed along its outward normal, hence the negative angle.
const MOVES = new Map();
for (const face of FACE_NAMES)
  for (const suffix of ["", "'", "2"]) {
    const axis = FACES[face].normal;
    const angle =
      suffix === "'" ? Math.PI / 2 : suffix === "2" ? -Math.PI : -Math.PI / 2;
    const token = face + suffix;
    MOVES.set(token, { token, axis, angle });
  }

function matchesTurn(move, prev, next) {
  return move && applyMove(prev, move.token) === next;
}

function camera({ yaw, pitch }) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const across = [cy, 0, -sy],
    down = [sy * sp, -cp, cy * sp],
    forward = [sy * cp, sp, cy * cp];
  const vector = (v) => [dot(v, across), dot(v, down)];
  return { forward, vector };
}

function surfacesInView(view, motion, mirror = null) {
  const result = [];
  for (const s of mirror ? mirror.faces : motion ? allSurfaces : stickers) {
    // Only the two cut planes can become visible inside a turning slice.
    if (!mirror && s.inner && Math.abs(dot(s.normal, motion.axis)) < 0.9)
      continue;
    const turning = motion && dot(s.cubie, motion.axis) === 1;
    const turn = (v) => (turning ? rotate(v, motion.axis, motion.angle) : v);
    const normal = turn(s.normal);
    const facing = dot(normal, view.forward);
    if (facing <= 0.001) continue;
    const center = turn(s.center);
    const [x, y] = view.vector(center);
    const [a, b] = view.vector(turn(s.right));
    const [c, d] = view.vector(turn(s.down));
    const size = mirror ? mirror.scale : 53;
    const matrix = [
      a * size,
      b * size,
      c * size,
      d * size,
      160 + x * size,
      148 + y * size,
    ];
    result.push({
      s,
      matrix: "matrix(" + matrix.join(" ") + ")",
      depth:
        mirror && !motion
          ? dot(s.cubie, view.forward)
          : dot(center, view.forward),
      facing,
    });
  }
  return result.sort((a, b) => a.depth - b.depth);
}

// A sticker swipe selects an outer layer that contains the touched cubie.
// Compare the screen drag against the projected velocity of that sticker for each legal turn.
function swipeMove(sticker, dx, dy, cameraView) {
  const length = Math.hypot(dx, dy);
  let bestScore = 0.48,
    result = null;
  for (const face of FACE_NAMES) {
    const axis = FACES[face].normal;
    if (dot(axis, sticker.cubie) !== 1) continue;
    const [vx, vy] = cameraView.vector(scale(cross(axis, sticker.center), -1));
    const speed = Math.hypot(vx, vy);
    if (speed < 0.08) continue;
    const cosine = (dx * vx + dy * vy) / (length * speed);
    // A diagonal can fit both axes. Prefer sliding a row over spinning the starting face.
    const score = Math.abs(cosine) - (face === sticker.face ? 0.13 : 0);
    if (score > bestScore) {
      bestScore = score;
      result = face + (cosine < 0 ? "'" : "");
    }
  }
  return result;
}

function boundedPose(yaw, pitch) {
  return { yaw, pitch: Math.max(-1.49, Math.min(1.49, pitch)) };
}

export function CubeView({ state = SOLVED, onMove, highlight }) {
  const mirror = useMirrorMode();
  const dimensions = useDimensions();
  const raw =
    typeof state === "string"
      ? state
      : Array.isArray(state)
        ? state.join("")
        : SOLVED;
  const prefix = "cube-" + useId().replace(/[^a-z0-9_-]/gi, "");
  const [pose, setPose] = useState(HOME);
  const [animation, setAnimation] = useState(null);
  const [dragging, setDragging] = useState(false);
  const previous = useRef(raw);
  const gesture = useRef(null);
  const frame = useRef(0);
  const ownTurn = useRef(null);
  const preferred = useRef(null);
  preferred.current = String(highlight || "")
    .trim()
    .replace("′", "'");
  const selected = MOVES.get(preferred.current);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = raw;
    cancelAnimationFrame(frame.current);
    const preferredMove = MOVES.get(ownTurn.current || preferred.current);
    ownTurn.current = null;
    if (
      from === raw ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setAnimation(null);
      return;
    }
    const move = matchesTurn(preferredMove, from, raw)
      ? preferredMove
      : Array.from(MOVES.values()).find((candidate) =>
          matchesTurn(candidate, from, raw),
        );
    if (!move) {
      setAnimation(null);
      return;
    }
    const start = performance.now();
    const duration = Math.abs(move.angle) > 2 ? 300 : 230;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      if (t >= 1) {
        setAnimation(null);
        return;
      }
      const ease = t * t * (3 - 2 * t);
      setAnimation({ from, axis: move.axis, angle: move.angle * ease });
      frame.current = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(frame.current);
  }, [raw]);

  const colors = animation?.from || raw;
  const geometry = useMemo(() => {
    if (!mirror) return null;
    const maxOuter =
      Math.max(...[...HEIGHT_FACES].map((f) => dimensions[f])) /
      dimensions.center;
    return {
      faces: mirrorSurfaces(stickers, allSurfaces, colors, dimensions),
      scale: 83 / (0.5 + maxOuter),
    };
  }, [mirror, colors, dimensions]);
  function startGesture(event) {
    if (gesture.current || event.button !== 0) return;
    const target = event.target.closest?.("[data-sticker]");
    const sticker = target
      ? (geometry?.faces || stickers)[Number(target.dataset.sticker)]
      : null;
    const isCenter = sticker && sticker.id % 9 === 4;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      pose,
      sticker: !isCenter && onMove ? sticker : null,
      consumed: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function continueGesture(event) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId || g.consumed) return;
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y;
    if (!g.sticker) {
      setPose(boundedPose(g.pose.yaw - dx * 0.011, g.pose.pitch + dy * 0.011));
      return;
    }
    if (Math.hypot(dx, dy) < 16) return;
    const move = swipeMove(g.sticker, dx, dy, camera(g.pose));
    if (move) {
      g.consumed = true;
      ownTurn.current = move;
      onMove?.(move);
    }
  }
  function finishGesture(event) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
  }
  function keyPose(event) {
    if (event.key === "Home") {
      event.preventDefault();
      setPose(HOME);
      return;
    }
    const step = {
      ArrowLeft: [-0.24, 0],
      ArrowRight: [0.24, 0],
      ArrowUp: [0, 0.2],
      ArrowDown: [0, -0.2],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    setPose((p) => boundedPose(p.yaw + step[0], p.pitch + step[1]));
  }

  const visible = useMemo(
    () => surfacesInView(camera(pose), animation, geometry),
    [pose, animation, geometry],
  );
  return (
    <div className={"cube-viewport" + (dragging ? " is-dragging" : "")}>
      <svg
        className="cube-viewport__scene"
        viewBox="0 0 320 300"
        role="img"
        tabIndex={0}
        aria-labelledby={prefix + "-title " + prefix + "-help"}
        onKeyDown={keyPose}
        onPointerDown={startGesture}
        onPointerMove={continueGesture}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onLostPointerCapture={finishGesture}
      >
        <title id={prefix + "-title"}>
          {mirror ? "镜面三阶立体轮廓" : "三阶魔方立体视图"}
        </title>
        <desc id={prefix + "-help"}>
          {onMove
            ? "拖动空白处或中心块可旋转视角，滑动边块或角块可转层。"
            : "拖动魔方可旋转视角。"}
          方向键调整视角，Home 键复位。
        </desc>
        <defs>
          {Object.entries(PALETTE).map(([name, tones]) => (
            <linearGradient key={name} id={prefix + name} x2="0.9" y2="1">
              <stop offset="0" stopColor={tones[0]} />
              <stop offset="1" stopColor={tones[1]} />
            </linearGradient>
          ))}
          {mirror && (
            <linearGradient
              id={prefix + "-silver"}
              x1="0"
              y1="0"
              x2="1"
              y2=".85"
            >
              <stop offset="0" stopColor="#eef3f6" />
              <stop offset=".23" stopColor="#c0cbd0" />
              <stop offset=".51" stopColor="#e4ebec" />
              <stop offset=".73" stopColor="#aab7be" />
              <stop offset="1" stopColor="#dce4e7" />
            </linearGradient>
          )}
          <radialGradient id={prefix + "-shadow"}>
            <stop offset="0" stopColor="#102325" stopOpacity=".25" />
            <stop offset=".58" stopColor="#102325" stopOpacity=".10" />
            <stop offset="1" stopColor="#102325" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse
          cx="160"
          cy="269"
          rx="97"
          ry="14"
          fill={"url(#" + prefix + "-shadow)"}
        />
        {visible.map(({ s, matrix, facing }) => {
          const layer = selected && dot(s.cubie, selected.axis) === 1;
          const color = colors[s.id];
          return (
            <g
              key={s.id}
              transform={matrix}
              data-sticker={s.inner ? undefined : s.id}
            >
              <rect
                x="-.503"
                y="-.503"
                width="1.006"
                height="1.006"
                rx=".085"
                fill={s.inner ? "#202a2c" : "#263436"}
                stroke="#192426"
                strokeWidth=".013"
              />
              {!s.inner && (
                <>
                  <rect
                    x="-.445"
                    y="-.445"
                    width=".89"
                    height=".89"
                    rx=".095"
                    fill={
                      mirror
                        ? "url(#" + prefix + "-silver)"
                        : PALETTE[color]
                          ? "url(#" + prefix + color + ")"
                          : "#a3a6a0"
                    }
                  />
                  <rect
                    x="-.445"
                    y="-.445"
                    width=".89"
                    height=".89"
                    rx=".095"
                    fill="#122323"
                    fillOpacity={(1 - facing) * (mirror ? 0.32 : 0.1)}
                    stroke="#fff"
                    strokeOpacity=".25"
                    strokeWidth=".012"
                  />
                  {layer && !animation && (
                    <rect
                      x="-.408"
                      y="-.408"
                      width=".816"
                      height=".816"
                      rx=".082"
                      fill="none"
                      stroke="#243332"
                      strokeOpacity=".59"
                      strokeWidth=".026"
                      strokeDasharray=".11 .06"
                    />
                  )}
                </>
              )}
            </g>
          );
        })}
      </svg>
      <Button
        type="button"
        className="cube-viewport__home"
        aria-label="复位魔方视角"
        title="复位视角"
        onClick={() => setPose(HOME)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 10a8 8 0 1 1 1.3 7.1M4 4.6v5.8h5.8" />
        </svg>
      </Button>
    </div>
  );
}
