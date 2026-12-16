// =============================================================
// Dead Center: a top-down zombie shooter
//
// Units: distances are pixels, times are seconds and speeds are
// pixels per second. Directions are stored as { x, y } with a
// length of 1 (a "unit vector").
// =============================================================

// =============================================================
// Page elements
// =============================================================

const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const arenaElement = document.getElementById("arena");
const decorElement = document.getElementById("decor");
const treesElement = document.getElementById("trees");
const bannerElement = document.getElementById("banner");

// The names here match the values of mode below
const screens = {
  start: document.getElementById("startScreen"),
  won: document.getElementById("winScreen"),
  lost: document.getElementById("loseScreen"),
  paused: document.getElementById("pauseScreen"),
};

// =============================================================
// Settings
// =============================================================

const maxDeltaTime = 0.05; // longest time step allowed for one frame

// The game is worked out on an 800 x 600 arena, then everything on screen
// (arena, sprites, HUD and menus) is drawn up to gameScale times bigger.
// 1 is the original size and 1.25 is 25% bigger. If the window is too
// small, the game shrinks to fit instead (see fitToWindow).
const gameScale = 1.25;
const windowMargin = 16; // space left around the game when it shrinks to fit
const arenaWidth = 800;
const arenaHeight = 600;

// Player
const playerSpeed = 170;
const playerRadius = 12;
const playerMaxHealth = 3;
const invulnerableTime = 1; // safe time after being hit

// Gun
const magSize = 8;
const maxReserve = 56;
const fireDelay = 0.28; // time between shots
const rapidFireDelay = 0.09; // same, but with the Rapid Fire power-up
const reloadTime = 1.1;
const bulletSpeed = 620;
const bulletRadius = 3;

// Zombies
const zombieRadius = 12;
// Zombie speeds are fractions of playerSpeed, so 0.9 means 90% of the
// player's speed. They start a little slower and close the gap each wave,
// but never catch up, so running away always works if you keep moving.
const zombieStartSpeed = 0.84; // on wave 1
const zombieSpeedPerWave = 0.01; // added each wave, reaching 0.92 on wave 9
const zombieSpeedVariety = 0.03; // each zombie is up to this much faster or slower
const zombieMaxSpeed = 0.95; // no zombie is ever faster than this
const zombieDamage = 1;
const spawnOffset = 22; // how far outside the arena they appear
const minSpawnDistance = 130; // never spawn closer to the player than this

// Waves
const totalWaves = 10; // the last wave is the boss fight
const baseZombieCount = 4; // zombies = baseZombieCount + zombieCountPerWave * wave
const zombieCountPerWave = 3;
const baseSpawnDelay = 1.5; // delay = baseSpawnDelay - spawnDelayPerWave * wave
const spawnDelayPerWave = 0.12;
const minSpawnDelay = 0.35;
const breakTime = 3; // rest between waves

// Power-ups
// Drop chance starts low after each drop and rises with every kill that
// doesn't drop anything, so long dry spells and big clumps are both rare.
// Works out to about 18 drops in a full run.
const baseDropChance = 0.035; // chance on the first kill after a drop
const dropChancePerKill = 0.014; // added for each kill without a drop
const maxDropChance = 0.3;
// How likely each type is compared to the others. chooseDropType also
// adjusts these based on what the player needs right now.
const dropWeights = { maxAmmo: 3, health: 2, rapid: 2, piercing: 2 };
const pickupRadius = 12;
const pickupLifetime = 12;
const pickupBlinkTime = 3; // pickups blink during their last few seconds
const powerupDuration = 10; // Rapid Fire and Piercing Rounds
// If you run completely out of bullets, a Max Ammo appears after this many
// seconds so a run can never get stuck. Set to Infinity to turn it off.
const emergencyAmmoDelay = 5;

// Boss
const bossHealth = 15;
const bossRadius = 30;
const bossDamage = 2;
const bossChaseSpeed = 62;
const bossChargeSpeed = 430;
const chaseTime = 2.6;
const windupTime = 0.9;
const stunTime = 3.5;
const recoverTime = 0.9;
const weakSpotRadius = 13;
const weakSpotOffset = 25; // distance from the boss's center to the weak spot
const minionMax = 4; // regular zombies alive during the fight
const minionDelay = 3;
const minionSpeed = 0.88; // fraction of playerSpeed, like the zombie speeds above

// Trees
const treeRadius = 20;

// Keep trees out of the center, and leave about 100px between trees (and
// 80px from the walls) so the Brute can fit through the gaps
const treePositions = [
  { x: 140, y: 120 }, { x: 300, y: 145 }, { x: 540, y: 130 }, { x: 680, y: 210 },
  { x: 120, y: 330 }, { x: 250, y: 470 }, { x: 490, y: 480 }, { x: 670, y: 430 },
];

// =============================================================
// Sprites and power-up types
// =============================================================

// Each letter in a grid is one pixel. The palette says what color it is,
// and "." means transparent. All sprites face right and are flipped to
// face left.
//
// To use an image file instead, set image, for example:
//   image: loadImage("player.png"),
// It is drawn at the same size as the grid version (grid size x scale).
const sprites = {
  player: {
    image: null,
    scale: 4,
    palette: { H: "#2b3a67", S: "#f0c08a", K: "#1b1b1e", B: "#3d8bd4", D: "#2a6aa8", P: "#4a4e57" },
    grid: [
      "..HHHH..",
      ".HHHHHHH",
      ".HSSKSK.",
      ".SSSSSS.",
      "..BBBB..",
      ".SBBBDS.",
      "..PPPP..",
      "..K..K..",
    ],
  },
  zombie: {
    image: null,
    scale: 4,
    palette: { G: "#a3c585", D: "#66874f", R: "#d62828", T: "#6d4c5b", U: "#523845", K: "#2e2430" },
    grid: [
      "..GGGG..",
      ".DGGGGG.",
      ".DGRGRG.",
      ".DGGKKG.",
      "..TTTGGG",
      "..UTTT..",
      "..UTTGGG",
      "..K..K..",
    ],
  },
  boss: {
    image: null,
    scale: 6,
    palette: { A: "#7d8597", L: "#aab2c4", D: "#4a5061", G: "#7a9c5c", R: "#ff2e2e", W: "#f0e6d2", T: "#4b3a35", K: "#221c1c" },
    grid: [
      "....LLLL....",
      "...LAAAAA...",
      "...AGRGRA...",
      "...GGGGGG...",
      ".LLAGWWGALL.",
      "LAAAADDAAAAA",
      "AADLAAAAADAA",
      "GG.AAAAAA.GG",
      "GG.ADAADA.GG",
      "GG.TTTTTT.GG",
      "...TT..TT...",
      "..KKK..KKK..",
    ],
  },
};

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image;
}

