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
const soundPromptElement = document.getElementById("soundPrompt");

// The names here match the values of mode below
const screens = {
  start: document.getElementById("startScreen"),
  won: document.getElementById("winScreen"),
  lost: document.getElementById("loseScreen"),
  paused: document.getElementById("pauseScreen"),
  perks: document.getElementById("perkScreen"),
  levelComplete: document.getElementById("levelScreen"),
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
// These are the starting values. Perks can change the player's own copies
// during a run (see createPlayer and perkTypes).
const playerSpeed = 180;
const playerRadius = 12;
const playerMaxHealth = 3;
const invulnerableTime = 1.5; // safe time after being hit

// Guns, from worst to best. The player starts with the first one, and each
// gun upgrade moves them up to the next one for the rest of the run.
// - fireDelay: seconds between shots
// - damage: health taken from whatever each bullet hits
// - pellets: bullets fired by each shot
// - spread: how far off target a bullet can go, in radians
// - goesThroughZombies: bullets carry on after hitting a zombie. Unlike
//   Piercing Rounds, trees still stop them.
const guns = [
  {
    name: "PISTOL", magSize: 8, maxReserve: 56, fireDelay: 0.28, damage: 1, pellets: 1, spread: 0,
    goesThroughZombies: false, image: loadImage("assets/sprites/Gun.png"), sound: "gunshot",
  },
  {
    name: "SMG", magSize: 24, maxReserve: 144, fireDelay: 0.11, damage: 1, pellets: 1, spread: 0.09,
    goesThroughZombies: false, image: loadImage("assets/sprites/Gun_SMG.png"), sound: "smgShot",
  },
  {
    name: "SHOTGUN", magSize: 6, maxReserve: 42, fireDelay: 0.7, damage: 1, pellets: 5, spread: 0.26,
    goesThroughZombies: false, image: loadImage("assets/sprites/Gun_Shotgun.png"), sound: "shotgunShot",
  },
  {
    name: "RIFLE", magSize: 10, maxReserve: 60, fireDelay: 0.36, damage: 2, pellets: 1, spread: 0,
    goesThroughZombies: true, image: loadImage("assets/sprites/Gun_Rifle.png"), sound: "rifleShot",
  },
];
const rapidFireScale = 0.32; // Rapid Fire multiplies the time between shots by this
const minFireDelay = 0.06; // no gun ever fires faster than this
const reloadTime = 1.1;
const bulletSpeed = 620;
const bulletRadius = 3;

// Gun upgrades are rare. The chance starts at 0 and rises with every kill
// that doesn't drop one, which works out to one about every 90 kills.
const upgradeChancePerKill = 0.0002;
const upgradeLifetime = 30; // they stay on the ground longer than power-ups

// Melee slash
const meleeDamage = 1;
const meleeReach = 60; // from the player's center to the edge of the target
const meleeHalfAngle = 0.95; // half the width of the cone, in radians (about 55 degrees)
const meleeDelay = 0.5; // time between slashes
const slashShowTime = 0.15; // how long the white slice is visible

// Dash
const dashSpeed = 640;
const dashTime = 0.16; // covers about 100 pixels
const dashSafeTime = 0.1; // extra safe time after a dash, to step clear of a crowd
const dashDelay = 1.5; // from the start of one dash until the next one is ready

// Zombies
// Zombie speeds are fractions of playerSpeed, so 0.9 means 90% of the
// player's speed. They start a little slower and close the gap each wave,
// but never catch up, so running away always works if you keep moving.
// Sprinting runners are the one exception.
const zombieStartSpeed = 0.84; // on wave 1
const zombieSpeedPerWave = 0.005; // added each wave, reaching 0.885 on wave 10
const zombieSpeedVariety = 0.02; // each zombie is up to this much faster or slower
const zombieMaxSpeed = 0.89; // no walking zombie is ever faster than this
const zombieDamage = 1;
const spawnOffset = 22; // how far outside the arena they appear
const minSpawnDistance = 130; // never spawn closer to the player than this
const knockbackSpeed = 280; // how fast a zombie that survives a hit is pushed back
const knockbackFade = 10; // higher makes the push die away sooner
const hitFlashTime = 0.08;
const zombieHintTime = 6; // how long a new zombie type's hint stays up

// Runners walk, sprint, rest, then start again
const runnerWalkTime = 2;
const runnerSprintTime = 1;
const runnerRestTime = 1.1;
const runnerSprintSpeed = 1.3; // fraction of playerSpeed, so faster than the player
const runnerRestSpeed = 0.45;

const explosionDamage = 2; // to other zombies. The player always loses one heart.

// Every kind of zombie:
// - sprite: which picture to use from sprites
// - health: how many hits it takes with the pistol
// - speed: multiplies the wave's zombie speed, so 1 is the normal speed
// - points: score for killing it, before the combo multiplier
// - heavy: can't be knocked back, and shoves other zombies aside
// - runs: sprints and rests like a runner
// - blastRadius: explodes with this radius when it dies or reaches the player
// - hint: shown the first time this kind appears in a run
const zombieTypes = {
  basic: { sprite: "zombie", radius: 12, health: 1, speed: 1, points: 10 },
  runner: {
    sprite: "runner", radius: 12, health: 1, speed: 1, points: 20, runs: true,
    hint: "Runners sprint faster than you, then stop to rest. Dash out of the way!",
  },
  exploder: {
    sprite: "exploder", radius: 12, health: 3, speed: 0.88, points: 40, blastRadius: 65,
    hint: "Exploders blow up when they die or reach you. Shoot them near other zombies!",
  },
  tank: {
    sprite: "tank", radius: 17, health: 4, speed: 0.6, points: 50, heavy: true,
    hint: "Tanks are slow but take four hits, and nothing pushes them back.",
  },
  // Tougher versions for later levels. Each has one change.
  toughRunner: {
    sprite: "toughRunner", radius: 12, health: 2, speed: 1, points: 35, runs: true,
    hint: "Purple runners take two hits.",
  },
  toughTank: {
    sprite: "toughTank", radius: 17, health: 4, speed: 0.85, points: 75, heavy: true,
    hint: "Purple tanks are much faster than normal ones.",
  },
  bigExploder: {
    sprite: "bigExploder", radius: 12, health: 3, speed: 0.88, points: 60, blastRadius: 100,
    hint: "Purple exploders have a much bigger blast. Keep your distance!",
  },
};

// Waves
const totalWaves = 10; // the last wave is the boss fight
const baseZombieCount = 4; // zombies = baseZombieCount + zombieCountPerWave * wave
const zombieCountPerWave = 3;
const baseSpawnDelay = 1.5; // delay = baseSpawnDelay - spawnDelayPerWave * wave
const spawnDelayPerWave = 0.12;
const minSpawnDelay = 0.35;
const breakTime = 3; // rest between waves
// From this wave on, waves are eased a little more each wave: fewer zombies
// than normal, spawning more slowly. Difficulty still rises every wave.
const lateWaveStart = 5;
const lateWaveEasing = 0.7; // on the last wave before the boss: 30% fewer zombies, 30% slower spawns
const healOnWaveClear = 1; // hearts given back after clearing a wave

// Combo and score. Kills made quickly one after another build a combo.
// Every killsPerMultiplier kills raise the points multiplier by one, and
// each step of the multiplier also makes the gun fire faster.
const comboTime = 2; // seconds without a kill before the combo ends
const killsPerMultiplier = 5;
const maxMultiplier = 5;
const fireRatePerStep = 0.06; // 6% per step, so 24% faster at x5

// Perks: after each wave the player picks one of three. They stack and last
// for the whole run. max is how many times a perk can be picked, and apply
// changes the player when it is.
const perksOffered = 3;
const perkPickDelay = 0.6; // stops a player who is still shooting from picking by accident
const perkTypes = {
  thickSkin: {
    name: "THICK SKIN", text: "One extra heart", max: 2, image: "Perk_Thick_Skin.png",
    apply: function () {
      player.maxHealth++;
      player.health++;
    },
  },
  quickHands: {
    name: "QUICK HANDS", text: "Reload 20% faster", max: 3, image: "Perk_Quick_Hands.png",
    apply: function () {
      player.reloadTime *= 0.8;
    },
  },
  deepPockets: {
    name: "DEEP POCKETS", text: "4 more bullets per magazine", max: 3, image: "Perk_Deep_Pockets.png",
    apply: function () {
      player.extraMag += 4;
    },
  },
  fleetFoot: {
    name: "FLEET FOOT", text: "Move 8% faster", max: 2, image: "Perk_Fleet_Foot.png",
    apply: function () {
      player.speed += playerSpeed * 0.08;
    },
  },
  sharpEdge: {
    name: "SHARP EDGE", text: "Slash reaches further and recovers faster", max: 2, image: "Perk_Sharp_Edge.png",
    apply: function () {
      player.meleeReach += meleeReach * 0.25;
      player.meleeDelay *= 0.8;
    },
  },
  secondWind: {
    name: "SECOND WIND", text: "Dash recovers 25% faster", max: 2, image: "Perk_Second_Wind.png",
    apply: function () {
      player.dashDelay *= 0.75;
    },
  },
  scavenger: {
    name: "SCAVENGER", text: "Power-ups drop 20% more often", max: 2, image: "Perk_Scavenger.png",
    apply: function () {
      player.dropBonus += 0.2;
    },
  },
  comboKing: {
    name: "COMBO KING", text: "One extra second to keep a combo going", max: 2, image: "Perk_Combo_King.png",
    apply: function () {
      player.comboTime += 1;
    },
  },
};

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

// Boss: the Brute
const bossEnterSpeed = 62; // every boss walks in from the top at this speed
const bruteHealth = 15;
const bruteRadius = 30;
const bruteDamage = 2;
const bossChaseSpeed = 62;
const bossChargeSpeed = 430;
const chaseTime = 2.6;
const windupTime = 0.9;
const stunTime = 3.5;
const recoverTime = 0.9;
// The weak spots are drawn into the bosses' stunned pictures. If a picture
// changes, these need to match it. They are measured in pixels from the
// boss's center when it faces right.
const weakSpotRadius = 14;
const bruteWeakSpot = { x: -24, y: 3 };
const minionMax = 4; // regular zombies alive during a boss fight
const minionDelay = 3;
const minionSpeed = 0.88; // fraction of playerSpeed, like the zombie speeds above

// Boss: the Gravedigger
const diggerHealth = 30;
const diggerRadius = 27;
const diggerWalkSpeed = 70;
const diggerWalkTime = 2;
const diggerThrowWarning = 0.6; // time to react before he throws bones
const diggerSinkTime = 0.7;
const diggerBurrowTime = 1.4; // follows the player underground
const diggerBurrowSpeed = 240;
const diggerWarnTime = 0.75; // the circle on the ground before he bursts out
const diggerBlastRadius = 60;
const diggerBlastDamage = 2;
const diggerWindedTime = 1.8; // short chance to hit the lantern after every eruption
const diggerStunTime = 3.5; // longer chance if he hit a gravestone
const diggerRecoverTime = 0.6;
const lanternOffset = { x: 25, y: 15 }; // his weak spot, measured like bruteWeakSpot
const boneCount = 5;
const boneSpread = 0.3; // angle between bones, in radians
const boneSpeed = 250;
const boneRadius = 7;
const boneDamage = 1;
const diggerDirtColors = ["#6b4226", "#4e2f1a", "#5c5446"];

// Trees, and the gravestones that take their place in the Graveyard. The
// code calls them all trees, because they work exactly the same way.
const treeRadius = 20;

// Levels, played in order. To add one, copy a level and change it.
// - trees: keep them out of the center, and leave about 100px between them
//   (and 80px from the walls) so the Brute can fit through the gaps
// - countScale: multiplies the number of zombies in each wave
// - spawnRate: multiplies how fast they appear
// - maxAlive: the rest of the wave waits until some are killed
// - waves: one line per wave, saying how common each zombie type is
//   compared to the others. A type nobody has seen yet always comes first,
//   so its hint shows at the start of the wave.
// - minions: the same, for the boss fight
const levels = [
  {
    name: "THE FOREST",
    arenaClass: "forest",
    treeClass: "tree",
    treeColors: ["#5fae45", "#36792d", "#25591f"],
    trunkColors: ["#6b4226", "#4e2f1a"],
    trees: [
      { x: 140, y: 120 }, { x: 300, y: 145 }, { x: 540, y: 130 }, { x: 680, y: 210 },
      { x: 120, y: 330 }, { x: 250, y: 470 }, { x: 490, y: 480 }, { x: 670, y: 430 },
    ],
    countScale: 1,
    spawnRate: 1,
    maxAlive: 8,
    boss: "brute",
    waves: [
      { basic: 1 },
      { basic: 1 },
      { basic: 6, runner: 1 },
      { basic: 5, runner: 1 },
      { basic: 4, runner: 1 },
      { basic: 8, runner: 2, tank: 1 },
      { basic: 7, runner: 3, tank: 1 },
      { basic: 6, runner: 3, tank: 1 },
      { basic: 6, runner: 3, tank: 2 },
    ],
    minions: { basic: 1 },
  },
  {
    name: "THE GRAVEYARD",
    arenaClass: "graveyard",
    treeClass: "tree gravestone",
    treeColors: ["#aab2c4", "#7d8597", "#4a5061"],
    trunkColors: ["#4a5061", "#5fae45"],
    trees: [
      { x: 130, y: 130 }, { x: 290, y: 110 }, { x: 510, y: 110 }, { x: 670, y: 130 },
      { x: 130, y: 460 }, { x: 290, y: 490 }, { x: 510, y: 490 }, { x: 670, y: 460 },
    ],
    countScale: 1.2,
    spawnRate: 1.2,
    maxAlive: 10,
    boss: "gravedigger",
    waves: [
      { basic: 7, runner: 2, toughRunner: 1 },
      { basic: 8, runner: 2, toughRunner: 1, exploder: 2 },
      { basic: 7, runner: 2, toughRunner: 1, exploder: 2, tank: 1 },
      { basic: 7, runner: 2, toughRunner: 1, exploder: 2, toughTank: 1 },
      { basic: 6, runner: 2, toughRunner: 2, exploder: 2, toughTank: 1 },
      { basic: 6, runner: 2, toughRunner: 2, exploder: 1, bigExploder: 1, tank: 1 },
      { basic: 6, runner: 1, toughRunner: 3, exploder: 1, bigExploder: 1, toughTank: 1 },
      { basic: 5, runner: 1, toughRunner: 3, exploder: 1, bigExploder: 2, toughTank: 1 },
      { basic: 5, toughRunner: 3, exploder: 1, bigExploder: 2, toughTank: 2 },
    ],
    minions: { basic: 3, runner: 1 },
  },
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
const sprites = {
  player: { image: loadImage("assets/sprites/Player.png"), scale: 4 },
  zombie: { image: loadImage("assets/sprites/Zombie.png"), scale: 4 },
  runner: { image: loadImage("assets/sprites/Runner.png"), scale: 4 },
  toughRunner: { image: loadImage("assets/sprites/Runner_Tough.png"), scale: 4 },
  exploder: { image: loadImage("assets/sprites/Exploder.png"), scale: 4 },
  bigExploder: { image: loadImage("assets/sprites/Exploder_Big.png"), scale: 4 },
  tank: { image: loadImage("assets/sprites/Tank.png"), scale: 5 },
  toughTank: { image: loadImage("assets/sprites/Tank_Tough.png"), scale: 5 },
  boss: { image: loadImage("assets/sprites/Brute.png"), scale: 6 },
  bossStunned: { image: loadImage("assets/sprites/Brute_Stunned.png"), scale: 6 },
  bossStunnedGlow: { image: loadImage("assets/sprites/Brute_Stunned_Glow.png"), scale: 6 },
  gravedigger: { image: loadImage("assets/sprites/Gravedigger.png"), scale: 5 },
  gravediggerStunned: { image: loadImage("assets/sprites/Gravedigger_Stunned.png"), scale: 5 },
  gravediggerStunnedGlow: { image: loadImage("assets/sprites/Gravedigger_Stunned_Glow.png"), scale: 5 },
};

const muzzleFlashImage = loadImage("assets/sprites/Muzzle_Flash.png");

// The menu portraits are drawn once, so draw them again when each
// character image finishes loading
for (const name in sprites) {
  sprites[name].image.addEventListener("load", drawPortraits);
}

// =============================================================
// Sounds
// =============================================================

// Turns every sound and the music up or down together. 1 is the volume
// they were saved at in their files, and 0 is silent.
const masterVolume = 0.65;

const sounds = {
  // One of these is picked at random each time, for variety.
  // Add more files to the list to get even more variety.
  groans: [
    new Audio("assets/sounds/Zombie_Groan.wav"),
    new Audio("assets/sounds/Zombie_Groan2.wav"),
  ],
  zombieDies: new Audio("assets/sounds/Zombie_Dies.wav"),
  takeDamage: new Audio("assets/sounds/Take_Damage.wav"),
  // Each gun has a list of shots, picked at random like the groans
  gunshot: [new Audio("assets/sounds/Gunshot.wav")],
  reload: new Audio("assets/sounds/Reload_Gun.wav"),
  collectPowerup: new Audio("assets/sounds/Collect_Powerup.wav"),
  bruteGroan: new Audio("assets/sounds/Brute_Groan.wav"),
  bruteStunned: new Audio("assets/sounds/Brute_Stunned.wav"),
  bruteDies: new Audio("assets/sounds/Brute_Dies.wav"),
  bruteChargeUp: new Audio("assets/sounds/Brute_Charge_Up.wav"),
  bruteCrash: new Audio("assets/sounds/Brute_Crash.wav"),
  // Bullets bouncing off the Brute's armor. One is picked at random.
  metalHits: [
    new Audio("assets/sounds/Bullet_Hits_Metal.wav"),
  ],
  emptyMag: new Audio("assets/sounds/Empty_Mag.wav"),
  healthPickup: new Audio("assets/sounds/Health_Pickup.wav"),
  roundStart: new Audio("assets/sounds/Round_Start.wav"),
  gameWin: new Audio("assets/sounds/Game_Win.wav"),
  uiClick: new Audio("assets/sounds/UI_Click.wav"),
  meleeSwing: new Audio("assets/sounds/Melee_Swing.wav"),
  meleeHit: new Audio("assets/sounds/Melee_Hit.wav"),
  dash: new Audio("assets/sounds/Dash.wav"),
  runnerSprint: new Audio("assets/sounds/Runner_Sprint.wav"),
  tankGroan: new Audio("assets/sounds/Tank_Groan.wav"),
  tankDies: new Audio("assets/sounds/Tank_Dies.wav"),
  explosion: new Audio("assets/sounds/Explosion.wav"),
  smgShot: [new Audio("assets/sounds/SMG_Shot.wav"), new Audio("assets/sounds/SMG_Shot2.wav")],
  shotgunShot: [new Audio("assets/sounds/Shotgun_Shot.wav")],
  rifleShot: [new Audio("assets/sounds/Rifle_Shot.wav")],
  gunUpgrade: new Audio("assets/sounds/Gun_Upgrade.wav"),
  perkSelect: new Audio("assets/sounds/Perk_Select.wav"),
  levelComplete: new Audio("assets/sounds/Level_Complete.wav"),
  gameOver: new Audio("assets/sounds/Game_Over.wav"),
  weakSpotHit: new Audio("assets/sounds/Weak_Spot_Hit.wav"),
  diggerDig: new Audio("assets/sounds/Gravedigger_Dig.wav"),
  diggerErupt: new Audio("assets/sounds/Gravedigger_Erupt.wav"),
  diggerThrow: new Audio("assets/sounds/Gravedigger_Throw.wav"),
  diggerGroan: new Audio("assets/sounds/Gravedigger_Groan.wav"),
  diggerDies: new Audio("assets/sounds/Gravedigger_Dies.wav"),
};

// Music loops forever. Only one track plays at a time (see updateMusic).
const music = {
  menu: new Audio("assets/sounds/Menu_Loop.wav"),
  game: new Audio("assets/sounds/Music_Loop.wav"),
};
music.menu.loop = true;
music.game.loop = true;
music.menu.volume = masterVolume;
music.game.volume = masterVolume;

// The stunned sound is longer than the stun, so it is kept here to be
// stopped early if the boss dies or the game ends
let bruteStunnedSound = null;

// Zombies groan every so often while any are around
const groanMinDelay = 3; // seconds
const groanMaxDelay = 7;

// Some screens play a sound a moment after they appear, so it doesn't play
// on top of the sound of the boss or the player dying
const screenSounds = {
  won: { sound: sounds.gameWin, delay: 1.2 },
  levelComplete: { sound: sounds.levelComplete, delay: 1.2 },
  lost: { sound: sounds.gameOver, delay: 0.3 },
};

// Bosses groan on their own timer while they are alive
const bossGroanMinDelay = 4; // seconds
const bossGroanMaxDelay = 8;

// Plays a copy of the sound, so several can overlap. Without the copy, a
// quick second kill would cut off the first kill's sound. Copies that have
// finished are used again, because browsers limit how many can exist and
// fast guns would soon reach that limit. Returns the copy so it can be
// stopped early with stopSound.
const soundCopies = new Map(); // each sound's copies
function playSound(sound) {
  if (!soundCopies.has(sound)) {
    soundCopies.set(sound, []);
  }
  const copies = soundCopies.get(sound);
  let copy = copies.find((other) => other.paused || other.ended);
  if (copy) {
    copy.currentTime = 0;
  } else {
    copy = sound.cloneNode();
    copy.volume = masterVolume; // cloneNode doesn't copy the volume
    copies.push(copy);
  }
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

function hideSoundPrompt() {
  soundPromptElement.classList.add("hidden");
}

// Plays the music that matches the current mode and pauses the rest:
// menu music on the start screen, game music while playing or picking a
// perk, and none while paused or on the win and lose screens. Pausing keeps the game
// music's place, so it carries on from the same spot when you resume.
function updateMusic() {
  let wanted = null;
  if (mode === "start") {
    wanted = music.menu;
  } else if (mode === "playing" || mode === "perks") {
    wanted = music.game;
  }

  for (const name in music) {
    if (music[name] !== wanted) {
      music[name].pause();
    }
  }
  if (wanted && wanted.paused) {
    // Browsers block audio until the player clicks or presses a key, so
    // this can fail on page load. If it does, a "click to begin" cover goes
    // over the menu, so the music starts before the menu is used.
    wanted.play().then(hideSoundPrompt, function (error) {
      if (error.name === "NotAllowedError" && mode === "start") {
        soundPromptElement.classList.remove("hidden");
      }
    });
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
const upgradePickup = { color: "#ffea00", image: loadImage("assets/sprites/Pickup_Gun.png") };
const pickupSize = 26; // pickups are drawn this many arena pixels across

// =============================================================
// Game objects and state
// =============================================================

// "start", "playing", "paused", "perks", "levelComplete", "won" or "lost"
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
let bones = []; // thrown by the Gravedigger
let floatingTexts = []; // points that drift up from kills
let levelIndex = 0; // position in levels, so 0 is level 1
let kills = 0;
let score = 0;
let combo = 0; // kills in a row
let comboTimer = 0; // seconds left to get another kill
let bestCombo = 0;
let killsSinceUpgrade = 0;
let seenTypes = new Set(); // zombie types that have appeared this run
let zombieHint = { text: "", timeLeft: 0 };
let emergencyAmmoTimer = 0;
let killsSinceDrop = 0;
let lastDropType = null; // the same type never drops twice in a row
let groanTimer = 0; // seconds until the next zombie groan
let bossGroanTimer = 0; // seconds until the next boss groan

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

const trailTime = 0.25; // how long each copy in the dash trail lasts
const floatingTextTime = 0.8;

const heldKeys = new Set(); // lowercase names of the keys currently held down
const mouse = { pageX: 0, pageY: 0, down: false }; // position in the browser window

// Builds a fresh player in the middle of the arena
function createPlayer() {
  return {
    x: arenaWidth / 2,
    y: arenaHeight / 2,
    radius: playerRadius,
    health: playerMaxHealth,
    maxHealth: playerMaxHealth,
    // These eight are changed by perks
    speed: playerSpeed,
    reloadTime: reloadTime,
    extraMag: 0, // added to the current gun's magazine size
    meleeReach: meleeReach,
    meleeDelay: meleeDelay,
    dashDelay: dashDelay,
    dropBonus: 1, // multiplies the power-up drop chance
    comboTime: comboTime,
    perks: {}, // how many times each perk has been picked
    gun: 0, // position in guns
    aim: { x: 1, y: 0 }, // direction the gun points
    invulnerableTimer: 0,
    mag: guns[0].magSize,
    reserve: guns[0].maxReserve,
    fireTimer: 0, // can shoot when this reaches 0
    reloadTimer: 0, // above 0 while reloading
    flashTimer: 0, // muzzle flash
    rapidTimer: 0, // Rapid Fire time left
    piercingTimer: 0, // Piercing Rounds time left
    meleeTimer: 0, // can slash when this reaches 0
    slashTimer: 0, // above 0 while the white slice shows
    slashAim: { x: 1, y: 0 },
    dashTimer: 0, // above 0 while dashing
    dashWaitTimer: 0, // can dash when this reaches 0
    dashDirection: { x: 1, y: 0 },
    trail: [], // faint copies left behind by a dash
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

// Turns a direction by an angle in radians
function rotate(direction, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: direction.x * cos - direction.y * sin, y: direction.x * sin + direction.y * cos };
}

// Picks a random name from an object like { basic: 3, runner: 1 }, where
// basic is three times as likely as runner. It picks a random point along
// all the weights added together, then finds whose share it landed in.
function pickWeighted(weights) {
  const names = Object.keys(weights).filter((name) => weights[name] > 0);
  let total = 0;
  for (const name of names) {
    total += weights[name];
  }
  let roll = Math.random() * total;
  for (const name of names) {
    roll -= weights[name];
    if (roll < 0) {
      return name;
    }
  }
  return names[names.length - 1]; // only reached through rounding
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

  const level = levels[levelIndex];
  for (const position of level.trees) {
    const element = document.createElement("div");
    element.className = level.treeClass;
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

  spawnParticles(tree.x, tree.y, 26, levels[levelIndex].treeColors, 220);
  spawnParticles(tree.x, tree.y, 12, levels[levelIndex].trunkColors, 160);
  shakeScreen(0.4, 9);
}

// =============================================================
// Player
// =============================================================

// The direction the movement keys point, or { 0, 0 } if none are held.
// Its length is always 1, which stops diagonal movement from being faster.
function getMoveDirection() {
  let x = 0;
  let y = 0;
  if (heldKeys.has("a")) {
    x--;
  }
  if (heldKeys.has("d")) {
    x++;
  }
  if (heldKeys.has("w")) {
    y--;
  }
  if (heldKeys.has("s")) {
    y++;
  }
  const length = Math.hypot(x, y);
  return length > 0 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}

// Moves, aims, reloads and shoots for one frame
function updatePlayer(dt) {
  // Count every timer down toward 0
  player.invulnerableTimer = Math.max(0, player.invulnerableTimer - dt);
  player.fireTimer = Math.max(0, player.fireTimer - dt);
  player.flashTimer = Math.max(0, player.flashTimer - dt);
  player.rapidTimer = Math.max(0, player.rapidTimer - dt);
  player.piercingTimer = Math.max(0, player.piercingTimer - dt);

  player.meleeTimer = Math.max(0, player.meleeTimer - dt);
  player.slashTimer = Math.max(0, player.slashTimer - dt);
  player.dashWaitTimer = Math.max(0, player.dashWaitTimer - dt);

  // Movement
  if (player.dashTimer > 0) {
    updateDash(dt);
  } else {
    const direction = getMoveDirection();
    player.x += direction.x * player.speed * dt;
    player.y += direction.y * player.speed * dt;
    pushOutOfTrees(player);
    keepInsideArena(player);
  }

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

// Starts a dash if it is ready: the way the player is moving, or the way
// they are aiming if they are standing still
function tryToDash() {
  if (player.dashWaitTimer > 0) {
    return;
  }
  const direction = getMoveDirection();
  const moving = direction.x !== 0 || direction.y !== 0;
  player.dashDirection = moving ? direction : { x: player.aim.x, y: player.aim.y };
  player.dashTimer = dashTime;
  player.dashWaitTimer = player.dashDelay;
  // Never shorten safe time the player already has from being hit
  player.invulnerableTimer = Math.max(player.invulnerableTimer, dashTime + dashSafeTime);
  playSound(sounds.dash);
}

// Moves the dashing player in small steps, so they can't skip over a tree
function updateDash(dt) {
  const travel = dashSpeed * Math.min(dt, player.dashTimer);
  const steps = Math.ceil(travel / 5);
  player.trail.push({ x: player.x, y: player.y, flip: player.aim.x < 0, life: trailTime });
  for (let i = 0; i < steps; i++) {
    player.x += player.dashDirection.x * (travel / steps);
    player.y += player.dashDirection.y * (travel / steps);
    pushOutOfTrees(player);
    keepInsideArena(player);
  }
  player.dashTimer = Math.max(0, player.dashTimer - dt);
}

// Swings the slash if it is ready, hitting everything in the cone at once
function tryToSlash() {
  if (player.meleeTimer > 0) {
    return;
  }
  player.meleeTimer = player.meleeDelay;
  player.slashTimer = slashShowTime;
  player.slashAim = { x: player.aim.x, y: player.aim.y };
  playSound(sounds.meleeSwing);

  let hitSomething = false;
  for (const zombie of zombies) {
    if (!zombie.dead && isInSlash(zombie)) {
      hitSomething = true;
      damageZombie(zombie, meleeDamage, directionTo(player, zombie));
    }
  }
  if (hitSomething) {
    playSound(sounds.meleeHit);
  }
  if (isWeakSpotOpen() && isInSlash(boss.type.getWeakSpot())) {
    const spot = boss.type.getWeakSpot();
    hurtBoss(meleeDamage, spot.x, spot.y);
  }
}

// True if a circle is close enough to the player and inside the cone.
// Anything right on top of the player always counts.
function isInSlash(target) {
  if (distance(player, target) > player.meleeReach + target.radius) {
    return false;
  }
  const inCone = dot(player.slashAim, directionTo(player, target)) >= Math.cos(meleeHalfAngle);
  return inCone || circlesTouch(player, target);
}

// How many bullets the current gun holds, including Deep Pockets
function getMagSize() {
  return guns[player.gun].magSize + player.extraMag;
}

// Seconds between shots for the current gun, with Rapid Fire and the combo
function getFireDelay() {
  let delay = guns[player.gun].fireDelay;
  if (player.rapidTimer > 0) {
    delay *= rapidFireScale;
  }
  return Math.max(minFireDelay, delay / (1 + getFireRateBonus()));
}

// Fires the gun if it is ready. Rapid Fire never needs ammo.
function tryToShoot() {
  const gun = guns[player.gun];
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
      player.fireTimer = guns[0].fireDelay;
    }
    return;
  }

  if (!rapid) {
    player.mag--;
  }
  player.fireTimer = getFireDelay();
  player.flashTimer = 0.05;
  playRandomSound(sounds[gun.sound]);

  // Bullets start at the player's center (not the end of the gun) so they
  // can't skip over a zombie that is right on top of the player
  for (let i = 0; i < gun.pellets; i++) {
    bullets.push({
      x: player.x,
      y: player.y,
      radius: bulletRadius,
      direction: rotate(player.aim, random(-gun.spread, gun.spread)),
      damage: gun.damage,
      piercing: player.piercingTimer > 0,
      goesThroughZombies: gun.goesThroughZombies || player.piercingTimer > 0,
      alreadyHit: new Set(), // so a bullet never hits the same zombie twice
      dead: false,
    });
  }
}

// Starts a reload unless one is running, the mag is full or there is
// nothing left to load
function startReload() {
  if (player.reloadTimer > 0 || player.mag >= getMagSize() || player.reserve === 0) {
    return;
  }
  player.reloadTimer = player.reloadTime;
  playSound(sounds.reload);
}

// Moves bullets from the reserve into the mag
function finishReload() {
  const amount = Math.min(getMagSize() - player.mag, player.reserve);
  player.mag += amount;
  player.reserve -= amount;
  player.reloadTimer = 0;
}

// Moves up to the next gun with full ammo. With the best gun already, it
// only fills up the ammo.
function upgradeGun() {
  player.gun = Math.min(player.gun + 1, guns.length - 1);
  refillAmmo();
  showBanner("NEW GUN: " + guns[player.gun].name, upgradePickup.color);
  playSound(sounds.gunUpgrade);
  shakeScreen(0.2, 4);
}

function refillAmmo() {
  player.mag = getMagSize();
  player.reserve = guns[player.gun].maxReserve;
  player.reloadTimer = 0;
}

// Takes health away unless the player is still safe from the last hit or a
// dash. Being hit also ends the combo.
function hurtPlayer(damage) {
  if (player.invulnerableTimer > 0) {
    return;
  }

  player.health = Math.max(0, player.health - damage);
  player.invulnerableTimer = invulnerableTime;
  combo = 0;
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
    for (let i = 0; i < steps && !bullet.dead && mode === "playing"; i++) {
      bullet.x += bullet.direction.x * (travel / steps);
      bullet.y += bullet.direction.y * (travel / steps);
      checkBulletHits(bullet);
    }

    // That bullet just ended the level, or set off an explosion that
    // killed the player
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

  // Bullets pass over a boss that is underground
  if (boss && !boss.underground) {
    // The weak spot is checked before the body. It sticks out of the boss's
    // side, so only shots from that side reach it without hitting armor.
    if (isWeakSpotOpen() && circlesTouch(bullet, boss.type.getWeakSpot())) {
      bullet.dead = true;
      hurtBoss(bullet.damage, bullet.x, bullet.y);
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

  for (const zombie of zombies) {
    if (!zombie.dead && !bullet.alreadyHit.has(zombie) && circlesTouch(bullet, zombie)) {
      bullet.alreadyHit.add(zombie);
      damageZombie(zombie, bullet.damage, bullet.direction);
      if (!bullet.goesThroughZombies) {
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

// Sets up a wave: the boss on the last wave, zombies on the others
function startWave(number) {
  const level = levels[levelIndex];
  wave.number = number;
  wave.breakTimer = 0;

  if (number === totalWaves) {
    wave.zombiesToSpawn = 0;
    wave.spawnTimer = minionDelay;
    spawnBoss();
  } else {
    let count = (baseZombieCount + zombieCountPerWave * number) * level.countScale;
    wave.zombiesToSpawn = Math.round(count * getWaveEasing(number));
    wave.spawnTimer = 1; // short pause so the banner can be read
  }
  showBanner(number === 1 ? level.name : "WAVE " + number);
  playSound(sounds.roundStart);
}

// Spawns zombies, then rests and starts the next wave once they are gone
function updateWave(dt) {
  const level = levels[levelIndex];

  // Boss wave: keep a few zombies coming until the boss is dead
  if (boss) {
    wave.spawnTimer -= dt;
    if (wave.spawnTimer <= 0 && zombies.length < minionMax) {
      spawnZombie(pickZombieType(level.minions), minionSpeed);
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
    if (wave.spawnTimer <= 0 && zombies.length < level.maxAlive) {
      const type = pickZombieType(level.waves[wave.number - 1]);
      spawnZombie(type, zombieStartSpeed + zombieSpeedPerWave * (wave.number - 1));
      wave.zombiesToSpawn--;
      let delay = Math.max(minSpawnDelay, baseSpawnDelay - spawnDelayPerWave * wave.number);
      wave.spawnTimer = delay / (getWaveEasing(wave.number) * level.spawnRate);
    }
  } else if (zombies.length === 0) {
    wave.breakTimer = breakTime; // wave cleared
    if (healOnWaveClear > 0 && player.health < player.maxHealth) {
      player.health = Math.min(player.maxHealth, player.health + healOnWaveClear);
      showBanner("+" + healOnWaveClear + " HEART", powerupTypes.health.color);
      playSound(sounds.healthPickup);
    }
    showPerkChoice(); // the break starts counting once a perk is picked
  }
}

// Picks a type for the next zombie. A type that hasn't been seen yet this
// run goes first, and shows its hint.
function pickZombieType(weights) {
  const newType = Object.keys(weights).find((type) => !seenTypes.has(type));
  if (!newType) {
    return pickWeighted(weights);
  }
  seenTypes.add(newType);
  if (zombieTypes[newType].hint) {
    zombieHint = { text: zombieTypes[newType].hint, timeLeft: zombieHintTime };
  }
  return newType;
}

// Adds a zombie just outside the arena, a fair distance from the player.
// typeName is a name from zombieTypes, and speed is a fraction of
// playerSpeed, such as 0.9 for 90%.
function spawnZombie(typeName, speed) {
  const type = zombieTypes[typeName];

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
    type: type,
    radius: type.radius,
    health: type.health,
    speed: playerSpeed * zombieSpeedFraction * type.speed,
    pushX: 0, // knockback, in pixels per second
    pushY: 0,
    hitFlash: 0,
    runState: "walk", // only used by runners: "walk", "sprint" or "rest"
    runTimer: random(runnerWalkTime * 0.5, runnerWalkTime), // so they don't all sprint together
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
    walkToward(zombie, player, getZombieSpeed(zombie, dt), dt);

    // Knockback fades out a little more every frame
    zombie.x += zombie.pushX * dt;
    zombie.y += zombie.pushY * dt;
    const fade = Math.exp(-knockbackFade * dt);
    zombie.pushX *= fade;
    zombie.pushY *= fade;
    zombie.hitFlash = Math.max(0, zombie.hitFlash - dt);
  }

  // Compare every pair once and push apart the ones that overlap
  for (let i = 0; i < zombies.length; i++) {
    for (let j = i + 1; j < zombies.length; j++) {
      pushApart(zombies[i], zombies[j]);
    }
  }

  for (const zombie of zombies) {
    if (zombie.dead) {
      continue; // killed by an explosion earlier in this loop
    }
    if (boss && !boss.underground) {
      pushZombieOffBoss(zombie);
    }
    pushOutOfTrees(zombie);
    if (circlesTouch(zombie, player)) {
      if (zombie.type.blastRadius) {
        // Reached the player: blows itself up, for no points
        zombie.dead = true;
        explode(zombie);
      } else {
        hurtPlayer(zombieDamage);
      }
    }
    if (mode !== "playing") {
      return;
    }
  }
}

// How fast a zombie moves right now. Runners change speed as they switch
// between walking, sprinting and resting.
function getZombieSpeed(zombie, dt) {
  if (!zombie.type.runs) {
    return zombie.speed;
  }

  zombie.runTimer -= dt;
  if (zombie.runTimer <= 0) {
    if (zombie.runState === "walk") {
      zombie.runState = "sprint";
      zombie.runTimer = runnerSprintTime;
      playSound(sounds.runnerSprint);
    } else if (zombie.runState === "sprint") {
      zombie.runState = "rest";
      zombie.runTimer = runnerRestTime;
    } else {
      zombie.runState = "walk";
      zombie.runTimer = runnerWalkTime;
    }
  }

  if (zombie.runState === "sprint") {
    return playerSpeed * runnerSprintSpeed;
  }
  if (zombie.runState === "rest") {
    return playerSpeed * runnerRestSpeed;
  }
  return zombie.speed;
}

// Plays groans at random intervals: zombie groans while any zombies are
// alive, and boss groans while a boss is alive
function updateGroans(dt) {
  if (zombies.length > 0) {
    groanTimer -= dt;
    if (groanTimer <= 0) {
      const tankNearby = zombies.some((zombie) => zombie.type.heavy);
      if (tankNearby && Math.random() < 0.5) {
        playSound(sounds.tankGroan);
      } else {
        playRandomSound(sounds.groans);
      }
      groanTimer = random(groanMinDelay, groanMaxDelay);
    }
  }

  // Bosses stay quiet while stunned, so they don't talk over the stunned sound
  if (boss && boss.state !== "stunned") {
    bossGroanTimer -= dt;
    if (bossGroanTimer <= 0) {
      playSound(boss.type.groanSound);
      bossGroanTimer = random(bossGroanMinDelay, bossGroanMaxDelay);
    }
  }
}

// Pushes two overlapping zombies away from each other. A heavy zombie
// doesn't budge, so the other one takes all of the push.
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
  let shareA = 1;
  let shareB = 1;
  if (a.type.heavy !== b.type.heavy) {
    shareA = a.type.heavy ? 0 : 2;
    shareB = 2 - shareA;
  }
  a.x -= direction.x * push * shareA;
  a.y -= direction.y * push * shareA;
  b.x += direction.x * push * shareB;
  b.y += direction.y * push * shareB;
}

// Bosses are heavy, so only the zombie moves
function pushZombieOffBoss(zombie) {
  const overlap = zombie.radius + boss.radius - distance(zombie, boss);
  if (overlap <= 0) {
    return;
  }
  const away = directionTo(boss, zombie);
  zombie.x += away.x * overlap;
  zombie.y += away.y * overlap;
}

// Takes health from a zombie. direction is the way the hit was going, which
// is where a zombie that survives gets pushed.
function damageZombie(zombie, damage, direction) {
  if (zombie.dead) {
    return;
  }
  zombie.health -= damage;
  if (zombie.health <= 0) {
    killZombie(zombie);
    return;
  }

  zombie.hitFlash = hitFlashTime;
  spawnParticles(zombie.x, zombie.y, 4, ["#8fb573", "#8d1b1d"], 110);
  if (!zombie.type.heavy) {
    zombie.pushX = direction.x * knockbackSpeed;
    zombie.pushY = direction.y * knockbackSpeed;
  }
}

// Blows up an exploder, hurting the player and any zombies in range. The
// exploder must already be marked dead. Other exploders that die in the
// blast explode too, so chain reactions are possible.
function explode(zombie) {
  const blast = { x: zombie.x, y: zombie.y, radius: zombie.type.blastRadius };
  playSound(sounds.explosion);
  shakeScreen(0.35, 8);
  // Fast enough for the furthest particles to reach the edge of the blast
  spawnParticles(blast.x, blast.y, 45, ["#ffea00", "#ff9f1c", "#e5383b", "#4a4e57"], blast.radius * 4);

  if (circlesTouch(blast, player)) {
    hurtPlayer(zombieDamage);
  }
  for (const other of zombies) {
    if (!other.dead && circlesTouch(blast, other)) {
      damageZombie(other, explosionDamage, directionTo(blast, other));
    }
  }
}

// The points multiplier for the current combo, from 1 to maxMultiplier
function getMultiplier() {
  return Math.min(maxMultiplier, 1 + Math.floor(combo / killsPerMultiplier));
}

// How much faster the gun fires because of the combo: 0.06 means 6%
function getFireRateBonus() {
  return (getMultiplier() - 1) * fireRatePerStep;
}

// Adds one kill to the combo
function addToCombo() {
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  comboTimer = player.comboTime;
}

function updateCombo(dt) {
  comboTimer -= dt;
  if (comboTimer <= 0) {
    combo = 0;
  }
}

// Adds to the score, and shows the points floating up from (x, y)
function addPoints(points, x, y) {
  score += points;
  floatingTexts.push({ text: "+" + points, x: x, y: y - 14, life: floatingTextTime });
}

// Only marks the zombie as dead. Removing items from an array while a loop
// is going through it causes bugs, so update removes them afterwards.
function killZombie(zombie) {
  zombie.dead = true;
  kills++;
  addToCombo();
  addPoints(zombie.type.points * getMultiplier(), zombie.x, zombie.y);
  playSound(zombie.type.heavy ? sounds.tankDies : sounds.zombieDies);
  spawnParticles(zombie.x, zombie.y, 12, ["#8fb573", "#66874f", "#8d1b1d"], 140);

  if (zombie.type.heavy) {
    shakeScreen(0.25, 5);
  }

  // The rare gun upgrade is separate from the normal power-ups
  killsSinceUpgrade++;
  const hasBestGun = player.gun === guns.length - 1;
  if (!hasBestGun && Math.random() < upgradeChancePerKill * killsSinceUpgrade) {
    killsSinceUpgrade = 0;
    spawnPickup("gunUpgrade", zombie.x, zombie.y);
  }

  const dropChance =
    Math.min(baseDropChance + dropChancePerKill * killsSinceDrop, maxDropChance) * player.dropBonus;
  if (Math.random() < dropChance) {
    killsSinceDrop = 0;
    spawnPickup(chooseDropType(), zombie.x, zombie.y);
  } else {
    killsSinceDrop++;
  }

  // Last, because the blast can kill more zombies
  if (zombie.type.blastRadius) {
    explode(zombie);
  }
}

// Picks a random power-up type, weighted toward what the player needs:
// - Max Ammo gets likelier as ammo runs low, and never drops above 75% ammo
// - Health never drops at full health, and is twice as likely on the last heart
// - The type that dropped last time can't drop again
function chooseDropType() {
  const ammoLeft = (player.mag + player.reserve) / (getMagSize() + guns[player.gun].maxReserve);

  const weights = {
    maxAmmo: ammoLeft > 0.75 ? 0 : dropWeights.maxAmmo * (1.5 - ammoLeft),
    health: dropWeights.health,
    rapid: dropWeights.rapid,
    piercing: dropWeights.piercing,
  };
  if (player.health === player.maxHealth) {
    weights.health = 0;
  } else if (player.health === 1) {
    weights.health *= 2;
  }
  if (lastDropType) {
    weights[lastDropType] = 0;
  }

  lastDropType = pickWeighted(weights);
  return lastDropType;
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
    timeLeft: type === "gunUpgrade" ? upgradeLifetime : pickupLifetime,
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
  if (type === "gunUpgrade") {
    upgradeGun();
    return;
  }

  if (type === "maxAmmo") {
    refillAmmo();
  } else if (type === "health") {
    player.health = Math.min(player.maxHealth, player.health + 1);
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
// Perks
// =============================================================

// Pauses the game and shows up to three random perks to choose from
function showPerkChoice() {
  const available = Object.keys(perkTypes).filter((name) => getPerkCount(name) < perkTypes[name].max);
  const offered = [];
  while (offered.length < perksOffered && available.length > 0) {
    const index = Math.floor(Math.random() * available.length);
    offered.push(available.splice(index, 1)[0]); // splice removes it, so it can't repeat
  }
  if (offered.length === 0) {
    return; // the player already has everything
  }

  const cards = document.getElementById("perkCards");
  cards.innerHTML = "";
  for (const name of offered) {
    cards.appendChild(createPerkCard(name));
  }
  setMode("perks");
}

function createPerkCard(name) {
  const perk = perkTypes[name];
  const card = document.createElement("button");
  card.className = "perkCard";
  card.innerHTML =
    '<img src="assets/sprites/' + perk.image + '" alt="">' +
    '<span class="perkName">' + perk.name + "</span>" +
    "<span>" + perk.text + "</span>" +
    '<span class="perkCount">' + getPerkCount(name) + "/" + perk.max + " taken</span>";
  card.addEventListener("click", function () {
    pickPerk(name);
  });
  return card;
}

function getPerkCount(name) {
  return player.perks[name] || 0;
}

// Gives the player a perk and carries on with the game
function pickPerk(name) {
  if (mode !== "perks" || modeTime < perkPickDelay) {
    return;
  }
  player.perks[name] = getPerkCount(name) + 1;
  perkTypes[name].apply();
  playSound(sounds.perkSelect);
  setMode("playing");
  showBanner(perkTypes[name].name, "#ffd166");
}

// =============================================================
// Bosses
// =============================================================

// Every boss is a state machine: it is always in exactly one state, and
// each state decides what to do and which state comes next. This part is
// shared by all of them, and each boss has its own section below.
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
//
// To add one, give it an entry here and name it as a level's boss.
// - contactDamage: hearts lost by touching it
// - weakStates: the states where its weak spot can be hit
// - stateSounds: sounds that play when it switches to a state
// - drawGround: optional, drawn underneath all of the characters
const bossTypes = {
  brute: {
    name: "THE BRUTE",
    health: bruteHealth,
    radius: bruteRadius,
    points: 1000,
    contactDamage: bruteDamage,
    weakStates: ["stunned"],
    stateSounds: { windup: sounds.bruteChargeUp },
    groanSound: sounds.bruteGroan,
    dieSound: sounds.bruteDies,
    deathColors: ["#7d8597", "#7a9c5c", "#8d1b1d"],
    update: updateBrute,
    draw: drawBrute,
    getWeakSpot: getBruteWeakSpot,
    getHint: getBruteHint,
  },
  gravedigger: {
    name: "THE GRAVEDIGGER",
    health: diggerHealth,
    radius: diggerRadius,
    points: 2000,
    contactDamage: 1,
    weakStates: ["winded", "stunned"],
    stateSounds: { throw: sounds.diggerThrow, dig: sounds.diggerDig },
    groanSound: sounds.diggerGroan,
    dieSound: sounds.diggerDies,
    deathColors: ["#5a3a8a", "#e9e4d0", "#ffc400"],
    update: updateGravedigger,
    draw: drawGravedigger,
    drawGround: drawGravediggerGround,
    getWeakSpot: getLantern,
    getHint: getGravediggerHint,
  },
};

// Brings out the current level's boss
function spawnBoss() {
  const type = bossTypes[levels[levelIndex].boss];
  boss = {
    type: type,
    x: arenaWidth / 2,
    y: -40, // just above the arena
    radius: type.radius,
    health: type.health,
    state: "enter",
    stateTime: 0, // seconds spent in this state
    facingLeft: false,
    hitFlash: 0,
    chargeDirection: { x: 0, y: 1 }, // only used by the Brute
    underground: false, // only used by the Gravedigger
    hasThrown: false, // the same
  };
}

// Switches the boss to a new state. Being stunned has its own sound.
function setBossState(state) {
  boss.state = state;
  boss.stateTime = 0;

  if (boss.type.stateSounds[state]) {
    playSound(boss.type.stateSounds[state]);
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
    boss.y += bossEnterSpeed * dt;
    if (boss.y >= boss.radius + 10) {
      setBossState("chase");
    }
  } else {
    boss.type.update(dt);
  }

  if (!boss.underground && circlesTouch(boss, player)) {
    hurtPlayer(boss.type.contactDamage);
  }
}

// True while there is a boss and its weak spot can be hit
function isWeakSpotOpen() {
  return boss !== null && boss.type.weakStates.includes(boss.state);
}

// Takes health from the boss, and ends the level when it runs out.
// (x, y) is where it was hit.
function hurtBoss(damage, x, y) {
  // The same slash or bullet may have just set off an exploder that killed
  // the player. Dying comes first, so the boss can't be beaten after that.
  if (mode !== "playing") {
    return;
  }
  boss.health -= damage;
  boss.hitFlash = 0.08;
  playSound(sounds.weakSpotHit);
  spawnParticles(x, y, 8, ["#ffea00", "#ff5c5c", "#8d1b1d"], 160);

  if (boss.health <= 0) {
    kills++;
    addToCombo();
    addPoints(boss.type.points, boss.x, boss.y);
    stopBruteStunnedSound();
    playSound(boss.type.dieSound);
    spawnParticles(boss.x, boss.y, 60, boss.type.deathColors, 260);
    shakeScreen(0.6, 10);
    boss = null;
    completeLevel();
  }
}

// =============================================================
// Boss: the Brute
// =============================================================

// The Brute's states:
//
//   enter -> chase -> windup -> charge --hit a tree--> stunned -> recover -> chase
//                                      \--hit a wall-------------> recover -> chase
//
// If no trees are left, hitting a wall stuns it too.

// Runs the Brute's current state for one frame
function updateBrute(dt) {
  if (boss.state === "chase") {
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

// Where a boss's weak spot is, given its position in the picture when
// facing right. It is mirrored when the boss faces left.
function getSpotOnSprite(offset) {
  return {
    x: boss.x + (boss.facingLeft ? -offset.x : offset.x),
    y: boss.y + offset.y,
    radius: weakSpotRadius,
  };
}

// The crack in the armor on the Brute's back
function getBruteWeakSpot() {
  return getSpotOnSprite(bruteWeakSpot);
}

// =============================================================
// Boss: the Gravedigger
// =============================================================

//   Name:              The Gravedigger
//   Level:             2, The Graveyard
//   Look:              a tall skeleton in a purple coat and top hat, with a
//                      shovel and a lantern that flares up when he is out of breath
//   Health:            30
//   Movement:          walks slowly, then digs and chases underground
//   Attacks:           throws a fan of bones (shakes with a "!" first), and
//                      bursts out of the ground (a red circle shows where)
//   Weak point / rule: his lantern, only while he is out of breath after
//                      bursting out. Bursting out into a gravestone stuns
//                      him for about twice as long, but breaks the stone.
//   Minions:           basic zombies and runners
//   Screen shake on:   bursting out, breaking a gravestone
//
// His states:
//
//   enter -> chase -> throw -> dig -> burrow -> warn --hit a gravestone--> stunned -> recover -> chase
//                                                    \--missed------------> winded --> recover -> chase

// Runs the Gravedigger's current state for one frame
function updateGravedigger(dt) {
  if (boss.state === "chase") {
    boss.facingLeft = player.x < boss.x;
    walkToward(boss, player, diggerWalkSpeed, dt);
    keepInsideArena(boss);
    if (boss.stateTime >= diggerWalkTime) {
      boss.hasThrown = false;
      setBossState("throw");
    }
  } else if (boss.state === "throw") {
    // Stand still as a warning, throw, then wait a moment before digging
    if (!boss.hasThrown) {
      boss.facingLeft = player.x < boss.x;
    }
    if (!boss.hasThrown && boss.stateTime >= diggerThrowWarning) {
      boss.hasThrown = true;
      throwBones();
    }
    if (boss.stateTime >= diggerThrowWarning * 2) {
      setBossState("dig");
    }
  } else if (boss.state === "dig") {
    spawnParticles(boss.x, boss.y + 30, 1, diggerDirtColors, 120);
    if (boss.stateTime >= diggerSinkTime) {
      boss.underground = true;
      setBossState("burrow");
    }
  } else if (boss.state === "burrow") {
    // Goes straight toward the player, passing under gravestones. Moving no
    // further than the distance left stops it from jittering around them.
    const direction = directionTo(boss, player);
    const travel = Math.min(diggerBurrowSpeed * dt, distance(boss, player));
    boss.x += direction.x * travel;
    boss.y += direction.y * travel;
    keepInsideArena(boss);
    spawnParticles(boss.x, boss.y, 1, diggerDirtColors, 90);
    if (boss.stateTime >= diggerBurrowTime) {
      setBossState("warn"); // stays in this spot from now on
    }
  } else if (boss.state === "warn") {
    if (boss.stateTime >= diggerWarnTime) {
      burstOut();
    }
  } else if (boss.state === "winded") {
    if (boss.stateTime >= diggerWindedTime) {
      setBossState("recover");
    }
  } else if (boss.state === "stunned") {
    if (boss.stateTime >= diggerStunTime) {
      setBossState("recover");
    }
  } else if (boss.state === "recover") {
    if (boss.stateTime >= diggerRecoverTime) {
      setBossState("chase");
    }
  }
}

// Throws a fan of bones, with the middle one going straight at the player
function throwBones() {
  const aim = directionTo(boss, player);
  for (let i = 0; i < boneCount; i++) {
    const angle = (i - (boneCount - 1) / 2) * boneSpread;
    bones.push({ x: boss.x, y: boss.y, radius: boneRadius, direction: rotate(aim, angle), spin: 0, dead: false });
  }
}

// Moves the bones. Gravestones block them, so they can be used as cover.
function updateBones(dt) {
  for (const bone of bones) {
    bone.x += bone.direction.x * boneSpeed * dt;
    bone.y += bone.direction.y * boneSpeed * dt;
    bone.spin += 12 * dt;

    const outside = bone.x < 0 || bone.x > arenaWidth || bone.y < 0 || bone.y > arenaHeight;
    if (outside) {
      bone.dead = true;
    } else if (trees.some((tree) => circlesTouch(bone, tree))) {
      bone.dead = true;
      spawnParticles(bone.x, bone.y, 5, ["#f0e6d2", "#aab2c4"], 100);
    } else if (circlesTouch(bone, player)) {
      bone.dead = true;
      hurtPlayer(boneDamage);
    }
  }
  bones = bones.filter((bone) => !bone.dead);
}

// Comes out of the ground, hurting the player if they are still in the
// circle. Hitting a gravestone on the way up breaks it and stuns him.
function burstOut() {
  boss.underground = false;
  boss.facingLeft = player.x < boss.x;
  playSound(sounds.diggerErupt);
  shakeScreen(0.35, 8);
  spawnParticles(boss.x, boss.y, 45, diggerDirtColors, 280);

  const blast = { x: boss.x, y: boss.y, radius: diggerBlastRadius };
  const hitStone = trees.find((tree) => circlesTouch(blast, tree));
  if (hitStone) {
    smashTree(hitStone);
  }
  setBossState(hitStone ? "stunned" : "winded");

  if (circlesTouch(blast, player)) {
    hurtPlayer(diggerBlastDamage);
  }
}

// The lantern he holds out in front of him
function getLantern() {
  return getSpotOnSprite(lanternOffset);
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

// Moves particles and floating points, and shakes the screen. Runs in every mode, so explosions
// finish behind the win and lose screens.
function updateEffects(dt) {
  for (const particle of particles) {
    particle.x += particle.velocityX * dt;
    particle.y += particle.velocityY * dt;
    particle.life -= dt;
  }
  particles = particles.filter((particle) => particle.life > 0);

  for (const text of floatingTexts) {
    text.y -= 32 * dt;
    text.life -= dt;
  }
  floatingTexts = floatingTexts.filter((text) => text.life > 0);

  for (const copy of player.trail) {
    copy.life -= dt;
  }
  player.trail = player.trail.filter((copy) => copy.life > 0);

  shake.time = Math.max(0, shake.time - dt);
  if (shake.time > 0) {
    const x = random(-shake.strength, shake.strength);
    const y = random(-shake.strength, shake.strength);
    arenaElement.style.transform = "translate(" + x + "px, " + y + "px)";
  } else {
    arenaElement.style.transform = "none";
  }
}

// A weak shake never cuts a stronger one short
function shakeScreen(time, strength) {
  if (shake.time > 0 && shake.strength > strength) {
    return;
  }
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
  for (const name in screens) {
    screens[name].classList.toggle("hidden", name !== newMode);
  }
  updateMusic();
}

// Starts a brand-new run: a fresh player with no perks and the first gun,
// no score or combo, and back to level 1
function resetGame() {
  player = createPlayer();
  particles = [];
  floatingTexts = [];
  kills = 0;
  score = 0;
  combo = 0;
  comboTimer = 0;
  bestCombo = 0;
  killsSinceUpgrade = 0;
  killsSinceDrop = 0;
  lastDropType = null;
  seenTypes = new Set();
  loadLevel(0);
}

// Clears the arena and builds a level's map. Everything that carries over
// between levels is left alone: perks, gun, ammo, score and best combo.
function loadLevel(index) {
  levelIndex = index;
  zombies = [];
  bullets = [];
  pickups = [];
  bones = [];
  boss = null;
  wave.number = 1;
  emergencyAmmoTimer = 0;
  zombieHint = { text: "", timeLeft: 0 };
  groanTimer = random(groanMinDelay, groanMaxDelay);
  bossGroanTimer = random(bossGroanMinDelay, bossGroanMaxDelay);
  stopBruteStunnedSound();

  player.x = arenaWidth / 2;
  player.y = arenaHeight / 2;
  player.health = player.maxHealth;
  player.dashTimer = 0;
  player.trail = [];

  for (const level of levels) {
    arenaElement.classList.toggle(level.arenaClass, level === levels[index]);
  }
  buildTrees();
}

// Called when a boss dies. Shows the level complete screen, or wins the
// game if that was the last level.
function completeLevel() {
  // Don't lose a rare gun upgrade that is still on the ground
  for (const pickup of pickups) {
    if (pickup.type === "gunUpgrade") {
      upgradeGun();
    }
  }
  pickups = [];

  if (levelIndex === levels.length - 1) {
    endGame("won");
    return;
  }
  document.getElementById("levelTitle").textContent = "LEVEL " + (levelIndex + 1) + " COMPLETE";
  document.getElementById("nextLevel").textContent = "Next: " + levels[levelIndex + 1].name;
  fillInStats();
  bannerElement.classList.remove("show");
  setMode("levelComplete");
}

function startNextLevel() {
  loadLevel(levelIndex + 1);
  setMode("playing");
  startWave(1);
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

// True once the win, lose or level complete screen has been up for a moment. Without this,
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

// Fills in the end screen text and shows it. result is "won" or "lost".
function endGame(result) {
  document.getElementById("loseWave").textContent =
    "You made it to level " + (levelIndex + 1) + ", wave " + wave.number + " of " + totalWaves + ".";
  fillInStats();
  bannerElement.classList.remove("show");
  setMode(result);
}

// Fills in the score lines on the win, lose and level complete screens
function fillInStats() {
  for (const element of document.querySelectorAll(".stats")) {
    element.textContent =
      "Score: " + formatNumber(score) + ", Best combo: " + bestCombo + ", Zombies killed: " + kills;
  }
}

// Adds commas, so 12450 becomes "12,450"
function formatNumber(number) {
  return number.toLocaleString("en-US");
}

// Plays a screen's sound once it has been up for that sound's delay.
// Leaving the screen before then means it never plays.
function updateScreenSound() {
  const entry = screenSounds[mode];
  if (entry && modeTime >= entry.delay && previousModeTime < entry.delay) {
    playSound(entry.sound);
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
  updateScreenSound();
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
  zombies = zombies.filter((zombie) => !zombie.dead); // exploders that went off
  if (mode !== "playing") {
    return;
  }
  updateGroans(dt);

  updateBoss(dt);
  if (mode !== "playing") {
    return;
  }

  updateBones(dt);
  if (mode !== "playing") {
    return;
  }

  updateCombo(dt);
  zombieHint.timeLeft = Math.max(0, zombieHint.timeLeft - dt);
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

  if (boss && boss.type.drawGround) {
    boss.type.drawGround();
  }
  for (const pickup of pickups) {
    drawPickup(pickup);
  }
  drawTrail();

  // Characters are drawn from top to bottom, so lower (closer) ones
  // overlap the others
  const characters = [{ y: player.y, draw: drawPlayer }];
  for (const zombie of zombies) {
    characters.push({ y: zombie.y, draw: () => drawZombie(zombie) });
  }
  if (boss && !boss.underground) {
    characters.push({ y: boss.y, draw: boss.type.draw });
  }
  characters.sort((a, b) => a.y - b.y);
  for (const character of characters) {
    character.draw();
  }
  drawSlash();

  for (const bullet of bullets) {
    drawBullet(bullet);
  }
  for (const bone of bones) {
    drawBone(bone);
  }
  for (const particle of particles) {
    drawParticle(particle);
  }
  for (const text of floatingTexts) {
    ctx.globalAlpha = Math.min(1, (text.life / floatingTextTime) * 2);
    drawText(text.text, text.x + 1, text.y + 1, 15, "#15120f");
    drawText(text.text, text.x, text.y, 15, "#ffd166");
    ctx.globalAlpha = 1;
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
// its shape. Used for white hit flashes, the dash trail and the Brute's red
// wind-up glow.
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

// Draws the faint copies of the player left behind by a dash
function drawTrail() {
  for (const copy of player.trail) {
    ctx.globalAlpha = (copy.life / trailTime) * 0.4;
    drawSprite(sprites.player, copy.x, copy.y, copy.flip, "#6fd6ff");
  }
  ctx.globalAlpha = 1;
}

// Draws the melee slash: a white curved slice that fades out
function drawSlash() {
  if (player.slashTimer <= 0) {
    return;
  }
  const reach = player.meleeReach;
  const tipX = Math.cos(meleeHalfAngle) * reach;
  const tipY = Math.sin(meleeHalfAngle) * reach;

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(Math.atan2(player.slashAim.y, player.slashAim.x));
  ctx.globalAlpha = player.slashTimer / slashShowTime;
  ctx.fillStyle = "#ffffff";
  // The outside edge is part of a circle, and the inside edge is a flatter
  // curve between the same two tips
  ctx.beginPath();
  ctx.arc(0, 0, reach, -meleeHalfAngle, meleeHalfAngle);
  ctx.lineTo(tipX, tipY);
  ctx.quadraticCurveTo(reach * 0.85, 0, tipX, -tipY);
  ctx.fill();
  ctx.restore();
}

// Draws the player and their gun, slightly see-through while dashing. The
// player blinks after being hit by skipping every other tenth of a second.
function drawPlayer() {
  const dashing = player.dashTimer > 0;
  // A dash also gives a moment of safe time, but shouldn't cause blinking
  const blinking = player.invulnerableTimer > dashSafeTime && !dashing && mode === "playing";
  if (blinking && Math.floor(player.invulnerableTimer * 10) % 2 === 0) {
    return;
  }

  const gunImage = guns[player.gun].image;
  ctx.globalAlpha = dashing ? 0.6 : 1;
  drawShadow(player.x, player.y + 16, 24);
  drawSprite(sprites.player, player.x, player.y, player.aim.x < 0);

  // The gun is drawn separately so it can rotate to follow the mouse
  ctx.save();
  ctx.translate(player.x, player.y + 5);
  ctx.rotate(Math.atan2(player.aim.y, player.aim.x));
  if (player.aim.x < 0) {
    ctx.scale(1, -1); // stops the gun from being upside down when facing left
  }
  if (isLoaded(gunImage)) {
    ctx.drawImage(gunImage, 6, -3, 16, 5);
  }
  if (player.flashTimer > 0 && isLoaded(muzzleFlashImage)) {
    ctx.drawImage(muzzleFlashImage, 22, -5, 9, 9);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Draws a zombie with its type's picture, flashing white when it is hit
function drawZombie(zombie) {
  const sprite = sprites[zombie.type.sprite];
  const width = zombie.radius * 2;
  drawShadow(zombie.x, zombie.y + zombie.radius + 4, width);
  drawSprite(sprite, zombie.x, zombie.y, player.x < zombie.x, zombie.hitFlash > 0 ? "#ffffff" : null);
}

// Draws a spinning bone: a bar with two knobs at each end
function drawBone(bone) {
  ctx.save();
  ctx.translate(bone.x, bone.y);
  ctx.rotate(bone.spin);
  ctx.fillStyle = "#f0e6d2";
  ctx.fillRect(-7, -2, 14, 4);
  ctx.fillRect(-10, -5, 5, 4);
  ctx.fillRect(-10, 1, 5, 4);
  ctx.fillRect(5, -5, 5, 4);
  ctx.fillRect(5, 1, 5, 4);
  ctx.restore();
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

  const image = pickup.type === "gunUpgrade" ? upgradePickup.image : powerupTypes[pickup.type].image;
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

function drawBrute() {
  drawShadow(boss.x, boss.y + 36, 60);

  if (boss.state === "windup") {
    drawBruteWindup();
    return;
  }

  if (isWeakSpotOpen()) {
    drawOpenBoss("boss");
    drawStars(12, -44);
    return;
  }
  drawSprite(sprites.boss, boss.x, boss.y, boss.facingLeft);
}

// Draws the Brute shaking and glowing red before a charge
function drawBruteWindup() {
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

// Draws the Gravedigger. While he digs he slides down behind a line in the
// ground, so he looks like he is sinking into it.
function drawGravedigger() {
  if (boss.state === "dig") {
    const depth = (boss.stateTime / diggerSinkTime) * 92;
    ctx.save();
    ctx.beginPath();
    ctx.rect(boss.x - 60, boss.y - 60, 120, 105);
    ctx.clip();
    drawSprite(sprites.gravedigger, boss.x, boss.y + depth, boss.facingLeft);
    ctx.restore();
    return;
  }

  const aboutToThrow = boss.state === "throw" && !boss.hasThrown;
  const x = boss.x + (aboutToThrow ? random(-2, 2) : 0);
  drawShadow(boss.x, boss.y + 45, 54);
  if (isWeakSpotOpen()) {
    drawOpenBoss("gravedigger");
  } else {
    drawSprite(sprites.gravedigger, x, boss.y, boss.facingLeft);
  }

  if (aboutToThrow) {
    // Near the top wall there is no room above him, so it goes below
    const textY = boss.y < 110 ? boss.y + 64 : boss.y - 62;
    drawText("!", boss.x + 2, textY + 2, 34, "#15120f");
    drawText("!", boss.x, textY, 34, "#ff5c5c");
  }
  if (boss.state === "stunned") {
    drawStars(8, -46);
  }
}

// Draws the mound of dirt above him while he is underground, and the red
// circle that fills up to show where he is about to burst out
function drawGravediggerGround() {
  if (!boss.underground) {
    return;
  }

  if (boss.state === "warn") {
    const progress = Math.min(1, boss.stateTime / diggerWarnTime);
    ctx.fillStyle = "rgba(229, 56, 59, 0.3)";
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, diggerBlastRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e5383b";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, diggerBlastRadius * progress, 0, Math.PI * 2);
    ctx.fill();
  }

  const x = Math.round(boss.x + random(-1, 1));
  const y = Math.round(boss.y);
  ctx.fillStyle = "#4e2f1a";
  ctx.fillRect(x - 24, y, 48, 12);
  ctx.fillStyle = "#6b4226";
  ctx.fillRect(x - 18, y - 8, 36, 12);
  ctx.fillRect(x - 8, y - 14, 18, 8);
}

// Draws a boss with its weak spot open. The glowing spot is part of the
// stunned picture, and swapping between two versions of it makes it pulse.
function drawOpenBoss(name) {
  const spot = boss.type.getWeakSpot();
  const bright = Math.floor(boss.stateTime * 6) % 2 === 0;

  // Soft light behind the boss, coming from the weak spot
  const glow = ctx.createRadialGradient(spot.x, spot.y, 4, spot.x, spot.y, 42);
  glow.addColorStop(0, "rgba(255, 170, 0, " + (bright ? 0.55 : 0.35) + ")");
  glow.addColorStop(1, "rgba(255, 170, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(spot.x - 42, spot.y - 42, 84, 84);

  const sprite = sprites[name + (bright ? "StunnedGlow" : "Stunned")];
  drawSprite(sprite, boss.x, boss.y, boss.facingLeft, boss.hitFlash > 0 ? "#ffffff" : null);
}

// Draws three stars going around in a flattened circle over the boss's head.
// (headX, headY) is where that is from the boss's center, facing right.
function drawStars(headX, headY) {
  const centerX = boss.x + (boss.facingLeft ? -headX : headX);
  ctx.fillStyle = "#fff3b0";
  for (let i = 0; i < 3; i++) {
    const angle = boss.stateTime * 5 + (i * Math.PI * 2) / 3;
    const x = Math.round(centerX + Math.cos(angle) * 28);
    const y = Math.round(boss.y + headY + Math.sin(angle) * 7);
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
  for (let i = 0; i < player.maxHealth; i++) {
    const file = i < player.health ? "Heart.png" : "Heart_Empty.png";
    hearts += '<img class="heart" src="assets/sprites/' + file + '" alt="">';
  }
  setHtml(document.getElementById("hearts"), hearts);
  setHtml(document.getElementById("waveText"), "Level " + (levelIndex + 1) + " - Wave " + wave.number + "/" + totalWaves);

  const reloading = player.reloadTimer > 0;
  const ammo = document.getElementById("ammoText");
  const ammoLeft = reloading ? "RELOADING" : player.mag + " / " + player.reserve;
  setHtml(ammo, '<span class="gunName">' + guns[player.gun].name + "</span> " + ammoLeft);
  ammo.classList.toggle("reloading", reloading);

  // The dash bar fills up as the dash recovers
  const dashReady = 1 - player.dashWaitTimer / player.dashDelay;
  const dashFill = document.getElementById("dashFill");
  dashFill.style.width = dashReady * 100 + "%";
  dashFill.classList.toggle("ready", dashReady >= 1);

  setHtml(document.getElementById("scoreText"), "SCORE " + formatNumber(score));
  setHtml(document.getElementById("comboText"), getComboHtml());

  const labels = powerupLabel("rapid", player.rapidTimer) + powerupLabel("piercing", player.piercingTimer);
  setHtml(document.getElementById("powerups"), labels);

  document.getElementById("bossBar").classList.toggle("hidden", !boss);
  if (boss) {
    document.getElementById("bossFill").style.width = (boss.health / boss.type.health) * 100 + "%";
    setHtml(document.getElementById("bossName"), boss.type.name);
  }

  const hint = getHint();
  const hintElement = document.getElementById("hint");
  setHtml(hintElement, hint);
  hintElement.classList.toggle("hidden", hint === "");
}

// Returns the tip to show right now, or "" for none. Boss tips stop once
// the player has hit the weak spot, since they have figured it out by then.
function getHint() {
  if (boss && boss.health === boss.type.health) {
    return boss.type.getHint();
  }
  return zombieHint.timeLeft > 0 ? zombieHint.text : "";
}

// These explain how to beat each boss, matching what it is doing right now
function getBruteHint() {
  if (boss.state === "stunned") {
    return "It's stunned! Hit the glowing crack in its back.";
  }
  if (trees.length === 0) {
    return "No trees left! Dodge its charge so it slams into a wall.";
  }
  return "Bullets bounce off its armor. Get a tree between you so its charge smashes into it.";
}

function getGravediggerHint() {
  if (boss.state === "stunned") {
    return "He's stunned! Hit his glowing lantern.";
  }
  if (boss.state === "winded") {
    return "He's out of breath! Hit his glowing lantern, quick!";
  }
  if (boss.state === "warn") {
    return "Get out of the circle!";
  }
  if (trees.length === 0) {
    return "Dodge when he bursts out, then hit his lantern.";
  }
  return "When he digs, lead him to a gravestone. Bursting out into one stuns him.";
}

// Returns the combo lines for the HUD, or "" if there is no combo
function getComboHtml() {
  if (combo < 2) {
    return "";
  }
  let html = "COMBO " + combo + " <b>x" + getMultiplier() + "</b>";
  if (getFireRateBonus() > 0) {
    html += "<br>+" + Math.round(getFireRateBonus() * 100) + "% FIRE RATE";
  }
  return html;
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

  // Holding Space only dashes once
  if (key === " " && mode === "playing") {
    event.preventDefault(); // stops Space from scrolling the page
    if (!event.repeat) {
      tryToDash();
    }
  }

  // 1, 2 and 3 pick a perk card
  if (mode === "perks" && ["1", "2", "3"].includes(key)) {
    const card = document.querySelectorAll(".perkCard")[Number(key) - 1];
    if (card) {
      card.click();
    }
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

// Button 0 is the left button, which shoots. Button 2 is the right button,
// which slashes. Clicks on menus should not do either.
document.addEventListener("mousedown", function (event) {
  if (event.button === 0 && mode === "playing") {
    mouse.down = true;
  }
  if (event.button === 2 && mode === "playing") {
    tryToSlash();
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

// Right click is the melee slash, so stop it from opening the browser menu.
// During play this covers the whole page, since the mouse can be outside the
// arena while aiming.
document.addEventListener("contextmenu", function (event) {
  if (mode === "playing" || arenaElement.contains(event.target)) {
    event.preventDefault();
  }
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

document.getElementById("nextLevelButton").addEventListener("click", function () {
  if (endScreenReady()) {
    startNextLevel();
  }
});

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

// If the browser blocked the menu music on page load, every click or key
// press tries again until it plays. Some keys, like Esc, don't count for the
// browser, so one try isn't enough. This does nothing once music is playing.
document.addEventListener("click", updateMusic);
document.addEventListener("keydown", updateMusic);

// Always let a click through to the menu, even if the music still can't play
soundPromptElement.addEventListener("click", hideSoundPrompt);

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
resetGame();
updateMusic();
requestAnimationFrame(gameLoop);
