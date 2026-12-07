export function sequence(state, moves, apply) {
  return moves.reduce(apply, state);
}
export function inverse(moves) {
  return moves.slice().reverse().map(move =>
    move.endsWith('2') ? move : move.endsWith("'") ? move[0] : move + "'");
}
export function randomMoves(faces, suffixes, length) {
  const moves = [];
  for (let i = 0; i < length; i++) {
    const choices = faces.filter(face => face !== moves.at(-1)?.[0]);
    const face = choices[Math.floor(Math.random() * choices.length)];
    moves.push(face + suffixes[Math.floor(Math.random() * suffixes.length)]);
  }
  return moves;
}
export function permute(state, destinations) {
  const after = Array(state.length);
  destinations.forEach((to, from) => { after[to] = state[from]; });
  return after.join('');
}