// True once an image has finished loading without errors
function isLoaded(image) {
  return image.complete && image.naturalWidth > 0;
}

// The four power-ups. letter is what is drawn on the pickup.
const powerupTypes = {
  maxAmmo: { name: "MAX AMMO", letter: "A", color: "#ffd166" },
  health: { name: "HEALTH PACK", letter: "+", color: "#ff7b7b" },
  rapid: { name: "RAPID FIRE", letter: "R", color: "#ff9f1c" },
  piercing: { name: "PIERCING ROUNDS", letter: "P", color: "#6fd6ff" },
};

// =============================================================
// Game objects and state
// =============================================================

// "start", "playing", "paused", "won" or "lost"
let mode = "start";
let modeTime = 0; // seconds spent in the current mode

// These are all reset by startGame
let player = createPlayer();
let zombies = [];
let bullets = [];
let pickups = [];
let particles = [];
let trees = [];
let boss = null; // null while there is no boss
let kills = 0;
let emergencyAmmoTimer = 0;
let killsSinceDrop = 0;
let lastDropType = null; // the same type never drops twice in a row

let wave = {
  number: 1,
  zombiesToSpawn: 0, // how many still have to appear this wave
  spawnTimer: 0,
  breakTimer: 0, // above 0 while resting between waves
};

let shake = { time: 0, strength: 0 };

// How much bigger the game is drawn right now: gameScale, or smaller if
// the window can't fit that. Set by fitToWindow.
let screenScale = gameScale;

const heldKeys = new Set(); // lowercase names of the keys currently held down
const mouse = { pageX: 0, pageY: 0, down: false }; // position in the browser window

// Builds a fresh player in the middle of the arena
function createPlayer() {
  return {
    x: arenaWidth / 2,
    y: arenaHeight / 2,
    radius: playerRadius,
    health: playerMaxHealth,
    aim: { x: 1, y: 0 }, // direction the gun points
    invulnerableTimer: 0,
    mag: magSize,
    reserve: maxReserve,
    fireTimer: 0, // can shoot when this reaches 0
    reloadTimer: 0, // above 0 while reloading
    flashTimer: 0, // muzzle flash
    rapidTimer: 0, // Rapid Fire time left
    piercingTimer: 0, // Piercing Rounds time left
  };
}

// =============================================================
// Helpers
// =============================================================

// Random number between min and max
function random(min, max) {
  return min + Math.random() * (max - min);
}

// Keeps value between min and max
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// True if two circles overlap. Everything in the game collides as a circle.
function circlesTouch(a, b) {
  return distance(a, b) < a.radius + b.radius;
}

// Unit vector pointing from a to b. If they are at the same spot there is
// no direction, so { 0, 0 } is returned instead of dividing by zero.
function directionTo(a, b) {
  const length = distance(a, b);
  if (length === 0) {
    return { x: 0, y: 0 };
  }
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

// Dot product: above 0 when two directions point roughly the same way
function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

// Moves a circle that overlaps a tree back out to the tree's edge
function pushOutOfTrees(thing) {
  for (const tree of trees) {
    const minDistance = tree.radius + thing.radius;
    if (distance(tree, thing) >= minDistance) {
      continue;
    }

    let away = directionTo(tree, thing);
    if (away.x === 0 && away.y === 0) {
      away = { x: 0, y: 1 };
    }
    thing.x = tree.x + away.x * minDistance;
    thing.y = tree.y + away.y * minDistance;
  }
}

function keepInsideArena(thing) {
  thing.x = clamp(thing.x, thing.radius, arenaWidth - thing.radius);
  thing.y = clamp(thing.y, thing.radius, arenaHeight - thing.radius);
}

// Walks toward a target, sliding around trees. Used by zombies and the boss.
function walkToward(walker, target, speed, dt) {
  let direction = directionTo(walker, target);

  for (const tree of trees) {
    const touching = distance(walker, tree) < walker.radius + tree.radius + 2;
    const toTree = directionTo(walker, tree);
    if (!touching || dot(direction, toTree) <= 0) {
      continue;
    }

    // Walking into this tree, so turn 90 degrees and go around it,
    // picking whichever side is closer to where the walker wanted to go
    const sideways = { x: -toTree.y, y: toTree.x };
    const side = dot(direction, sideways) >= 0 ? 1 : -1;
    direction = { x: sideways.x * side, y: sideways.y * side };
  }

  walker.x += direction.x * speed * dt;
  walker.y += direction.y * speed * dt;
  pushOutOfTrees(walker);
}

// =============================================================
// Map
// =============================================================

// Each tree is two things: a <div> you can see, and an object in the
// trees array that the game uses for collisions
function buildTrees() {
  treesElement.innerHTML = "";
  trees = [];

  for (const position of treePositions) {
    const element = document.createElement("div");
    element.className = "tree";
    element.style.left = position.x + "px";
    element.style.top = position.y + "px";
    treesElement.appendChild(element);

    trees.push({ x: position.x, y: position.y, radius: treeRadius, element: element });
  }
}

// Grass tufts and rocks are only for looks, so nothing needs to track them
function buildDecorations() {
  for (let i = 0; i < 55; i++) {
    const element = document.createElement("div");
    element.className = i < 42 ? "tuft" : "rock";
    // Snapping to multiples of 4 keeps them on the pixel grid
    element.style.left = Math.round(random(10, arenaWidth - 22) / 4) * 4 + "px";
    element.style.top = Math.round(random(10, arenaHeight - 18) / 4) * 4 + "px";
    decorElement.appendChild(element);
  }
}

// Removes a tree's collisions and lets CSS play the falling animation
function smashTree(tree) {
  trees = trees.filter((other) => other !== tree);
  tree.element.classList.add("smashed");
  tree.element.addEventListener("animationend", function () {
    tree.element.remove();
  });

  spawnParticles(tree.x, tree.y, 26, ["#5fae45", "#36792d", "#25591f"], 220);
  spawnParticles(tree.x, tree.y, 12, ["#6b4226", "#4e2f1a"], 160);
  shakeScreen(0.4, 9);
}

// =============================================================
// Player
// =============================================================

// Moves, aims, reloads and shoots for one frame
function updatePlayer(dt) {
  // Count every timer down toward 0
  player.invulnerableTimer = Math.max(0, player.invulnerableTimer - dt);
  player.fireTimer = Math.max(0, player.fireTimer - dt);
  player.flashTimer = Math.max(0, player.flashTimer - dt);
  player.rapidTimer = Math.max(0, player.rapidTimer - dt);
  player.piercingTimer = Math.max(0, player.piercingTimer - dt);

  // Movement
  let moveX = 0;
  let moveY = 0;
  if (heldKeys.has("a")) {
    moveX--;
  }
  if (heldKeys.has("d")) {
    moveX++;
  }
  if (heldKeys.has("w")) {
    moveY--;
  }
  if (heldKeys.has("s")) {
    moveY++;
  }

  const length = Math.hypot(moveX, moveY);
  if (length > 0) {
    // Dividing by the length stops diagonal movement from being faster
    player.x += (moveX / length) * playerSpeed * dt;
    player.y += (moveY / length) * playerSpeed * dt;
  }
  pushOutOfTrees(player);
  keepInsideArena(player);

  // Aiming
  const aim = directionTo(player, getMouseOnCanvas());
  if (aim.x !== 0 || aim.y !== 0) {
    player.aim = aim;
  }

  // Reloading
  if (player.reloadTimer > 0) {
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      finishReload();
    }
  }
  if (player.mag === 0) {
    startReload();
  }

  // Shooting
  if (mouse.down) {
    tryToShoot();
  }
}

