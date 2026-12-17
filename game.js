// =============================================================
// Dead Center: a top-down zombie shooter
//
// Units: distances are pixels, times are seconds and speeds are
// pixels per second. Directions are stored as { x, y } with a
// length of 1 (a "unit vector").
// =============================================================

// =============================================================
// FUTURE PLAN
//
// Comments starting with "PLAN" describe features that are not built
// yet, in plain English. Each one sits next to the part of the game it
// would change. Search for "PLAN" to find them all.
//
// Build them in this order, since each step builds on the one before it:
//   1. Zombie health, knockback and screen shake
//   2. New zombie types (basic and runners die in 1 hit, others 2-4)
//   3. Melee slash (white slice in front of the player)
//   4. Dash
//   5. Combo score
//   6. Perk choice between waves
//   7. Gun upgrades (rare drop, permanent)
//   8. Levels (beat wave 10, move on to a harder level, keep perks/gun)
//   9. New bosses (one per level, still to be designed)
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
// PLAN (perks, levels): two new screens are needed. One shows the three
// perk cards after each wave. The other says the level is complete after
// a level's boss is beaten, before the next level starts.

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
const playerSpeed = 180;
const playerRadius = 12;
const playerMaxHealth = 3;
const invulnerableTime = 1.5; // safe time after being hit

// Gun
const magSize = 8;
const maxReserve = 56;
const fireDelay = 0.28; // time between shots
const rapidFireDelay = 0.09; // same, but with the Rapid Fire power-up
const reloadTime = 1.1;
const bulletSpeed = 620;
const bulletRadius = 3;

// PLAN (gun upgrades): instead of one gun, there is a list of guns that
// get better in order. The player starts with the first one, and each rare
// upgrade drop moves them up to the next one for good, even into later
// levels. The guns are:
// - Pistol: the starting gun, 8 bullets per magazine, normal fire rate.
// - SMG: fires very quickly, 24 bullets per magazine, slightly inaccurate.
// - Shotgun: fires 5 pellets in a spread, slow to fire, 6 shells per
//   magazine. Great up close.
// - Rifle: each shot does double damage and goes through zombies, 10
//   bullets per magazine.
// The upgrade drop is very rare, but gets a little more likely with every
// kill that doesn't drop one, the same way the power-ups work. That way
// most runs still see at least one. Each gun needs its own picture and
// gunshot sound.

// PLAN (melee): right click swings a quick slash in front of the player.
// It reaches a short distance and covers a wide cone in the direction the
// player is aiming. It does one damage, so it kills basic zombies and
// runners in one hit. There is a short wait (about half a second) before
// it can be used again. A white slice appears for a split second to show
// where it hit.

// PLAN (dash): pressing Space gives a very short, fast burst of movement.
// The player can't be hurt during it, which makes it the main way out of
// a crowd. There is a wait of about a second and a half before the next
// dash.

// Zombies
const zombieRadius = 12;
// Zombie speeds are fractions of playerSpeed, so 0.9 means 90% of the
// player's speed. They start a little slower and close the gap each wave,
// but never catch up, so running away always works if you keep moving.
const zombieStartSpeed = 0.84; // on wave 1
const zombieSpeedPerWave = 0.005; // added each wave, reaching 0.885 on wave 10
const zombieSpeedVariety = 0.02; // each zombie is up to this much faster or slower
const zombieMaxSpeed = 0.89; // no zombie is ever faster than this
const zombieDamage = 1;
const spawnOffset = 22; // how far outside the arena they appear
const minSpawnDistance = 130; // never spawn closer to the player than this

