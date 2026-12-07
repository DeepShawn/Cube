const DB_NAME = "deepshawn-cube";
let opening;
function openRecords() {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("solves", { keyPath: "id" });
      request.onerror = () => {
        opening = undefined;
        reject(request.error);
      };
      request.onsuccess = () => resolve(request.result);
    });
  return opening;
}
async function transaction(mode, operation) {
  const db = await openRecords();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("solves", mode);
    const request = operation(tx.objectStore("solves"));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = tx.onerror = () =>
      reject(tx.error || new Error("本地成绩读写失败"));
  });
}
export const allRecords = () =>
  transaction("readonly", (store) => store.getAll());
export const saveRecord = (entry) =>
  transaction("readwrite", (store) => store.put(entry));
export const removeRecord = (id) =>
  transaction("readwrite", (store) => store.delete(id));
export async function importRecords(entries) {
  if (
    !Array.isArray(entries) ||
    entries.some(
      (r) =>
        !r ||
        typeof r.id !== "string" ||
        typeof r.player !== "string" ||
        !r.player.trim() ||
        !["virtual", "physical"].includes(r.mode) ||
        !["OK", "+2", "DNF"].includes(r.penalty) ||
        !Number.isFinite(r.ms) ||
        r.ms < 0 ||
        !Number.isFinite(r.at) ||
        typeof r.scramble !== "string" ||
        typeof r.puzzle !== "string" || !/^(?:222|333|picture|mirror|band222|gearshift|pyram|clock|sq1|pg-[a-z0-9-]{1,85})$/.test(r.puzzle),
    )
  )
    throw Error("文件含有无法识别的魔方成绩。");
  await transaction("readwrite", (store) => {
    for (const entry of entries) store.put(entry);
  });
}
export function effective(entry) {
  return entry.penalty === "DNF"
    ? Infinity
    : entry.ms + (entry.penalty === "+2" ? 2000 : 0);
}
export function average5(newestFirst) {
  if (newestFirst.length < 5) return null;
  const times = newestFirst
    .slice(0, 5)
    .map(effective)
    .sort((a, b) => a - b);
  return (times[1] + times[2] + times[3]) / 3;
}
export function formatTime(ms) {
  if (ms === null || ms === undefined) return "—";
  if (!Number.isFinite(ms)) return "DNF";
  const cs = Math.floor(ms / 10);
  const seconds = String(Math.floor(cs / 100) % 60).padStart(2, "0");
  return (
    Math.floor(cs / 6000) +
    ":" +
    seconds +
    "." +
    String(cs % 100).padStart(2, "0")
  );
}