// Fires a bullet if the gun is ready. Rapid Fire never needs ammo.
function tryToShoot() {
  const rapid = player.rapidTimer > 0;
  const hasAmmo = player.mag > 0 && player.reloadTimer <= 0;

  if (player.fireTimer > 0) {
    return;
  }
  if (!rapid && !hasAmmo) {
    return;
  }

  if (!rapid) {
    player.mag--;
  }
  player.fireTimer = rapid ? rapidFireDelay : fireDelay;
  player.flashTimer = 0.05;

  // Bullets start at the player's center (not the end of the gun) so they
  // can't skip over a zombie that is right on top of the player
  bullets.push({
    x: player.x,
    y: player.y,
    radius: bulletRadius,
    direction: { x: player.aim.x, y: player.aim.y },
    piercing: player.piercingTimer > 0,
    dead: false,
  });
}

// Starts a reload unless one is running, the mag is full or there is
// nothing left to load
function startReload() {
  if (player.reloadTimer > 0 || player.mag === magSize || player.reserve === 0) {
    return;
  }
  player.reloadTimer = reloadTime;
}

// Moves bullets from the reserve into the mag
function finishReload() {
  const amount = Math.min(magSize - player.mag, player.reserve);
  player.mag += amount;
  player.reserve -= amount;
  player.reloadTimer = 0;
}

// Takes health away unless the player is still safe from the last hit
function hurtPlayer(damage) {
  if (player.invulnerableTimer > 0) {
    return;
  }

  player.health = Math.max(0, player.health - damage);
  player.invulnerableTimer = invulnerableTime;
  spawnParticles(player.x, player.y, 12, ["#e5383b", "#8d1b1d"], 150);
  shakeScreen(0.25, 6);

  if (player.health === 0) {
    endGame("lost");
  }
}

// =============================================================
// Bullets
// =============================================================

// Moves every bullet and removes the ones that hit something
function updateBullets(dt) {
  for (const bullet of bullets) {
    // A fast bullet could jump right over a zombie in one frame, so it is
    // moved in several small steps with a hit check after every step
    const travel = bulletSpeed * dt;
    const steps = Math.ceil(travel / 5);
    for (let i = 0; i < steps && !bullet.dead; i++) {
      bullet.x += bullet.direction.x * (travel / steps);
      bullet.y += bullet.direction.y * (travel / steps);
      checkBulletHits(bullet);
    }

    // That bullet just won the game
    if (mode !== "playing") {
      break;
    }
  }
  bullets = bullets.filter((bullet) => !bullet.dead);
}

function checkBulletHits(bullet) {
  // Left the arena
  if (bullet.x < 0 || bullet.x > arenaWidth || bullet.y < 0 || bullet.y > arenaHeight) {
    bullet.dead = true;
    return;
  }

  // Trees stop normal bullets. Piercing rounds go straight through.
  for (const tree of trees) {
    if (!bullet.piercing && circlesTouch(bullet, tree)) {
      bullet.dead = true;
      spawnParticles(bullet.x, bullet.y, 4, ["#36792d", "#6b4226"], 90);
      return;
    }
  }

  if (boss) {
    // The weak spot is checked before the body. It sticks out of the
    // boss's back, so only shots from behind reach it without hitting armor.
    if (boss.state === "stunned" && circlesTouch(bullet, getWeakSpot())) {
      bullet.dead = true;
      hurtBoss(bullet);
      return;
    }
    // Bounced off the armor: just a spark
    if (circlesTouch(bullet, boss)) {
      bullet.dead = true;
      spawnParticles(bullet.x, bullet.y, 5, ["#fff3b0", "#ffd166", "#ffffff"], 180);
      return;
    }
  }

  for (const zombie of zombies) {
    if (!zombie.dead && circlesTouch(bullet, zombie)) {
      killZombie(zombie);
      if (!bullet.piercing) {
        bullet.dead = true;
        return;
      }
    }
  }
}

// =============================================================
// Zombies and waves
// =============================================================

function startWave(number) {
  wave.number = number;
  wave.breakTimer = 0;

  if (number === totalWaves) {
    wave.zombiesToSpawn = 0;
    wave.spawnTimer = minionDelay;
    spawnBoss();
  } else {
    wave.zombiesToSpawn = baseZombieCount + zombieCountPerWave * number;
    wave.spawnTimer = 1; // short pause so the banner can be read
  }
  showBanner("WAVE " + number);
}