// PLAN (zombie types): there will be several kinds of zombie, each with
// its own picture, toughness and speed:
// - Basic: the current zombie. Dies in one hit.
// - Runner: dies in one hit. Walks at normal speed, then sprints faster
//   than the player for about a second, then slows down to rest.
// - Exploder: takes three hits. Explodes when it dies or when it reaches
//   the player, hurting the player and other zombies nearby.
// - Tank: takes four hits and walks slowly. It pushes other zombies out of
//   its way.
// Basic zombies and runners always die in one hit. Every other type takes
// two to four. Tougher zombies get knocked back a little when hit, except
// the tank, which is too heavy to push.
// Later levels add tougher versions of these with a different colour and
// one change each, like a runner that takes two hits or an exploder with
// a bigger blast. Each new type first appears on a set wave, with a hint
// that explains it, like the boss hints.

// Waves
const totalWaves = 10; // the last wave is the boss fight
const baseZombieCount = 4; // zombies = baseZombieCount + zombieCountPerWave * wave
const zombieCountPerWave = 3;
const baseSpawnDelay = 1.5; // delay = baseSpawnDelay - spawnDelayPerWave * wave
const spawnDelayPerWave = 0.12;
const minSpawnDelay = 0.35;
const breakTime = 3; // rest between waves
const maxZombiesAlive = 8; // the rest of the wave waits until some are killed
// From this wave on, waves are eased a little more each wave: fewer zombies
// than normal, spawning more slowly. Difficulty still rises every wave.
const lateWaveStart = 5;
const lateWaveEasing = 0.7; // on the last wave before the boss: 30% fewer zombies, 30% slower spawns
const healOnWaveClear = 1; // hearts given back after clearing a wave

// PLAN (combo score): every kill is worth points. Tougher zombies are
// worth more, and the boss is worth the most. Kills made quickly one after
// another build a combo. Every five kills in a row raises the points
// multiplier by one, up to five times. The combo ends if two seconds pass
// without a kill, or if the player gets hit.
// Reward: the higher the multiplier, the faster the gun fires, about 6%
// faster per step, up to about 24% faster at the top. This rewards keeping
// a combo going.

// PLAN (perks): after each wave, the player picks one of three random
// perks. Perks stack and last for the whole run, even into later levels.
// A perk that has been picked the most times allowed stops showing up.
// - Thick Skin: one extra heart (up to twice).
// - Quick Hands: reload 20% faster (up to three times).
// - Deep Pockets: four more bullets per magazine (up to three times).
// - Fleet Foot: move 8% faster (up to twice).
// - Sharp Edge: the melee slash reaches further and recovers faster (up
//   to twice).
// - Second Wind: the dash recovers a quarter faster (up to twice).
// - Scavenger: power-ups drop 20% more often (up to twice).
// - Combo King: one extra second to keep a combo going (up to twice).
// For perks to work, the player's health, reload speed, magazine size and
// movement speed need to belong to the player, so they can change during
// a run, instead of being fixed settings.

// PLAN (levels): beating the boss on wave 10 moves the player on to the
// next level instead of ending the game. Each level has its own map,
// obstacles, boss and mix of zombies, and is harder than the one before,
// with more zombies that spawn faster.
// - Level 1, The Forest: the current map and the Brute. Basic zombies at
//   first, then runners join, then the occasional tank.
// - Level 2, The Graveyard: gravestones instead of trees, a new boss, and
//   tougher zombie versions mixed in from the first wave.
// - More levels can follow the same pattern.
// Each wave of a level says roughly how often each zombie type appears,
// for example "mostly basic zombies with a few runners".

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
// Sprites
// =============================================================

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image;
}

// True once an image has finished loading without errors
function isLoaded(image) {
  return image.complete && image.naturalWidth > 0;
}

// Characters face right in their images and are flipped to face left.
// scale is how many arena pixels each image pixel covers, so the player's
// 8 x 8 image is drawn 32 x 32. To use different art, replace the image
// and change scale so it comes out the size you want.
//
// PLAN: pictures still needed for the future features:
// - Runner, Tank and Exploder, plus coloured versions for later levels
// - SMG, Shotgun and Rifle, and a gun upgrade pickup
// - Perk card icons
// - Ground and obstacle pictures for each new level
// - A picture for each new boss
const sprites = {
  player: { image: loadImage("assets/sprites/Player.png"), scale: 4 },
  zombie: { image: loadImage("assets/sprites/Zombie.png"), scale: 4 },
  boss: { image: loadImage("assets/sprites/Brute.png"), scale: 6 },
};

