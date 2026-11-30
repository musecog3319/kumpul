// Deterministic staging for the entry's screenshots: each scene poses
// the real game objects mid-moment — a thrust landing, a hammer coming
// down on a guard, the loser flat on the stones — so the pictures in
// screenshots/ are honest renders of the game's own code, never edits.

function poseAttack(fighter, kind, stateT) {
  fighter.state = 'attack';
  fighter.moveKind = kind;
  fighter.move = fighter.def.moves[kind];
  fighter.stateT = stateT;
  fighter.moveHasHit = true; // a posed strike must not land twice
}

export function stageShot(match, name, spawnSparks) {
  const [laras, bara] = match.fighters;
  match.mode = 'human';

  if (name === 'start') {
    match.phase = 'menu';
    return;
  }

  match.phase = 'fight';
  match.roundNumber = 1;
  if (name === 'play') {
    // Tusuk Kilat caught at the instant it lands: spear extended,
    // Bara reeling, sparks at the point of contact.
    laras.x = 372;
    bara.x = 512;
    bara.facing = -1;
    poseAttack(laras, 'light', laras.def.moves.light.startup + 1);
    bara.state = 'hit';
    bara.stateT = 2;
    bara.stateDur = 12;
    bara.flashT = 4;
    bara.health = 74;
    bara.ghostHealth = 88;
    laras.health = 88;
    laras.ghostHealth = 88;
    match.timerFrames = 47 * 60;
    spawnSparks(500, 452 - 78, 'hit', 10);
    match.freezeT = 2;
    return;
  }
  if (name === 'block') {
    // Gebug Bumi at full fall, met by Laras's guard: the block arc and
    // its blue sparks are the game's own block rendering.
    bara.x = 566;
    laras.x = 436;
    bara.facing = -1;
    poseAttack(bara, 'heavy', bara.def.moves.heavy.startup + 1);
    laras.blockingNow = true;
    laras.state = 'blockstun';
    laras.stateT = 1;
    laras.stateDur = 9;
    laras.health = 95;
    laras.ghostHealth = 97;
    bara.health = 81;
    bara.ghostHealth = 81;
    match.timerFrames = 23 * 60;
    spawnSparks(474, 452 - 62, 'block', 9);
    return;
  }
  if (name === 'end') {
    // The last exchange is over: Bara down, Laras standing in the win
    // pose, the match banner up.
    laras.x = 392;
    bara.x = 560;
    bara.health = 0;
    bara.ghostHealth = 0;
    bara.state = 'ko';
    bara.stateT = 30;
    laras.health = 38;
    laras.ghostHealth = 52;
    laras.state = 'win';
    laras.roundsWon = 2;
    match.phase = 'matchEnd';
    match.winner = laras;
    match.timerFrames = 31 * 60;
    return;
  }
  match.phase = 'menu';
}