// Spawns zombies, then rests and starts the next wave once they are gone
function updateWave(dt) {
  // Boss wave: keep a few zombies coming until the boss is dead
  if (boss) {
    wave.spawnTimer -= dt;
    if (wave.spawnTimer <= 0 && zombies.length < minionMax) {
      spawnZombie(minionSpeed);
      wave.spawnTimer = minionDelay;
    }
    return;
  }

  // Resting between waves
  if (wave.breakTimer > 0) {
    wave.breakTimer -= dt;
    if (wave.breakTimer <= 0) {
      startWave(wave.number + 1);
    }
    return;
  }

  // Normal wave: spawn zombies one at a time
  if (wave.zombiesToSpawn > 0) {
    wave.spawnTimer -= dt;
    if (wave.spawnTimer <= 0) {
      spawnZombie(zombieStartSpeed + zombieSpeedPerWave * (wave.number - 1));
      wave.zombiesToSpawn--;
      wave.spawnTimer = Math.max(minSpawnDelay, baseSpawnDelay - spawnDelayPerWave * wave.number);
    }
  } else if (zombies.length === 0) {
    wave.breakTimer = breakTime; // wave cleared
  }
}

// Adds a zombie just outside the arena, a fair distance from the player.
// speed is a fraction of playerSpeed, such as 0.9 for 90%.
function spawnZombie(speed) {
  // The player can only be near one or two edges, so this finds a good
  // spot very quickly
  let spot;
  do {
    spot = randomEdgePosition();
  } while (distance(spot, player) < minSpawnDistance);

  // A little variety, but never fast enough to catch a moving player
  const variety = random(-zombieSpeedVariety, zombieSpeedVariety);
  const zombieSpeedFraction = Math.min(speed + variety, zombieMaxSpeed);

  zombies.push({
    x: spot.x,
    y: spot.y,
    radius: zombieRadius,
    speed: playerSpeed * zombieSpeedFraction,
    dead: false,
  });
}

// A random point just outside one of the four edges
function randomEdgePosition() {
  const edge = Math.floor(Math.random() * 4);
  if (edge === 0) {
    return { x: random(0, arenaWidth), y: -spawnOffset }; // top
  }
  if (edge === 1) {
    return { x: arenaWidth + spawnOffset, y: random(0, arenaHeight) }; // right
  }
  if (edge === 2) {
    return { x: random(0, arenaWidth), y: arenaHeight + spawnOffset }; // bottom
  }
  return { x: -spawnOffset, y: random(0, arenaHeight) }; // left
}

function updateZombies(dt) {
  for (const zombie of zombies) {
    walkToward(zombie, player, zombie.speed, dt);
  }

  // Compare every pair once and push apart the ones that overlap
  for (let i = 0; i < zombies.length; i++) {
    for (let j = i + 1; j < zombies.length; j++) {
      pushApart(zombies[i], zombies[j]);
    }
  }

  for (const zombie of zombies) {
    if (boss) {
      pushZombieOffBoss(zombie);
    }
    pushOutOfTrees(zombie);
    if (circlesTouch(zombie, player)) {
      hurtPlayer(zombieDamage);
    }
    if (mode !== "playing") {
      return;
    }
  }
}

// Pushes two overlapping zombies away from each other
function pushApart(a, b) {
  const overlap = a.radius + b.radius - distance(a, b);
  if (overlap <= 0) {
    return;
  }

  let direction = directionTo(a, b);
  if (direction.x === 0 && direction.y === 0) {
    direction = { x: 1, y: 0 };
  }

  // Each one moves only part of the way, which looks soft instead of jittery
  const push = overlap * 0.25;
  a.x -= direction.x * push;
  a.y -= direction.y * push;
  b.x += direction.x * push;
  b.y += direction.y * push;
}

// The Brute is heavy, so only the zombie moves
function pushZombieOffBoss(zombie) {
  const overlap = zombie.radius + boss.radius - distance(zombie, boss);
  if (overlap <= 0) {
    return;
  }
  const away = directionTo(boss, zombie);
  zombie.x += away.x * overlap;
  zombie.y += away.y * overlap;
}

// Only marks the zombie as dead. Removing items from an array while a loop
// is going through it causes bugs, so update removes them afterwards.
function killZombie(zombie) {
  zombie.dead = true;
  kills++;
  spawnParticles(zombie.x, zombie.y, 12, ["#8fb573", "#66874f", "#8d1b1d"], 140);

  const dropChance = Math.min(baseDropChance + dropChancePerKill * killsSinceDrop, maxDropChance);
  if (Math.random() < dropChance) {
    killsSinceDrop = 0;
    spawnPickup(chooseDropType(), zombie.x, zombie.y);
  } else {
    killsSinceDrop++;
  }
}

// Picks a random power-up type, weighted toward what the player needs:
// - Max Ammo gets likelier as ammo runs low, and never drops above 75% ammo
// - Health never drops at full health, and is twice as likely on the last heart
// - The type that dropped last time can't drop again
function chooseDropType() {
  const ammoLeft = (player.mag + player.reserve) / (magSize + maxReserve);

  const weights = {
    maxAmmo: ammoLeft > 0.75 ? 0 : dropWeights.maxAmmo * (1.5 - ammoLeft),
    health: dropWeights.health,
    rapid: dropWeights.rapid,
    piercing: dropWeights.piercing,
  };
  if (player.health === playerMaxHealth) {
    weights.health = 0;
  } else if (player.health === 1) {
    weights.health *= 2;
  }
  if (lastDropType) {
    weights[lastDropType] = 0;
  }

  // Pick a random point along all the weights added together, then find
  // which type's share that point landed in
  let total = 0;
  for (const type in weights) {
    total += weights[type];
  }
  let roll = Math.random() * total;
  for (const type in weights) {
    roll -= weights[type];
    if (roll < 0) {
      lastDropType = type;
      return type;
    }
  }

  // Only reached through rounding, so fall back to a type that is always allowed
  lastDropType = "piercing";
  return "piercing";
}

// =============================================================
// Power-ups
// =============================================================

function spawnPickup(type, x, y) {
  const pickup = {
    type: type,
    x: x,
    y: y,
    radius: pickupRadius,
    timeLeft: pickupLifetime,
  };
  // Make sure it lands somewhere the player can reach and see
  pushOutOfTrees(pickup);
  keepInsideArena(pickup);
  pickups.push(pickup);
}

// Counts pickups down, collects any the player touches and removes the
// ones that have run out
function updatePickups(dt) {
  for (const pickup of pickups) {
    pickup.timeLeft -= dt;
    if (pickup.timeLeft > 0 && circlesTouch(pickup, player)) {
      collectPickup(pickup.type);
      pickup.timeLeft = 0;
    }
  }
  pickups = pickups.filter((pickup) => pickup.timeLeft > 0);
  updateEmergencyAmmo(dt);
}