// The gun is drawn on its own so it can rotate to follow the mouse
const gunImage = loadImage("assets/sprites/Gun.png");
const muzzleFlashImage = loadImage("assets/sprites/Muzzle_Flash.png");

// The menu portraits are drawn once, so draw them again when each
// character image finishes loading
for (const name in sprites) {
  sprites[name].image.addEventListener("load", drawPortraits);
}

// =============================================================
// Sounds
// =============================================================

// Sounds play at the volume they were saved at in the file
//
// PLAN: sounds still needed for the future features:
// - Melee swing and melee hit, dash
// - Runner sprint, tank groan and death, explosion
// - SMG, Shotgun and Rifle shots, gun upgrade pickup
// - Perk card select, level complete, new boss sounds
// - Still missing from before: a weak-spot hit and a game-over sound
const sounds = {
  // One of these is picked at random each time, for variety.
  // Add more files to the list to get even more variety.
  groans: [
    new Audio("assets/sounds/Zombie_Groan.m4a"),
    new Audio("assets/sounds/Zombie_Groan2.m4a"),
  ],
  zombieDies: new Audio("assets/sounds/Zombie_Dies.wav"),
  takeDamage: new Audio("assets/sounds/Take_Damage.wav"),
  gunshot: new Audio("assets/sounds/Gunshot.wav"),
  reload: new Audio("assets/sounds/Reload_Gun.wav"),
  collectPowerup: new Audio("assets/sounds/Collect_Powerup.wav"),
  bruteGroan: new Audio("assets/sounds/Brute_Groan.wav"),
  bruteStunned: new Audio("assets/sounds/Brute_Stunned.wav"),
  bruteDies: new Audio("assets/sounds/Brute_Dies.wav"),
  bruteChargeUp: new Audio("assets/sounds/Brute_Charge_Up.wav"),
  bruteCrash: new Audio("assets/sounds/Brute_Crash.wav"),
  // Bullets bouncing off the Brute's armor. One is picked at random.
  metalHits: [
    new Audio("assets/sounds/Bullet_Hits_Metal1.wav"),
    new Audio("assets/sounds/Bullet_Hits_Metal2.wav"),
    new Audio("assets/sounds/Bullet_Hits_Metal3.wav"),
  ],
  emptyMag: new Audio("assets/sounds/Empty_Mag.wav"),
  healthPickup: new Audio("assets/sounds/Health_Pickup.wav"),
  roundStart: new Audio("assets/sounds/Round_Start.wav"),
  gameWin: new Audio("assets/sounds/Game_Win.wav"),
  uiClick: new Audio("assets/sounds/UI_Click.wav"),
};

// Music loops forever. Only one track plays at a time (see updateMusic).
const music = {
  menu: new Audio("assets/sounds/Menu_Loop.mp3"),
  game: new Audio("assets/sounds/Music_Loop.wav"),
};
music.menu.loop = true;
music.game.loop = true;

// The stunned sound is longer than the stun, so it is kept here to be
// stopped early if the Brute dies or the game ends
let bruteStunnedSound = null;

// Zombies groan every so often while any are around
const groanMinDelay = 3; // seconds
const groanMaxDelay = 7;

// Seconds between the Brute's death and the win jingle, so the two sounds
// don't play on top of each other
const winJingleDelay = 1.2;

// The Brute groans on its own timer while it is alive
const bruteGroanMinDelay = 4; // seconds
const bruteGroanMaxDelay = 8;