function collectPickup(type) {
  if (type === "maxAmmo") {
    player.mag = magSize;
    player.reserve = maxReserve;
    player.reloadTimer = 0;
  } else if (type === "health") {
    player.health = Math.min(playerMaxHealth, player.health + 1);
  } else if (type === "rapid") {
    player.rapidTimer = powerupDuration;
  } else if (type === "piercing") {
    player.piercingTimer = powerupDuration;
  }
  showBanner(powerupTypes[type].name, powerupTypes[type].color);
}

// With no bullets you can't kill zombies, and with no kills nothing drops.
// This breaks that dead end by placing a Max Ammo on the map.
function updateEmergencyAmmo(dt) {
  const outOfAmmo = player.mag + player.reserve === 0 && player.rapidTimer <= 0;
  const ammoOnMap = pickups.some((pickup) => pickup.type === "maxAmmo");
  if (!outOfAmmo || ammoOnMap) {
    emergencyAmmoTimer = 0;
    return;
  }

  emergencyAmmoTimer += dt;
  if (emergencyAmmoTimer >= emergencyAmmoDelay) {
    emergencyAmmoTimer = 0;
    spawnPickup("maxAmmo", random(80, arenaWidth - 80), random(80, arenaHeight - 80));
  }
}

// =============================================================
// Boss: the Brute
// =============================================================

// The boss is a state machine: it is always in exactly one state, and each
// state decides what to do and which state comes next.
//
//   enter -> chase -> windup -> charge --hit a tree--> stunned -> recover -> chase
//                                      \--hit a wall-------------> recover -> chase
//
// If no trees are left, hitting a wall stuns it too.

function spawnBoss() {
  boss = {
    x: arenaWidth / 2,
    y: -40, // just above the arena
    radius: bossRadius,
    health: bossHealth,
    state: "enter",
    stateTime: 0, // seconds spent in this state
    chargeDirection: { x: 0, y: 1 },
    facingLeft: false,
    hitFlash: 0,
  };
}

function setBossState(state) {
  boss.state = state;
  boss.stateTime = 0;
}

// Runs the boss's current state for one frame
function updateBoss(dt) {
  if (!boss) {
    return;
  }
  boss.stateTime += dt;
  boss.hitFlash = Math.max(0, boss.hitFlash - dt);

  if (boss.state === "enter") {
    // Walk onto the map from the top
    boss.y += bossChaseSpeed * dt;
    if (boss.y >= boss.radius + 10) {
      setBossState("chase");
    }
  } else if (boss.state === "chase") {
    boss.facingLeft = player.x < boss.x;
    walkToward(boss, player, bossChaseSpeed, dt);
    keepInsideArena(boss);
    if (boss.stateTime >= chaseTime) {
      setBossState("windup");
      shakeScreen(0.3, 3); // the roar
    }
  } else if (boss.state === "windup") {
    // Stand still and glow red: this is the warning
    boss.facingLeft = player.x < boss.x;
    if (boss.stateTime >= windupTime) {
      // Lock on to where the player is right now
      const direction = directionTo(boss, player);
      if (direction.x !== 0 || direction.y !== 0) {
        boss.chargeDirection = direction;
      }
      setBossState("charge");
    }
  } else if (boss.state === "charge") {
    updateBossCharge(dt);
  } else if (boss.state === "stunned") {
    if (boss.stateTime >= stunTime) {
      setBossState("recover");
    }
  } else if (boss.state === "recover") {
    if (boss.stateTime >= recoverTime) {
      setBossState("chase");
    }
  }

  if (circlesTouch(boss, player)) {
    hurtPlayer(bossDamage);
  }
}

// Moves the charging boss and stops it at a tree or wall
function updateBossCharge(dt) {
  // Small steps again, for the same reason as the bullets
  const travel = bossChargeSpeed * dt;
  const steps = Math.ceil(travel / 5);

  for (let i = 0; i < steps; i++) {
    boss.x += boss.chargeDirection.x * (travel / steps);
    boss.y += boss.chargeDirection.y * (travel / steps);

    // The dot check ignores a tree the boss is moving away from
    const hitTree = trees.find(
      (tree) => circlesTouch(boss, tree) && dot(boss.chargeDirection, directionTo(boss, tree)) > 0,
    );
    if (hitTree) {
      smashTree(hitTree);
      setBossState("stunned");
      return;
    }

    if (bossHitWall()) {
      shakeScreen(0.2, 5);
      setBossState(trees.length === 0 ? "stunned" : "recover");
      return;
    }
  }

  spawnParticles(boss.x, boss.y + 28, 1, ["#94703f", "#7a5a32"], 60); // dust
}

// Keeps the boss in the arena, and returns true if it ran into a wall.
// Just scraping along a wall doesn't count, or hugging a wall would be a
// free way to stop every charge.
function bossHitWall() {
  const oldX = boss.x;
  const oldY = boss.y;
  keepInsideArena(boss);
  const hitSide = boss.x !== oldX && Math.abs(boss.chargeDirection.x) > 0.4;
  const hitTopOrBottom = boss.y !== oldY && Math.abs(boss.chargeDirection.y) > 0.4;
  return hitSide || hitTopOrBottom;
}

// The weak spot is on the boss's back: the opposite side from its charge
function getWeakSpot() {
  return {
    x: boss.x - boss.chargeDirection.x * weakSpotOffset,
    y: boss.y - boss.chargeDirection.y * weakSpotOffset,
    radius: weakSpotRadius,
  };
}

// Takes one health from the boss and wins the game when it reaches 0
function hurtBoss(bullet) {
  boss.health--;
  boss.hitFlash = 0.08;
  spawnParticles(bullet.x, bullet.y, 8, ["#ffea00", "#ff5c5c", "#8d1b1d"], 160);

  if (boss.health <= 0) {
    kills++;
    spawnParticles(boss.x, boss.y, 60, ["#7d8597", "#7a9c5c", "#8d1b1d"], 260);
    shakeScreen(0.6, 10);
    boss = null;
    endGame("won");
  }
}

// =============================================================
// Effects
// =============================================================