// Plays a copy of the sound, so several can overlap. Without the copy, a
// quick second kill would cut off the first kill's sound. Returns the copy
// so it can be stopped early with stopSound.
function playSound(sound) {
  const copy = sound.cloneNode();
  // play() fails if the file is missing or the browser blocks audio. The
  // game should keep going silently, so the error is ignored.
  copy.play().catch(function () {});
  return copy;
}

// Stops a sound that playSound started. Does nothing if it is null.
function stopSound(sound) {
  if (sound) {
    sound.pause();
  }
}

// Stops the stunned sound if it is still playing
function stopBruteStunnedSound() {
  stopSound(bruteStunnedSound);
  bruteStunnedSound = null;
}

// Plays one sound picked at random from a list
function playRandomSound(soundList) {
  const sound = soundList[Math.floor(Math.random() * soundList.length)];
  playSound(sound);
}

// Plays the music that matches the current mode and pauses the rest:
// menu music on the start screen, game music while playing, and none
// while paused or on the win and lose screens. Pausing keeps the game
// music's place, so it carries on from the same spot when you resume.
function updateMusic() {
  let wanted = null;
  if (mode === "start") {
    wanted = music.menu;
  } else if (mode === "playing") {
    wanted = music.game;
  }

  for (const name in music) {
    if (music[name] !== wanted) {
      music[name].pause();
    }
  }
  if (wanted && wanted.paused) {
    // Browsers block audio until the player clicks or presses a key, so
    // this can fail on page load. The listener at the bottom of the file
    // tries again after the first click.
    wanted.play().catch(function () {});
  }
}

// =============================================================
// Power-up types
// =============================================================

// The four power-ups. image is the pickup on the ground, and color is used
// for the banner and the HUD timer.
const powerupTypes = {
  maxAmmo: { name: "MAX AMMO", color: "#ffd166", image: loadImage("assets/sprites/Pickup_Max_Ammo.png") },
  health: { name: "HEALTH PACK", color: "#ff7b7b", image: loadImage("assets/sprites/Pickup_Health.png") },
  rapid: { name: "RAPID FIRE", color: "#ff9f1c", image: loadImage("assets/sprites/Pickup_Rapid_Fire.png") },
  piercing: { name: "PIERCING ROUNDS", color: "#6fd6ff", image: loadImage("assets/sprites/Pickup_Piercing.png") },
};
const pickupSize = 26; // pickups are drawn this many arena pixels across

// =============================================================
// Game objects and state
// =============================================================

// "start", "playing", "paused", "won" or "lost"
let mode = "start";
let modeTime = 0; // seconds spent in the current mode
let previousModeTime = 0; // modeTime on the frame before, for timed events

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
let groanTimer = 0; // seconds until the next zombie groan
let bruteGroanTimer = 0; // seconds until the next Brute groan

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

// PLAN (dash and melee): how they work each frame.
// Dash: when Space is pressed and the dash is ready, the player shoots off
// in the direction they are moving, or the way they are aiming if they are
// standing still. For that split second they move much faster than normal
// and leave a faint trail behind them. Trees and the arena edge still stop
// them. Then the dash needs time to recover before it can be used again.
// Melee: when the right mouse button is pressed and the slash is ready,
// every zombie that is both close enough and inside the cone in front of
// the player takes one damage and gets knocked back. The swing sound plays
// and the white slice is shown. The boss's weak spot can be hit the same
// way.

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

// PLAN (gun upgrades): shooting uses whatever gun the player has. The
// shotgun fires several pellets at once, spread out a little. Each gun has
// its own fire rate, damage, magazine size and sound. The Piercing Rounds
// and Rapid Fire power-ups still work with every gun.
// PLAN (combo reward): while a combo is going, the gun fires faster: about
// 6% faster for each step of the multiplier, up to 24%. As soon as the
// combo ends, the gun goes back to its normal speed. The HUD shows the
// bonus next to the combo, like "+24% FIRE RATE".
// Picking up a gun upgrade switches to the next gun, fills up its ammo,
// shows a big "NEW GUN" banner with its name and gives a small screen
// shake.

// Fires a bullet if the gun is ready. Rapid Fire never needs ammo.
function tryToShoot() {
  const rapid = player.rapidTimer > 0;
  const hasAmmo = player.mag > 0 && player.reloadTimer <= 0;

  if (player.fireTimer > 0) {
    return;
  }
  if (!rapid && !hasAmmo) {
    // Completely out of bullets: click at the normal fire rate. No click
    // while reloading, since more bullets are on the way.
    if (player.mag + player.reserve === 0) {
      playSound(sounds.emptyMag);
      player.fireTimer = fireDelay;
    }
    return;
  }

  if (!rapid) {
    player.mag--;
  }
  player.fireTimer = rapid ? rapidFireDelay : fireDelay;
  player.flashTimer = 0.05;
  playSound(sounds.gunshot);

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
  playSound(sounds.reload);
}

// Moves bullets from the reserve into the mag
function finishReload() {
  const amount = Math.min(magSize - player.mag, player.reserve);
  player.mag += amount;
  player.reserve -= amount;
  player.reloadTimer = 0;
}

// PLAN (dash, combo): the player can't be hurt while dashing, and getting
// hit ends the current combo. The screen shake when hit stays.

// Takes health away unless the player is still safe from the last hit
function hurtPlayer(damage) {
  if (player.invulnerableTimer > 0) {
    return;
  }

  player.health = Math.max(0, player.health - damage);
  player.invulnerableTimer = invulnerableTime;
  playSound(sounds.takeDamage);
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
    // Bounced off the armor: just a spark and a clang
    if (circlesTouch(bullet, boss)) {
      bullet.dead = true;
      playRandomSound(sounds.metalHits);
      spawnParticles(bullet.x, bullet.y, 5, ["#fff3b0", "#ffd166", "#ffffff"], 180);
      return;
    }
  }

  // PLAN (zombie health): instead of killing a zombie straight away, a
  // bullet takes away some of its health. That way tougher zombies need
  // more than one hit.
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

// How much a wave is eased: 1 means not at all, and it slides down
// evenly to lateWaveEasing on the last wave before the boss
function getWaveEasing(number) {
  if (number < lateWaveStart) {
    return 1;
  }
  let lastWave = totalWaves - 1;
  let progress = (number - lateWaveStart + 1) / (lastWave - lateWaveStart + 1);
  return 1 - (1 - lateWaveEasing) * Math.min(progress, 1);
}

// PLAN (levels): the number of zombies and how fast they spawn also
// depend on the current level, so each level is harder than the last. The
// boss wave brings out that level's own boss.

// Sets up a wave: the boss on the last wave, zombies on the others
function startWave(number) {
  wave.number = number;
  wave.breakTimer = 0;

  if (number === totalWaves) {
    wave.zombiesToSpawn = 0;
    wave.spawnTimer = minionDelay;
    spawnBoss();
  } else {
    let count = baseZombieCount + zombieCountPerWave * number;
    wave.zombiesToSpawn = Math.round(count * getWaveEasing(number));
    wave.spawnTimer = 1; // short pause so the banner can be read
  }
  showBanner("WAVE " + number);
  playSound(sounds.roundStart);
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
    if (wave.spawnTimer <= 0 && zombies.length < maxZombiesAlive) {
      spawnZombie(zombieStartSpeed + zombieSpeedPerWave * (wave.number - 1));
      wave.zombiesToSpawn--;
      let delay = Math.max(minSpawnDelay, baseSpawnDelay - spawnDelayPerWave * wave.number);
      wave.spawnTimer = delay / getWaveEasing(wave.number);
    }
  } else if (zombies.length === 0) {
    // PLAN (perks): when a wave is cleared, the game pauses and shows three
    // different random perks to choose from. Clicking one gives the player
    // that perk, then the game carries on with the normal break before the
    // next wave.
    wave.breakTimer = breakTime; // wave cleared
    if (healOnWaveClear > 0 && player.health < playerMaxHealth) {
      player.health = Math.min(playerMaxHealth, player.health + healOnWaveClear);
      showBanner("+" + healOnWaveClear + " HEART", powerupTypes.health.color);
      playSound(sounds.healthPickup);
    }
  }
}