// Throws out little squares in random directions from (x, y)
function spawnParticles(x, y, count, colors, speed) {
  for (let i = 0; i < count; i++) {
    const angle = random(0, Math.PI * 2);
    const velocity = random(speed * 0.3, speed);
    const life = random(0.25, 0.6);

    particles.push({
      x: x,
      y: y,
      velocityX: Math.cos(angle) * velocity,
      velocityY: Math.sin(angle) * velocity,
      life: life,
      maxLife: life,
      size: Math.random() < 0.5 ? 4 : 6,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

// Moves particles and shakes the screen. Runs in every mode, so explosions
// finish behind the win and lose screens.
function updateEffects(dt) {
  for (const particle of particles) {
    particle.x += particle.velocityX * dt;
    particle.y += particle.velocityY * dt;
    particle.life -= dt;
  }
  particles = particles.filter((particle) => particle.life > 0);

  shake.time = Math.max(0, shake.time - dt);
  if (shake.time > 0) {
    const x = random(-shake.strength, shake.strength);
    const y = random(-shake.strength, shake.strength);
    arenaElement.style.transform = "translate(" + x + "px, " + y + "px)";
  } else {
    arenaElement.style.transform = "none";
  }
}

function shakeScreen(time, strength) {
  shake.time = time;
  shake.strength = strength;
}

// Shows big text in the middle of the arena, such as "WAVE 3"
function showBanner(text, color = "#f0e6d2") {
  bannerElement.textContent = text;
  bannerElement.style.color = color;
  // Trick to replay a CSS animation: remove the class, make the browser
  // notice by reading offsetWidth, then add the class again
  bannerElement.classList.remove("show");
  void bannerElement.offsetWidth;
  bannerElement.classList.add("show");
}

// =============================================================
// Starting and ending a game
// =============================================================

// Switches mode and shows the screen that matches it.
// "playing" has no screen, so all of them hide.
function setMode(newMode) {
  mode = newMode;
  modeTime = 0;
  releaseAllInput();
  for (const name in screens) {
    screens[name].classList.toggle("hidden", name !== newMode);
  }
}

// Clears everything from the last game and puts the trees back
function resetGame() {
  player = createPlayer();
  zombies = [];
  bullets = [];
  pickups = [];
  particles = [];
  boss = null;
  kills = 0;
  emergencyAmmoTimer = 0;
  killsSinceDrop = 0;
  lastDropType = null;
  wave.number = 1;
  buildTrees();
}

function startGame() {
  resetGame();
  setMode("playing");
  startWave(1);
}

// Empties the arena and goes back to the start screen
function showMainMenu() {
  resetGame();
  setMode("start");
}

// Esc and P: pauses a game in progress, or resumes a paused one
function togglePause() {
  if (mode === "playing") {
    setMode("paused");
  } else if (mode === "paused") {
    setMode("playing");
  }
}

// True once the win or lose screen has been up for a moment. Without this,
// someone still clicking to shoot when the game ended could hit a button
// by accident and skip straight past the screen.
function endScreenReady() {
  return modeTime > 0.8;
}

// Draws a sprite into each small canvas.portrait on the menus.
// data-sprite on the canvas names which sprite to draw.
function drawPortraits() {
  for (const portrait of document.querySelectorAll(".portrait")) {
    const sprite = sprites[portrait.dataset.sprite];
    const rows = sprite.grid.length;
    const columns = sprite.grid[0].length;
    const size = getCellSize(sprite);
    portrait.width = columns * size;
    portrait.height = rows * size;
    // The page zoom makes this screenScale times bigger again, so divide it
    // back out to show one canvas pixel per screen pixel
    portrait.style.width = portrait.width / screenScale + "px";
    portrait.style.height = portrait.height / screenScale + "px";

    const portraitCtx = portrait.getContext("2d");
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const letter = sprite.grid[row][column];
        if (letter === ".") {
          continue;
        }
        portraitCtx.fillStyle = sprite.palette[letter];
        portraitCtx.fillRect(column * size, row * size, size, size);
      }
    }
  }
}

// Fills in the end screen text and shows it. result is "won" or "lost".
function endGame(result) {
  document.getElementById("loseWave").textContent =
    "You made it to wave " + wave.number + " of " + totalWaves + ".";
  for (const element of document.querySelectorAll(".killCount")) {
    element.textContent = "Zombies killed: " + kills;
  }
  bannerElement.classList.remove("show");
  setMode(result);
}

// =============================================================
// Update
// =============================================================

// Moves the whole game forward by dt seconds. mode is checked after each
// part, because the game may have just been won or lost.
function update(dt) {
  // Paused: nothing moves, not even particles or screen shake
  if (mode === "paused") {
    return;
  }

  modeTime += dt;
  updateEffects(dt);
  if (mode !== "playing") {
    return;
  }

  updatePlayer(dt);
  updateBullets(dt);
  zombies = zombies.filter((zombie) => !zombie.dead);
  if (mode !== "playing") {
    return;
  }

  updateZombies(dt);
  if (mode !== "playing") {
    return;
  }

  updateBoss(dt);
  if (mode !== "playing") {
    return;
  }

  updatePickups(dt);
  updateWave(dt);
}

// =============================================================
// Drawing
// =============================================================

// Draws the whole frame. The arena behind the canvas is HTML, so the
// canvas is cleared to transparent first.
function draw() {
  // Everything below is drawn in arena units, and this scales it up to
  // fill the bigger canvas
  ctx.setTransform(canvas.width / arenaWidth, 0, 0, canvas.height / arenaHeight, 0, 0);
  ctx.clearRect(0, 0, arenaWidth, arenaHeight);
  if (mode === "start") {
    return;
  }

  for (const pickup of pickups) {
    drawPickup(pickup);
  }

  // Characters are drawn from top to bottom, so lower (closer) ones
  // overlap the others
  const characters = [{ y: player.y, draw: drawPlayer }];
  for (const zombie of zombies) {
    characters.push({ y: zombie.y, draw: () => drawZombie(zombie) });
  }
  if (boss) {
    characters.push({ y: boss.y, draw: drawBoss });
  }
  characters.sort((a, b) => a.y - b.y);
  for (const character of characters) {
    character.draw();
  }

  for (const bullet of bullets) {
    drawBullet(bullet);
  }
  for (const particle of particles) {
    drawParticle(particle);
  }
}

// Size of one sprite pixel on screen, rounded to whole pixels so every
// block is the same size and the pixel art stays sharp
function getCellSize(sprite) {
  return Math.max(1, Math.round(sprite.scale * screenScale));
}

// Draws a sprite centered on arena position (x, y). If solidColor is given,
// every pixel uses that color instead (used for flashes).
function drawSprite(sprite, x, y, flip = false, solidColor = null) {
  const rows = sprite.grid.length;
  const columns = sprite.grid[0].length;
  const cell = getCellSize(sprite);
  const width = columns * cell;
  const height = rows * cell;

  // Draw in screen pixels instead of arena units, so the blocks line up
  // with the screen's pixels and no thin gaps appear between them
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const left = Math.round(x * screenScale - width / 2);
  const top = Math.round(y * screenScale - height / 2);

  // Image version, once the file has loaded
  if (sprite.image && isLoaded(sprite.image)) {
    ctx.imageSmoothingEnabled = false; // keeps pixel art sharp
    ctx.translate(left + width / 2, top);
    if (flip) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(sprite.image, -width / 2, 0, width, height);
    ctx.restore();
    return;
  }

  // Grid version: one fillRect per letter
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const letter = sprite.grid[row][flip ? columns - 1 - column : column];
      if (letter === ".") {
        continue;
      }
      ctx.fillStyle = solidColor || sprite.palette[letter];
      ctx.fillRect(left + column * cell, top + row * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawShadow(x, y, width) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.fillRect(Math.round(x - width / 2), Math.round(y - 3), width, 6);
}

// Draws the player and their gun. The player blinks after being hit by
// skipping every other tenth of a second.
function drawPlayer() {
  const blinking = player.invulnerableTimer > 0 && mode === "playing";
  if (blinking && Math.floor(player.invulnerableTimer * 10) % 2 === 0) {
    return;
  }

  drawShadow(player.x, player.y + 16, 24);
  drawSprite(sprites.player, player.x, player.y, player.aim.x < 0);

  // The gun is drawn separately so it can rotate to follow the mouse
  ctx.save();
  ctx.translate(player.x, player.y + 5);
  ctx.rotate(Math.atan2(player.aim.y, player.aim.x));
  ctx.fillStyle = "#1b1b1e";
  ctx.fillRect(6, -3, 16, 5);
  if (player.flashTimer > 0) {
    ctx.fillStyle = "#ffe9a0";
    ctx.fillRect(22, -5, 9, 9);
  }
  ctx.restore();
}

function drawZombie(zombie) {
  drawShadow(zombie.x, zombie.y + 16, 24);
  drawSprite(sprites.zombie, zombie.x, zombie.y, player.x < zombie.x);
}

// Draws a bullet with a short line behind it so it is easier to see
function drawBullet(bullet) {
  ctx.strokeStyle = bullet.piercing ? "#6fd6ff" : "#ffe066";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(bullet.x - bullet.direction.x * 10, bullet.y - bullet.direction.y * 10);
  ctx.lineTo(bullet.x, bullet.y);
  ctx.stroke();
}

// Draws a bobbing pickup that blinks when it is about to vanish
function drawPickup(pickup) {
  const aboutToVanish = pickup.timeLeft < pickupBlinkTime;
  if (aboutToVanish && Math.floor(pickup.timeLeft * 6) % 2 === 0) {
    return;
  }

  const info = powerupTypes[pickup.type];
  const x = Math.round(pickup.x);
  const y = Math.round(pickup.y + Math.sin(pickup.timeLeft * 4) * 2);
  ctx.fillStyle = "#15120f";
  ctx.fillRect(x - 13, y - 13, 26, 26);
  ctx.fillStyle = info.color;
  ctx.fillRect(x - 10, y - 10, 20, 20);
  drawText(info.letter, x, y + 1, 18, "#15120f");
}

// Draws text centered on (x, y)
function drawText(text, x, y, size, color) {
  ctx.font = "bold " + size + 'px "Courier New", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Draws a particle that fades out over its life
function drawParticle(particle) {
  ctx.globalAlpha = particle.life / particle.maxLife;
  ctx.fillStyle = particle.color;
  ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  ctx.globalAlpha = 1;
}

function drawBoss() {
  drawShadow(boss.x, boss.y + 36, 60);

  if (boss.state === "windup") {
    drawBossWindup();
    return;
  }

  drawSprite(sprites.boss, boss.x, boss.y, boss.facingLeft, boss.hitFlash > 0 ? "#ffffff" : null);

  if (boss.state === "stunned") {
    drawWeakSpot();
    drawStars();
  }
}

// Draws the boss shaking and glowing red before a charge
function drawBossWindup() {
  // pulse swings between 0 and 1 to make the red glow throb
  const pulse = 0.5 + 0.5 * Math.sin(boss.stateTime * 20);
  const x = boss.x + random(-2, 2); // shaking with rage

  // Red glow behind the boss
  const glow = ctx.createRadialGradient(boss.x, boss.y, 10, boss.x, boss.y, 65);
  glow.addColorStop(0, "rgba(255, 30, 30, " + (0.5 + pulse * 0.4) + ")");
  glow.addColorStop(1, "rgba(255, 30, 30, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(boss.x - 65, boss.y - 65, 130, 130);

  // The boss, then a see-through red copy on top
  drawSprite(sprites.boss, x, boss.y, boss.facingLeft);
  ctx.globalAlpha = pulse * 0.6;
  drawSprite(sprites.boss, x, boss.y, boss.facingLeft, "#ff1e1e");
  ctx.globalAlpha = 1;

  // Near the top wall there is no room above the boss, so the text goes below
  const textY = boss.y < 130 ? boss.y + 54 : boss.y - 50;
  drawText("ROAR!", boss.x + 2, textY + 2, 26, "#15120f");
  drawText("ROAR!", boss.x, textY, 26, "#ffffff");
}

// Draws three circles on top of each other: glow, ring and bright middle
function drawWeakSpot() {
  const spot = getWeakSpot();
  const pulse = 0.5 + 0.5 * Math.sin(boss.stateTime * 12);

  const layers = [
    { radius: spot.radius + 5 + pulse * 5, color: "rgba(255, 234, 0, 0.35)" },
    { radius: spot.radius, color: "#ff7b00" },
    { radius: spot.radius * 0.6, color: "#ffea00" },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, layer.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Draws three stars going around in a flattened circle over the boss's head
function drawStars() {
  ctx.fillStyle = "#fff3b0";
  for (let i = 0; i < 3; i++) {
    const angle = boss.stateTime * 5 + (i * Math.PI * 2) / 3;
    const x = Math.round(boss.x + Math.cos(angle) * 28);
    const y = Math.round(boss.y - 42 + Math.sin(angle) * 7);
    // A plus shape
    ctx.fillRect(x - 2, y - 6, 4, 12);
    ctx.fillRect(x - 6, y - 2, 12, 4);
  }
}

// =============================================================
// HUD
// =============================================================

// Fills in the hearts, wave, ammo, power-up timers and boss bar
function updateHud() {
  let hearts = "";
  for (let i = 0; i < playerMaxHealth; i++) {
    const empty = i < player.health ? "" : " empty";
    hearts += '<span class="heart' + empty + '">&#9829;</span>';
  }
  setHtml(document.getElementById("hearts"), hearts);
  setHtml(document.getElementById("waveText"), "Wave " + wave.number + "/" + totalWaves);

  const reloading = player.reloadTimer > 0;
  const ammo = document.getElementById("ammoText");
  setHtml(ammo, reloading ? "RELOADING" : player.mag + " / " + player.reserve);
  ammo.classList.toggle("reloading", reloading);

  const labels = powerupLabel("rapid", player.rapidTimer) + powerupLabel("piercing", player.piercingTimer);
  setHtml(document.getElementById("powerups"), labels);

  document.getElementById("bossBar").classList.toggle("hidden", !boss);
  if (boss) {
    document.getElementById("bossFill").style.width = (boss.health / bossHealth) * 100 + "%";
  }

  const hint = getBossHint();
  const hintElement = document.getElementById("hint");
  setHtml(hintElement, hint);
  hintElement.classList.toggle("hidden", hint === "");
}

// Returns a tip that explains how to beat the Brute, matching what it is
// doing right now. Returns "" once the player has hit the weak spot, since
// they have figured it out by then.
function getBossHint() {
  if (!boss || boss.health < bossHealth) {
    return "";
  }
  if (boss.state === "stunned") {
    return "It's stunned! Shoot the glowing spot on its back.";
  }
  if (trees.length === 0) {
    return "No trees left! Dodge its charge so it slams into a wall.";
  }
  return "Bullets bounce off its armor. Get a tree between you so its charge smashes into it.";
}

// Returns the HUD label for an active power-up, or "" if it isn't active
function powerupLabel(type, timeLeft) {
  if (timeLeft <= 0) {
    return "";
  }
  const info = powerupTypes[type];
  return (
    '<span class="powerup" style="background-color: ' + info.color + '">' +
    info.name + " " + Math.ceil(timeLeft) + "s</span>"
  );
}

// Only touches the page when something changed. Rebuilding HTML 60 times
// a second for no reason is slow.
function setHtml(element, html) {
  if (element.lastHtml === html) {
    return;
  }
  element.lastHtml = html;
  element.innerHTML = html;
}

// =============================================================
// Input
// =============================================================

// Keys are stored in lowercase so Caps Lock and Shift don't affect controls
document.addEventListener("keydown", function (event) {
  const key = event.key.toLowerCase();
  heldKeys.add(key);

  if (key === "r" && mode === "playing") {
    startReload();
  }

  // event.repeat is true for the automatic repeats while a key is held,
  // so holding the key toggles only once
  if ((key === "escape" || key === "p") && !event.repeat) {
    togglePause();
  }
});

document.addEventListener("keyup", function (event) {
  heldKeys.delete(event.key.toLowerCase());
});

document.addEventListener("mousemove", function (event) {
  mouse.pageX = event.clientX;
  mouse.pageY = event.clientY;
});

// Button 0 is the left button. Clicks on menus should not fire the gun.
document.addEventListener("mousedown", function (event) {
  if (event.button === 0 && mode === "playing") {
    mouse.down = true;
  }
});

document.addEventListener("mouseup", function (event) {
  if (event.button === 0) {
    mouse.down = false;
  }
});

// Keyup events are missed while the window is out of focus, so let go of
// everything to stop the player from moving on their own afterwards.
// A game in progress also pauses, so zombies can't attack while you're away.
window.addEventListener("blur", function () {
  releaseAllInput();
  if (mode === "playing") {
    setMode("paused");
  }
});

// Stop right clicks in the arena from opening the browser menu
arenaElement.addEventListener("contextmenu", function (event) {
  event.preventDefault();
});

// Menu buttons
document.getElementById("startButton").addEventListener("click", startGame);

for (const button of document.querySelectorAll(".playAgainButton")) {
  button.addEventListener("click", function () {
    if (endScreenReady()) {
      startGame();
    }
  });
}

for (const button of document.querySelectorAll(".menuButton")) {
  button.addEventListener("click", function () {
    if (endScreenReady()) {
      showMainMenu();
    }
  });
}

// Pause menu buttons
document.getElementById("resumeButton").addEventListener("click", togglePause);
document.getElementById("restartButton").addEventListener("click", startGame);
document.getElementById("quitButton").addEventListener("click", showMainMenu);

function releaseAllInput() {
  heldKeys.clear();
  mouse.down = false;
}

// Converts the mouse from browser-window coordinates to arena coordinates.
// Dividing by the canvas's size on screen undoes any scaling.
function getMouseOnCanvas() {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (mouse.pageX - rect.left) * (arenaWidth / rect.width),
    y: (mouse.pageY - rect.top) * (arenaHeight / rect.height),
  };
}

// =============================================================
// Start
// =============================================================

// Sizes the game to gameScale, or smaller if that doesn't fit the window.
// zoom scales the HTML parts (HUD, arena, trees and menus), and the canvas
// gets more or fewer pixels to match so it stays sharp instead of stretched.
function fitToWindow() {
  const gameElement = document.getElementById("game");

  // Measure the game at its original size, then work out how much it can
  // grow before it no longer fits across or down
  gameElement.style.zoom = 1;
  const rect = gameElement.getBoundingClientRect();
  const fitAcross = (window.innerWidth - windowMargin) / rect.width;
  const fitDown = (window.innerHeight - windowMargin) / rect.height;
  screenScale = Math.min(gameScale, fitAcross, fitDown);

  gameElement.style.zoom = screenScale;
  canvas.width = Math.round(arenaWidth * screenScale);
  canvas.height = Math.round(arenaHeight * screenScale);
  drawPortraits(); // the portraits' pixel size depends on screenScale too
}

window.addEventListener("resize", fitToWindow);

let lastTime = 0;

// The browser calls this before every screen refresh. time is in milliseconds.
function gameLoop(time) {
  // Delta time (dt) is the seconds since the last frame. Multiplying speeds
  // by dt makes the game run at the same speed on a 60Hz and a 144Hz screen.
  // Capping it stops everything from teleporting after a lag spike.
  const dt = Math.min((time - lastTime) / 1000, maxDeltaTime);
  lastTime = time;

  update(dt);
  draw();
  updateHud();
  requestAnimationFrame(gameLoop);
}

fitToWindow();
buildDecorations();
buildTrees();
requestAnimationFrame(gameLoop);