// PLAN (zombie types): each new zombie is created as one of the zombie
// types, and takes its toughness, speed and picture from that type. Which
// type appears is picked at random, using how common each type is meant to
// be on the current wave.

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

// PLAN (knockback and zombie types): changes to how zombies move.
// Knockback: a hit pushes a tough zombie back the way the shot was going,
// and the push fades out quickly. A zombie that is hit but not killed
// flashes white for a moment so the player knows the hit landed.
// Runners switch back and forth between sprinting and resting.
// Tanks push other zombies aside instead of being pushed by them.
// Exploders blow up when they reach the player. The explosion shakes the
// screen, hurts the player if they are close, and damages and pushes away
// any other zombies nearby.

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

// Plays groans at random intervals: zombie groans while any zombies are
// alive, and Brute groans while the Brute is alive
function updateGroans(dt) {
  if (zombies.length > 0) {
    groanTimer -= dt;
    if (groanTimer <= 0) {
      playRandomSound(sounds.groans);
      groanTimer = random(groanMinDelay, groanMaxDelay);
    }
  }

  // The Brute stays quiet while stunned, so it doesn't talk over its stunned sound
  if (boss && boss.state !== "stunned") {
    bruteGroanTimer -= dt;
    if (bruteGroanTimer <= 0) {
      playSound(sounds.bruteGroan);
      bruteGroanTimer = random(bruteGroanMinDelay, bruteGroanMaxDelay);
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

// PLAN (combo, tanks, gun drops, exploders): extra things that happen
// when a zombie dies:
// - The combo goes up by one and its countdown starts again. Points are
//   added based on the zombie type and the current multiplier, and the
//   points float up from where it died.
// - A tank dying shakes the screen.
// - An exploder dying explodes.
// - There is a small chance of the rare gun upgrade dropping, separate
//   from the normal power-up drops, unless the player already has the
//   best gun.
// If two seconds pass without a kill, the combo ends.

// Only marks the zombie as dead. Removing items from an array while a loop
// is going through it causes bugs, so update removes them afterwards.
function killZombie(zombie) {
  zombie.dead = true;
  kills++;
  playSound(sounds.zombieDies);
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
  if (type === "health") {
    playSound(sounds.healthPickup);
  } else {
    playSound(sounds.collectPowerup);
  }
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

// PLAN (new bosses): each level ends with its own boss. Every boss works
// like the Brute: it moves through a set of stages, like chasing, warning
// the player, attacking and being stunned, and it has a weak point or rule
// that teaches the player how to beat it. The Brute stays as the first
// level's boss. Each new boss has its own health, picture, stages and
// hints, and the boss health bar fills based on that boss's health.
//
// Boss design template (copy this for each new boss):
//   Name:
//   Level:
//   Look:              what it looks like
//   Health:
//   Movement:          how it gets around the arena
//   Attacks:           each attack, and the warning the player gets first
//   Weak point / rule: how the player damages it (like the Brute's back while stunned)
//   Stages:            the order it moves between them
//   Minions:           which zombies appear during the fight, if any
//   Screen shake on:   which moments
//   Sounds needed:
//   Hint text:         what the hint box says to teach the fight
//
// Questions that help when designing one:
//   What does this boss test the player on?
//   How does the player know an attack is coming?
//   What is the safe way to deal damage, and what is the risky way?
//   How does it use the level's obstacles?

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

// Switches the boss to a new state. Being stunned has its own sound.
function setBossState(state) {
  boss.state = state;
  boss.stateTime = 0;

  if (state === "windup") {
    playSound(sounds.bruteChargeUp); // the warning before a charge
  }
  if (state === "stunned") {
    bruteStunnedSound = playSound(sounds.bruteStunned);
  }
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
      playSound(sounds.bruteCrash);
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
    stopBruteStunnedSound();
    playSound(sounds.bruteDies);
    spawnParticles(boss.x, boss.y, 60, ["#7d8597", "#7a9c5c", "#8d1b1d"], 260);
    shakeScreen(0.6, 10);
    boss = null;
    // PLAN (levels, combo): beating the boss adds its points to the score.
    // Then, if there is another level, a "level complete" screen shows the
    // score so far and the next level starts. Only beating the last level
    // wins the game.
    // Starting the next level clears away all zombies, bullets and pickups,
    // builds the new map with its own ground and obstacles, and refills the
    // player's health. The player keeps their perks, gun, score and best
    // combo.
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
  updateMusic();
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
  groanTimer = random(groanMinDelay, groanMaxDelay);
  bruteGroanTimer = random(bruteGroanMinDelay, bruteGroanMaxDelay);
  stopBruteStunnedSound();
  wave.number = 1;
  // PLAN: starting a brand-new run also resets everything that carries
  // between levels: back to level 1, no score, no combo, no perks and the
  // starting gun.
  buildTrees();
}

function startGame() {
  resetGame();
  music.game.currentTime = 0; // a new game starts its music from the top
  setMode("playing");
  startWave(1);
}

// Empties the arena and goes back to the start screen
function showMainMenu() {
  resetGame();
  music.menu.currentTime = 0;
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
    if (!isLoaded(sprite.image)) {
      continue; // drawn when the image finishes loading instead
    }

    const pixel = getPixelSize(sprite);
    portrait.width = Math.round(sprite.image.width * pixel);
    portrait.height = Math.round(sprite.image.height * pixel);
    // The page zoom makes this screenScale times bigger again, so divide it
    // back out to show one canvas pixel per screen pixel
    portrait.style.width = portrait.width / screenScale + "px";
    portrait.style.height = portrait.height / screenScale + "px";

    const portraitCtx = portrait.getContext("2d");
    portraitCtx.imageSmoothingEnabled = false; // keeps pixel art sharp
    portraitCtx.drawImage(sprite.image, 0, 0, portrait.width, portrait.height);
  }
}

// PLAN (levels, combo): the end screens also show the level reached, the
// score and the best combo, for example "You made it to level 2, wave 4
// of 10" and "Score: 12,450, Best combo: 23".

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

// Plays the win jingle once the win screen has been up for winJingleDelay
// seconds. Leaving the win screen before then means it never plays.
function updateWinJingle() {
  const justPassedDelay = modeTime >= winJingleDelay && previousModeTime < winJingleDelay;
  if (mode === "won" && justPassedDelay) {
    playSound(sounds.gameWin);
  }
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

  previousModeTime = modeTime;
  modeTime += dt;
  updateWinJingle();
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
  updateGroans(dt);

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

// Size of one image pixel on screen. For small pixel art it is rounded to
// whole screen pixels, so every block is the same size and stays sharp.
function getPixelSize(sprite) {
  const exact = sprite.scale * screenScale;
  if (exact < 1) {
    return exact; // big, detailed images are just shrunk to fit
  }
  return Math.round(exact);
}

// Returns a copy of an image with every pixel filled in one color, keeping
// its shape. Used for the Brute's white hit flash and red wind-up glow.
// Each copy is made once and kept in tintedImages to reuse.
const tintedImages = new Map();
function getTintedImage(image, color) {
  const key = image.src + color;
  if (!tintedImages.has(key)) {
    const copy = document.createElement("canvas");
    copy.width = image.width;
    copy.height = image.height;
    const copyCtx = copy.getContext("2d");
    copyCtx.drawImage(image, 0, 0);
    // "source-in" paints only where the image already has pixels
    copyCtx.globalCompositeOperation = "source-in";
    copyCtx.fillStyle = color;
    copyCtx.fillRect(0, 0, copy.width, copy.height);
    tintedImages.set(key, copy);
  }
  return tintedImages.get(key);
}

// Draws a sprite centered on arena position (x, y), flipped to face left if
// flip is true. If tint is given, the sprite is drawn in that one color.
function drawSprite(sprite, x, y, flip = false, tint = null) {
  if (!isLoaded(sprite.image)) {
    return; // still loading
  }
  const image = tint ? getTintedImage(sprite.image, tint) : sprite.image;
  const pixel = getPixelSize(sprite);
  const width = Math.round(sprite.image.width * pixel);
  const height = Math.round(sprite.image.height * pixel);

  // Draw in screen pixels instead of arena units, so the image's pixels
  // line up with the screen's pixels and stay sharp
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const left = Math.round(x * screenScale - width / 2);
  const top = Math.round(y * screenScale - height / 2);

  if (flip) {
    // Mirror around the sprite's left edge, then draw it back into place
    ctx.translate(left + width, top);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0, width, height);
  } else {
    ctx.drawImage(image, left, top, width, height);
  }
  ctx.restore();
}

function drawShadow(x, y, width) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.fillRect(Math.round(x - width / 2), Math.round(y - 3), width, 6);
}

// PLAN (melee, gun upgrades): drawing changes for the player.
// The gun picture changes to match the current gun.
// The melee slash shows as a thick white curved slice in front of the
// player, in the direction they were aiming. It fades out over a split
// second.
// While dashing, the player is drawn slightly see-through with a short
// trail behind them.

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
  if (isLoaded(gunImage)) {
    ctx.drawImage(gunImage, 6, -3, 16, 5);
  }
  if (player.flashTimer > 0 && isLoaded(muzzleFlashImage)) {
    ctx.drawImage(muzzleFlashImage, 22, -5, 9, 9);
  }
  ctx.restore();
}

// PLAN (zombie types): each zombie is drawn with its own type's picture.
// A zombie that has just been hit but not killed flashes white. Tougher
// versions on later levels are drawn in a different colour.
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

  const image = powerupTypes[pickup.type].image;
  if (!isLoaded(image)) {
    return;
  }
  const x = Math.round(pickup.x);
  const y = Math.round(pickup.y + Math.sin(pickup.timeLeft * 4) * 2);
  ctx.drawImage(image, x - pickupSize / 2, y - pickupSize / 2, pickupSize, pickupSize);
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

// PLAN: new things on the HUD:
// - The hearts grow when the player picks Thick Skin.
// - The level shows next to the wave, like "Level 2 - Wave 4/10".
// - The score, and the combo and multiplier while a combo is going.
// - The current gun's name next to the ammo.
// - A small bar showing when the dash is ready again.
// - A hint the first time each new zombie type appears.

// Fills in the hearts, wave, ammo, power-up timers and boss bar
function updateHud() {
  let hearts = "";
  for (let i = 0; i < playerMaxHealth; i++) {
    const file = i < player.health ? "Heart.png" : "Heart_Empty.png";
    hearts += '<img class="heart" src="assets/sprites/' + file + '" alt="">';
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

  // PLAN (dash): pressing Space during play dashes. Holding it down only
  // dashes once. The controls list on the start screen gets "Space: Dash".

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
  // PLAN (melee): pressing the right mouse button during play swings the
  // melee slash. The controls list on the start screen gets "Right click:
  // Melee".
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

// Every menu button clicks when pressed
for (const button of document.querySelectorAll(".button")) {
  button.addEventListener("click", function () {
    playSound(sounds.uiClick);
  });
}

// Browsers block audio until the player first clicks or presses a key, so
// the menu music can't start on page load. This starts it on that first
// click or key press instead. once: true removes the listener afterwards.
document.addEventListener("pointerdown", updateMusic, { once: true });
document.addEventListener("keydown", updateMusic, { once: true });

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
updateMusic();
requestAnimationFrame(gameLoop);
