/* ============================================================================
   DEAD CENTER - a top-down zombie shooter

   HOW THIS FILE IS ORGANIZED
     1.  CONFIG        all the balance numbers (tweak these first!)
     2.  SPRITES       pixel art made from text
     3.  Page elements
     4.  Game state    variables that change while playing
     5.  Input         keyboard and mouse
     6.  Helpers       small math functions used everywhere
     7.  Map           trees and decorations
     8.  Starting / ending a game
     9.  Player        moving, shooting, reloading, taking damage
     10. Bullets
     11. Zombies and waves
     12. Power-ups
     13. Boss          the Brute and its state machine
     14. Effects       particles, screen shake, banner
     15. Drawing
     16. HUD
     17. Game loop     runs update() and draw() every frame

   UNITS: distances are pixels, times are seconds, speeds are pixels per second.
   Directions are stored as {x, y} with a length of 1 (a "unit vector").
   ========================================================================== */


/* ---------- 1. CONFIG ----------------------------------------------------- */

const CONFIG = {
    arena: { width: 800, height: 600 },
    maxDeltaTime: 0.05,          // longest time step allowed for one frame

    player: {
        speed: 170,
        radius: 12,
        maxHealth: 3,
        invulnerableTime: 1,     // safe time after being hit
    },

    gun: {
        magSize: 8,
        maxReserve: 56,
        fireDelay: 0.28,         // time between shots
        rapidFireDelay: 0.09,    // same, but with the Rapid Fire power-up
        reloadTime: 1.1,
        bulletSpeed: 620,
        bulletRadius: 3,
    },

    zombie: {
        radius: 12,
        baseSpeed: 48,           // speed = baseSpeed + speedPerWave * wave
        speedPerWave: 6,
        damage: 1,
        spawnOffset: 22,         // how far outside the arena they appear
        minSpawnDistance: 130,   // never spawn closer to the player than this
    },

    waves: {
        total: 10,               // the last wave is the boss fight
        baseCount: 4,            // zombies = baseCount + countPerWave * wave
        countPerWave: 3,
        baseSpawnDelay: 1.5,     // delay = baseSpawnDelay - spawnDelayPerWave * wave
        spawnDelayPerWave: 0.12,
        minSpawnDelay: 0.35,
        breakTime: 3,            // rest between waves
    },

    powerups: {
        dropChance: 0.15,
        radius: 12,
        lifetime: 12,
        blinkTime: 3,            // blink during the last few seconds
        duration: 10,            // Rapid Fire and Piercing Rounds
        // If you run completely out of bullets, a Max Ammo appears after this
        // many seconds so a run can never get stuck. Set to Infinity to disable.
        emergencyAmmoDelay: 5,
    },

    boss: {
        health: 15,
        radius: 30,
        damage: 2,
        chaseSpeed: 62,
        chargeSpeed: 430,
        chaseTime: 2.6,
        windupTime: 0.9,
        stunTime: 3.5,
        recoverTime: 0.9,
        weakSpotRadius: 13,
        weakSpotOffset: 25,      // distance from the boss's center to the weak spot
        minionMax: 4,            // regular zombies alive during the fight
        minionDelay: 3,
        minionSpeed: 75,
    },

    treeRadius: 20,
};

// Tree positions. Keep them out of the center, and leave about 100px between
// trees (and 80px from the walls) so the Brute can fit through the gaps.
const TREE_POSITIONS = [
    { x: 140, y: 120 }, { x: 300, y: 145 }, { x: 540, y: 130 }, { x: 680, y: 210 },
    { x: 120, y: 330 }, { x: 250, y: 470 }, { x: 490, y: 480 }, { x: 670, y: 430 },
];


/* ---------- 2. SPRITES ---------------------------------------------------- */

// Each letter in a grid is one "pixel". The palette says what color it is,
// and "." means transparent. All sprites face RIGHT; we flip them to face left.
//
// TO USE AN IMAGE FILE INSTEAD, set `image`, for example:
//     image: loadImage("player.png"),
// It is drawn at the same size as the grid version (grid size x scale).
const SPRITES = {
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

function loadImage(fileName) {
    const image = new Image();
    image.src = fileName;
    return image;
}

// The four power-ups. `letter` is what is drawn on the pickup.
const POWERUPS = {
    maxAmmo:  { name: "MAX AMMO",        letter: "A", color: "#ffd166" },
    health:   { name: "HEALTH PACK",     letter: "+", color: "#ff7b7b" },
    rapid:    { name: "RAPID FIRE",      letter: "R", color: "#ff9f1c" },
    piercing: { name: "PIERCING ROUNDS", letter: "P", color: "#6fd6ff" },
};


/* ---------- 3. PAGE ELEMENTS ---------------------------------------------- */

const getElement = (id) => document.getElementById(id);

const arenaElement = getElement("arena");
const decorElement = getElement("decor");
const treesElement = getElement("trees");
const bannerElement = getElement("banner");
const canvas = getElement("canvas");
const ctx = canvas.getContext("2d");   // ctx has all the drawing commands

// The names here match the values of `mode` below.
const screens = {
    start: getElement("startScreen"),
    won: getElement("winScreen"),
    lost: getElement("loseScreen"),
};


/* ---------- 4. GAME STATE ------------------------------------------------- */

// Which mode are we in? "start", "playing", "won" or "lost".
let mode = "start";
let modeTime = 0;        // seconds spent in the current mode

// These are all reset by startGame().
let player = createPlayer();
let zombies = [];
let bullets = [];
let pickups = [];
let particles = [];
let trees = [];
let boss = null;         // null means there is no boss right now
let kills = 0;
let emergencyAmmoTimer = 0;

let wave = {
    number: 1,
    zombiesToSpawn: 0,   // how many still have to appear this wave
    spawnTimer: 0,
    breakTimer: 0,       // above 0 while resting between waves
};

let shake = { time: 0, strength: 0 };

function createPlayer() {
    return {
        x: CONFIG.arena.width / 2,
        y: CONFIG.arena.height / 2,
        radius: CONFIG.player.radius,
        health: CONFIG.player.maxHealth,
        aim: { x: 1, y: 0 },       // direction the gun points
        invulnerableTimer: 0,
        mag: CONFIG.gun.magSize,
        reserve: CONFIG.gun.maxReserve,
        fireTimer: 0,              // can shoot when this reaches 0
        reloadTimer: 0,            // above 0 while reloading
        flashTimer: 0,             // muzzle flash
        rapidTimer: 0,             // Rapid Fire time left
        piercingTimer: 0,          // Piercing Rounds time left
    };
}


/* ---------- 5. INPUT ------------------------------------------------------ */

const keys = {};                                   // keys.KeyW is true while W is held
const mouse = { pageX: 0, pageY: 0, down: false }; // position in the browser window

window.addEventListener("keydown", (event) => {
    keys[event.code] = true;
    if (event.code === "KeyR" && mode === "playing") startReload();
});
window.addEventListener("keyup", (event) => { keys[event.code] = false; });

window.addEventListener("mousemove", (event) => {
    mouse.pageX = event.clientX;
    mouse.pageY = event.clientY;
});
window.addEventListener("mousedown", (event) => {
    // button 0 is the left button. Clicks on menus should not fire the gun.
    if (event.button === 0 && mode === "playing") mouse.down = true;
});
window.addEventListener("mouseup", (event) => {
    if (event.button === 0) mouse.down = false;
});

// If the player switches windows we never get "keyup", so let go of everything.
window.addEventListener("blur", releaseAllInput);

arenaElement.addEventListener("contextmenu", (event) => event.preventDefault());

screens.start.addEventListener("click", startGame);
screens.won.addEventListener("click", restartGame);
screens.lost.addEventListener("click", restartGame);

function releaseAllInput() {
    for (const code in keys) keys[code] = false;
    mouse.down = false;
}

// Converts the mouse from browser-window coordinates to canvas coordinates.
function getMouseOnCanvas() {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (mouse.pageX - rect.left) * (canvas.width / rect.width),
        y: (mouse.pageY - rect.top) * (canvas.height / rect.height),
    };
}


/* ---------- 6. HELPERS ---------------------------------------------------- */

function random(min, max) {
    return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

// Do two circles overlap? Everything in the game collides as a circle.
function circlesTouch(a, b) {
    return distance(a, b) < a.radius + b.radius;
}

// Unit vector pointing from a to b. If they are at the same spot there is no
// direction, so we return {0, 0} instead of dividing by zero.
function directionTo(a, b) {
    const length = distance(a, b);
    if (length === 0) return { x: 0, y: 0 };
    return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

// Dot product: above 0 when two directions point roughly the same way.
function dot(a, b) {
    return a.x * b.x + a.y * b.y;
}

// If a circle overlaps any tree, move it back to the tree's edge.
function pushOutOfTrees(thing) {
    for (const tree of trees) {
        const minDistance = tree.radius + thing.radius;
        if (distance(tree, thing) >= minDistance) continue;

        let away = directionTo(tree, thing);
        if (away.x === 0 && away.y === 0) away = { x: 0, y: 1 };
        thing.x = tree.x + away.x * minDistance;
        thing.y = tree.y + away.y * minDistance;
    }
}

function keepInsideArena(thing) {
    thing.x = clamp(thing.x, thing.radius, CONFIG.arena.width - thing.radius);
    thing.y = clamp(thing.y, thing.radius, CONFIG.arena.height - thing.radius);
}

// Walk toward a target, sliding around trees. Used by zombies AND the boss.
function walkToward(walker, target, speed, dt) {
    let direction = directionTo(walker, target);

    for (const tree of trees) {
        const touching = distance(walker, tree) < walker.radius + tree.radius + 2;
        const toTree = directionTo(walker, tree);
        if (!touching || dot(direction, toTree) <= 0) continue;

        // We are walking into this tree, so turn 90 degrees and go around it,
        // picking whichever side is closer to where we wanted to go.
        const sideways = { x: -toTree.y, y: toTree.x };
        const side = dot(direction, sideways) >= 0 ? 1 : -1;
        direction = { x: sideways.x * side, y: sideways.y * side };
    }

    walker.x += direction.x * speed * dt;
    walker.y += direction.y * speed * dt;
    pushOutOfTrees(walker);
}


/* ---------- 7. MAP -------------------------------------------------------- */

// Each tree is two things: a <div> you can see, and an object in the `trees`
// array that the game uses for collisions.
function buildTrees() {
    treesElement.innerHTML = "";
    trees = TREE_POSITIONS.map((position) => {
        const element = document.createElement("div");
        element.className = "tree";
        element.style.left = position.x + "px";
        element.style.top = position.y + "px";
        treesElement.appendChild(element);
        return { x: position.x, y: position.y, radius: CONFIG.treeRadius, element: element };
    });
}

// Grass tufts and rocks are only for looks, so nothing needs to track them.
function buildDecorations() {
    for (let i = 0; i < 55; i++) {
        const element = document.createElement("div");
        element.className = i < 42 ? "tuft" : "rock";
        // Snapping to multiples of 4 keeps them on the "pixel" grid.
        element.style.left = Math.round(random(10, CONFIG.arena.width - 22) / 4) * 4 + "px";
        element.style.top = Math.round(random(10, CONFIG.arena.height - 18) / 4) * 4 + "px";
        decorElement.appendChild(element);
    }
}

function smashTree(tree) {
    trees = trees.filter((other) => other !== tree);    // no more collisions
    tree.element.classList.add("smashed");              // CSS plays the animation
    tree.element.addEventListener("animationend", () => tree.element.remove());

    spawnParticles(tree.x, tree.y, 26, ["#5fae45", "#36792d", "#25591f"], 220);
    spawnParticles(tree.x, tree.y, 12, ["#6b4226", "#4e2f1a"], 160);
    shakeScreen(0.4, 9);
}


/* ---------- 8. STARTING / ENDING A GAME ----------------------------------- */

function setMode(newMode) {
    mode = newMode;
    modeTime = 0;
    releaseAllInput();
    // Show the screen that matches the mode ("playing" has none, so all hide).
    for (const name in screens) {
        screens[name].classList.toggle("hidden", name !== newMode);
    }
}

function startGame() {
    player = createPlayer();
    zombies = [];
    bullets = [];
    pickups = [];
    particles = [];
    boss = null;
    kills = 0;
    emergencyAmmoTimer = 0;
    buildTrees();
    setMode("playing");
    startWave(1);
}

// Ignore clicks for a moment, otherwise someone who was still clicking to shoot
// when the game ended would skip straight past the win/lose screen.
function restartGame() {
    if (modeTime > 0.8) startGame();
}

function endGame(result) {
    getElement("loseWave").textContent = `You made it to wave ${wave.number} of ${CONFIG.waves.total}.`;
    for (const element of document.querySelectorAll(".killCount")) {
        element.textContent = `Zombies killed: ${kills}`;
    }
    bannerElement.classList.remove("show");
    setMode(result);
}


/* ---------- 9. PLAYER ----------------------------------------------------- */

function updatePlayer(dt) {
    // Count every timer down toward 0.
    player.invulnerableTimer = Math.max(0, player.invulnerableTimer - dt);
    player.fireTimer = Math.max(0, player.fireTimer - dt);
    player.flashTimer = Math.max(0, player.flashTimer - dt);
    player.rapidTimer = Math.max(0, player.rapidTimer - dt);
    player.piercingTimer = Math.max(0, player.piercingTimer - dt);

    // --- Movement ---
    let moveX = 0;
    let moveY = 0;
    if (keys.KeyA) moveX -= 1;
    if (keys.KeyD) moveX += 1;
    if (keys.KeyW) moveY -= 1;
    if (keys.KeyS) moveY += 1;

    const length = Math.hypot(moveX, moveY);
    if (length > 0) {
        // Dividing by the length stops diagonal movement from being faster.
        player.x += (moveX / length) * CONFIG.player.speed * dt;
        player.y += (moveY / length) * CONFIG.player.speed * dt;
    }
    pushOutOfTrees(player);
    keepInsideArena(player);

    // --- Aiming ---
    const aim = directionTo(player, getMouseOnCanvas());
    if (aim.x !== 0 || aim.y !== 0) player.aim = aim;

    // --- Reloading ---
    if (player.reloadTimer > 0) {
        player.reloadTimer -= dt;
        if (player.reloadTimer <= 0) finishReload();
    }
    if (player.mag === 0) startReload();

    // --- Shooting ---
    if (mouse.down) tryToShoot();
}

function tryToShoot() {
    const rapid = player.rapidTimer > 0;
    const hasAmmo = player.mag > 0 && player.reloadTimer <= 0;

    if (player.fireTimer > 0) return;
    if (!rapid && !hasAmmo) return;      // Rapid Fire never needs ammo

    if (!rapid) player.mag -= 1;
    player.fireTimer = rapid ? CONFIG.gun.rapidFireDelay : CONFIG.gun.fireDelay;
    player.flashTimer = 0.05;

    // Bullets start at the player's center (not the end of the gun) so they
    // can't skip over a zombie that is right on top of the player.
    bullets.push({
        x: player.x,
        y: player.y,
        radius: CONFIG.gun.bulletRadius,
        direction: { x: player.aim.x, y: player.aim.y },
        piercing: player.piercingTimer > 0,
        dead: false,
    });
}

function startReload() {
    if (player.reloadTimer > 0) return;                  // already reloading
    if (player.mag === CONFIG.gun.magSize) return;       // already full
    if (player.reserve === 0) return;                    // nothing left to load
    player.reloadTimer = CONFIG.gun.reloadTime;
}

function finishReload() {
    const amount = Math.min(CONFIG.gun.magSize - player.mag, player.reserve);
    player.mag += amount;
    player.reserve -= amount;
    player.reloadTimer = 0;
}

function hurtPlayer(damage) {
    if (player.invulnerableTimer > 0) return;

    player.health = Math.max(0, player.health - damage);
    player.invulnerableTimer = CONFIG.player.invulnerableTime;
    spawnParticles(player.x, player.y, 12, ["#e5383b", "#8d1b1d"], 150);
    shakeScreen(0.25, 6);

    if (player.health === 0) endGame("lost");
}


/* ---------- 10. BULLETS --------------------------------------------------- */

function updateBullets(dt) {
    for (const bullet of bullets) {
        // A fast bullet could jump right over a zombie in one frame, so we move
        // it in several small steps and check for hits after every step.
        const travel = CONFIG.gun.bulletSpeed * dt;
        const steps = Math.ceil(travel / 5);
        for (let i = 0; i < steps && !bullet.dead; i++) {
            bullet.x += bullet.direction.x * (travel / steps);
            bullet.y += bullet.direction.y * (travel / steps);
            checkBulletHits(bullet);
        }
        if (mode !== "playing") break;     // that bullet just won the game
    }
    bullets = bullets.filter((bullet) => !bullet.dead);
}

function checkBulletHits(bullet) {
    // Left the arena?
    if (bullet.x < 0 || bullet.x > CONFIG.arena.width ||
        bullet.y < 0 || bullet.y > CONFIG.arena.height) {
        bullet.dead = true;
        return;
    }

    // Trees stop every bullet, even piercing ones.
    for (const tree of trees) {
        if (circlesTouch(bullet, tree)) {
            bullet.dead = true;
            spawnParticles(bullet.x, bullet.y, 4, ["#36792d", "#6b4226"], 90);
            return;
        }
    }

    if (boss) {
        // Check the weak spot BEFORE the body. It sticks out of the boss's back,
        // so only shots from behind reach it without hitting armor first.
        if (boss.state === "stunned" && circlesTouch(bullet, getWeakSpot())) {
            bullet.dead = true;
            hurtBoss(bullet);
            return;
        }
        if (circlesTouch(bullet, boss)) {
            bullet.dead = true;            // bounced off the armor: just a spark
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


/* ---------- 11. ZOMBIES AND WAVES ----------------------------------------- */

function startWave(number) {
    wave.number = number;
    wave.breakTimer = 0;

    if (number === CONFIG.waves.total) {
        wave.zombiesToSpawn = 0;
        wave.spawnTimer = CONFIG.boss.minionDelay;
        spawnBoss();
    } else {
        wave.zombiesToSpawn = CONFIG.waves.baseCount + CONFIG.waves.countPerWave * number;
        wave.spawnTimer = 1;       // short pause so the banner can be read
    }
    showBanner("WAVE " + number);
}

function updateWave(dt) {
    // Boss wave: keep a few zombies coming until the boss is dead.
    if (boss) {
        wave.spawnTimer -= dt;
        if (wave.spawnTimer <= 0 && zombies.length < CONFIG.boss.minionMax) {
            spawnZombie(CONFIG.boss.minionSpeed);
            wave.spawnTimer = CONFIG.boss.minionDelay;
        }
        return;
    }

    // Resting between waves.
    if (wave.breakTimer > 0) {
        wave.breakTimer -= dt;
        if (wave.breakTimer <= 0) startWave(wave.number + 1);
        return;
    }

    // Normal wave: spawn zombies one at a time.
    if (wave.zombiesToSpawn > 0) {
        wave.spawnTimer -= dt;
        if (wave.spawnTimer <= 0) {
            spawnZombie(CONFIG.zombie.baseSpeed + CONFIG.zombie.speedPerWave * wave.number);
            wave.zombiesToSpawn -= 1;
            wave.spawnTimer = Math.max(
                CONFIG.waves.minSpawnDelay,
                CONFIG.waves.baseSpawnDelay - CONFIG.waves.spawnDelayPerWave * wave.number
            );
        }
    } else if (zombies.length === 0) {
        wave.breakTimer = CONFIG.waves.breakTime;      // wave cleared!
    }
}

function spawnZombie(speed) {
    // Pick spots until one is a fair distance from the player. The player can
    // only be near one or two edges, so this finds a good spot very quickly.
    let spot;
    do {
        spot = randomEdgePosition();
    } while (distance(spot, player) < CONFIG.zombie.minSpawnDistance);

    zombies.push({
        x: spot.x,
        y: spot.y,
        radius: CONFIG.zombie.radius,
        speed: speed * random(0.9, 1.1),     // a little variety
        dead: false,
    });
}

// A random point just outside one of the four edges.
function randomEdgePosition() {
    const { width, height } = CONFIG.arena;
    const offset = CONFIG.zombie.spawnOffset;
    const edge = Math.floor(Math.random() * 4);
    if (edge === 0) return { x: random(0, width), y: -offset };            // top
    if (edge === 1) return { x: width + offset, y: random(0, height) };    // right
    if (edge === 2) return { x: random(0, width), y: height + offset };    // bottom
    return { x: -offset, y: random(0, height) };                           // left
}

function updateZombies(dt) {
    for (const zombie of zombies) {
        walkToward(zombie, player, zombie.speed, dt);
    }

    // Compare every pair once and push apart the ones that overlap.
    for (let i = 0; i < zombies.length; i++) {
        for (let j = i + 1; j < zombies.length; j++) {
            pushApart(zombies[i], zombies[j]);
        }
    }

    for (const zombie of zombies) {
        if (boss) pushZombieOffBoss(zombie);
        pushOutOfTrees(zombie);
        if (circlesTouch(zombie, player)) hurtPlayer(CONFIG.zombie.damage);
        if (mode !== "playing") return;
    }
}

function pushApart(a, b) {
    const overlap = a.radius + b.radius - distance(a, b);
    if (overlap <= 0) return;

    let direction = directionTo(a, b);
    if (direction.x === 0 && direction.y === 0) direction = { x: 1, y: 0 };

    // Each one moves only part of the way, which looks soft instead of jittery.
    const push = overlap * 0.25;
    a.x -= direction.x * push;
    a.y -= direction.y * push;
    b.x += direction.x * push;
    b.y += direction.y * push;
}

// The Brute is heavy: only the zombie moves.
function pushZombieOffBoss(zombie) {
    const overlap = zombie.radius + boss.radius - distance(zombie, boss);
    if (overlap <= 0) return;
    const away = directionTo(boss, zombie);
    zombie.x += away.x * overlap;
    zombie.y += away.y * overlap;
}

// We only MARK zombies as dead here. Removing items from an array while a loop
// is going through it causes bugs, so update() removes them afterwards.
function killZombie(zombie) {
    zombie.dead = true;
    kills += 1;
    spawnParticles(zombie.x, zombie.y, 12, ["#8fb573", "#66874f", "#8d1b1d"], 140);

    if (Math.random() < CONFIG.powerups.dropChance) {
        const types = Object.keys(POWERUPS);
        const type = types[Math.floor(Math.random() * types.length)];
        spawnPickup(type, zombie.x, zombie.y);
    }
}


/* ---------- 12. POWER-UPS ------------------------------------------------- */

function spawnPickup(type, x, y) {
    const pickup = {
        type: type,
        x: x,
        y: y,
        radius: CONFIG.powerups.radius,
        timeLeft: CONFIG.powerups.lifetime,
    };
    // Make sure it lands somewhere the player can reach and see.
    pushOutOfTrees(pickup);
    keepInsideArena(pickup);
    pickups.push(pickup);
}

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
        player.mag = CONFIG.gun.magSize;
        player.reserve = CONFIG.gun.maxReserve;
        player.reloadTimer = 0;
    } else if (type === "health") {
        player.health = Math.min(CONFIG.player.maxHealth, player.health + 1);
    } else if (type === "rapid") {
        player.rapidTimer = CONFIG.powerups.duration;
    } else if (type === "piercing") {
        player.piercingTimer = CONFIG.powerups.duration;
    }
    showBanner(POWERUPS[type].name, POWERUPS[type].color);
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
    if (emergencyAmmoTimer >= CONFIG.powerups.emergencyAmmoDelay) {
        emergencyAmmoTimer = 0;
        spawnPickup("maxAmmo", random(80, CONFIG.arena.width - 80), random(80, CONFIG.arena.height - 80));
    }
}


/* ---------- 13. BOSS: THE BRUTE ------------------------------------------- */

/* The boss is a "state machine": it is always in exactly ONE state, and each
   state decides what to do and which state comes next.

     enter -> CHASE -> WINDUP -> CHARGE --hit a tree--> STUNNED -> RECOVER -> CHASE
                                       \--hit a wall-------------> RECOVER -> CHASE

   (If no trees are left, hitting a wall stuns it too.)                          */

function spawnBoss() {
    boss = {
        x: CONFIG.arena.width / 2,
        y: -40,                                // just above the arena
        radius: CONFIG.boss.radius,
        health: CONFIG.boss.health,
        state: "enter",
        stateTime: 0,                          // seconds spent in this state
        chargeDirection: { x: 0, y: 1 },
        facingLeft: false,
        hitFlash: 0,
    };
}

function setBossState(state) {
    boss.state = state;
    boss.stateTime = 0;
}

function updateBoss(dt) {
    if (!boss) return;
    boss.stateTime += dt;
    boss.hitFlash = Math.max(0, boss.hitFlash - dt);

    switch (boss.state) {
        case "enter":       // walk onto the map from the top
            boss.y += CONFIG.boss.chaseSpeed * dt;
            if (boss.y >= boss.radius + 10) setBossState("chase");
            break;

        case "chase":
            boss.facingLeft = player.x < boss.x;
            walkToward(boss, player, CONFIG.boss.chaseSpeed, dt);
            keepInsideArena(boss);
            if (boss.stateTime >= CONFIG.boss.chaseTime) {
                setBossState("windup");
                shakeScreen(0.3, 3);           // the roar
            }
            break;

        case "windup":      // stand still and glow red: this is the warning
            boss.facingLeft = player.x < boss.x;
            if (boss.stateTime >= CONFIG.boss.windupTime) {
                // Lock on to where the player is right NOW.
                const direction = directionTo(boss, player);
                if (direction.x !== 0 || direction.y !== 0) boss.chargeDirection = direction;
                setBossState("charge");
            }
            break;

        case "charge":
            updateBossCharge(dt);
            break;

        case "stunned":
            if (boss.stateTime >= CONFIG.boss.stunTime) setBossState("recover");
            break;

        case "recover":
            if (boss.stateTime >= CONFIG.boss.recoverTime) setBossState("chase");
            break;
    }

    if (circlesTouch(boss, player)) hurtPlayer(CONFIG.boss.damage);
}

function updateBossCharge(dt) {
    // Small steps again, for the same reason as the bullets.
    const travel = CONFIG.boss.chargeSpeed * dt;
    const steps = Math.ceil(travel / 5);

    for (let i = 0; i < steps; i++) {
        boss.x += boss.chargeDirection.x * (travel / steps);
        boss.y += boss.chargeDirection.y * (travel / steps);

        // Hit a tree? (The dot check ignores a tree we are moving away from.)
        const hitTree = trees.find((tree) =>
            circlesTouch(boss, tree) && dot(boss.chargeDirection, directionTo(boss, tree)) > 0);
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

    spawnParticles(boss.x, boss.y + 28, 1, ["#94703f", "#7a5a32"], 60);    // dust
}

// Keeps the boss in the arena, and returns true if it ran INTO a wall.
// Just scraping along a wall doesn't count, or hugging a wall would be a free
// way to stop every charge.
function bossHitWall() {
    const oldX = boss.x;
    const oldY = boss.y;
    keepInsideArena(boss);
    const hitSide = boss.x !== oldX && Math.abs(boss.chargeDirection.x) > 0.4;
    const hitTopOrBottom = boss.y !== oldY && Math.abs(boss.chargeDirection.y) > 0.4;
    return hitSide || hitTopOrBottom;
}

// The weak spot is on the boss's back: the opposite side from its charge.
function getWeakSpot() {
    return {
        x: boss.x - boss.chargeDirection.x * CONFIG.boss.weakSpotOffset,
        y: boss.y - boss.chargeDirection.y * CONFIG.boss.weakSpotOffset,
        radius: CONFIG.boss.weakSpotRadius,
    };
}

function hurtBoss(bullet) {
    boss.health -= 1;
    boss.hitFlash = 0.08;
    spawnParticles(bullet.x, bullet.y, 8, ["#ffea00", "#ff5c5c", "#8d1b1d"], 160);
    if (boss.health <= 0) {
        kills += 1;
        spawnParticles(boss.x, boss.y, 60, ["#7d8597", "#7a9c5c", "#8d1b1d"], 260);
        shakeScreen(0.6, 10);
        boss = null;
        endGame("won");
    }
}


/* ---------- 14. EFFECTS --------------------------------------------------- */

// Throw out little squares in random directions.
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

// Runs in every mode, so explosions finish behind the win/lose screen.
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
        arenaElement.style.transform = `translate(${x}px, ${y}px)`;
    } else {
        arenaElement.style.transform = "none";
    }
}

function shakeScreen(time, strength) {
    shake.time = time;
    shake.strength = strength;
}

function showBanner(text, color = "#f0e6d2") {
    bannerElement.textContent = text;
    bannerElement.style.color = color;
    // Trick to replay a CSS animation: remove the class, make the browser
    // notice by reading offsetWidth, then add the class again.
    bannerElement.classList.remove("show");
    void bannerElement.offsetWidth;
    bannerElement.classList.add("show");
}


/* ---------- 15. DRAWING --------------------------------------------------- */

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (mode === "start") return;

    pickups.forEach(drawPickup);

    // Draw characters from top to bottom, so lower (closer) ones overlap others.
    const characters = zombies.map((zombie) => ({ y: zombie.y, draw: () => drawZombie(zombie) }));
    characters.push({ y: player.y, draw: drawPlayer });
    if (boss) characters.push({ y: boss.y, draw: drawBoss });
    characters.sort((a, b) => a.y - b.y);
    characters.forEach((character) => character.draw());

    bullets.forEach(drawBullet);
    particles.forEach(drawParticle);
}

// Draws a sprite centered on x, y. If `solidColor` is given, every pixel uses
// that color instead (used for flashes).
function drawSprite(sprite, x, y, flip = false, solidColor = null) {
    const rows = sprite.grid.length;
    const columns = sprite.grid[0].length;
    const size = sprite.scale;
    const left = Math.round(x - (columns * size) / 2);
    const top = Math.round(y - (rows * size) / 2);

    // Image version, once the file has loaded.
    if (sprite.image && sprite.image.complete && sprite.image.naturalWidth > 0) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;       // keep pixel art sharp
        ctx.translate(left + (columns * size) / 2, top);
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(sprite.image, -(columns * size) / 2, 0, columns * size, rows * size);
        ctx.restore();
        return;
    }

    // Grid version: one fillRect per letter.
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const letter = sprite.grid[row][flip ? columns - 1 - column : column];
            if (letter === ".") continue;
            ctx.fillStyle = solidColor || sprite.palette[letter];
            ctx.fillRect(left + column * size, top + row * size, size, size);
        }
    }
}

function drawShadow(x, y, width) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.fillRect(Math.round(x - width / 2), Math.round(y - 3), width, 6);
}

function drawPlayer() {
    // Blink after being hit: skip drawing every other tenth of a second.
    const blinking = player.invulnerableTimer > 0 && mode === "playing";
    if (blinking && Math.floor(player.invulnerableTimer * 10) % 2 === 0) return;

    drawShadow(player.x, player.y + 16, 24);
    drawSprite(SPRITES.player, player.x, player.y, player.aim.x < 0);

    // The gun is drawn separately so it can rotate to follow the mouse.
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
    drawSprite(SPRITES.zombie, zombie.x, zombie.y, player.x < zombie.x);
}

function drawBullet(bullet) {
    // A short line behind the bullet makes it easier to see.
    ctx.strokeStyle = bullet.piercing ? "#6fd6ff" : "#ffe066";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bullet.x - bullet.direction.x * 10, bullet.y - bullet.direction.y * 10);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
}

function drawPickup(pickup) {
    const aboutToVanish = pickup.timeLeft < CONFIG.powerups.blinkTime;
    if (aboutToVanish && Math.floor(pickup.timeLeft * 6) % 2 === 0) return;

    const info = POWERUPS[pickup.type];
    const x = Math.round(pickup.x);
    const y = Math.round(pickup.y + Math.sin(pickup.timeLeft * 4) * 2);    // bobbing
    ctx.fillStyle = "#15120f";
    ctx.fillRect(x - 13, y - 13, 26, 26);
    ctx.fillStyle = info.color;
    ctx.fillRect(x - 10, y - 10, 20, 20);
    drawText(info.letter, x, y + 1, 18, "#15120f");
}

function drawText(text, x, y, size, color) {
    ctx.font = `bold ${size}px "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawParticle(particle) {
    ctx.globalAlpha = particle.life / particle.maxLife;     // fade out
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

    drawSprite(SPRITES.boss, boss.x, boss.y, boss.facingLeft, boss.hitFlash > 0 ? "#ffffff" : null);

    if (boss.state === "stunned") {
        drawWeakSpot();
        drawStars();
    }
}

function drawBossWindup() {
    // `pulse` swings between 0 and 1 to make the red glow throb.
    const pulse = 0.5 + 0.5 * Math.sin(boss.stateTime * 20);
    const x = boss.x + random(-2, 2);        // shaking with rage

    // Red glow behind the boss.
    const glow = ctx.createRadialGradient(boss.x, boss.y, 10, boss.x, boss.y, 65);
    glow.addColorStop(0, `rgba(255, 30, 30, ${0.5 + pulse * 0.4})`);
    glow.addColorStop(1, "rgba(255, 30, 30, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(boss.x - 65, boss.y - 65, 130, 130);

    // The boss, then a see-through red copy on top.
    drawSprite(SPRITES.boss, x, boss.y, boss.facingLeft);
    ctx.globalAlpha = pulse * 0.6;
    drawSprite(SPRITES.boss, x, boss.y, boss.facingLeft, "#ff1e1e");
    ctx.globalAlpha = 1;

    // Near the top wall there is no room above the boss, so put the text below.
    const textY = boss.y < 130 ? boss.y + 54 : boss.y - 50;
    drawText("ROAR!", boss.x + 2, textY + 2, 26, "#15120f");
    drawText("ROAR!", boss.x, textY, 26, "#ffffff");
}

function drawWeakSpot() {
    const spot = getWeakSpot();
    const pulse = 0.5 + 0.5 * Math.sin(boss.stateTime * 12);

    // Three circles on top of each other: glow, ring, bright middle.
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

// Three stars going around in a flattened circle over the boss's head.
function drawStars() {
    ctx.fillStyle = "#fff3b0";
    for (let i = 0; i < 3; i++) {
        const angle = boss.stateTime * 5 + (i * Math.PI * 2) / 3;
        const x = Math.round(boss.x + Math.cos(angle) * 28);
        const y = Math.round(boss.y - 42 + Math.sin(angle) * 7);
        ctx.fillRect(x - 2, y - 6, 4, 12);      // a plus shape
        ctx.fillRect(x - 6, y - 2, 12, 4);
    }
}


/* ---------- 16. HUD ------------------------------------------------------- */

function updateHud() {
    let hearts = "";
    for (let i = 0; i < CONFIG.player.maxHealth; i++) {
        hearts += `<span class="heart ${i < player.health ? "" : "empty"}">&#9829;</span>`;
    }
    setHtml(getElement("hearts"), hearts);
    setHtml(getElement("waveText"), `Wave ${wave.number}/${CONFIG.waves.total}`);

    const reloading = player.reloadTimer > 0;
    const ammo = getElement("ammoText");
    setHtml(ammo, reloading ? "RELOADING" : `${player.mag} / ${player.reserve}`);
    ammo.classList.toggle("reloading", reloading);

    setHtml(getElement("powerups"),
        powerupLabel("rapid", player.rapidTimer) +
        powerupLabel("piercing", player.piercingTimer));

    getElement("bossBar").classList.toggle("hidden", !boss);
    if (boss) {
        getElement("bossFill").style.width = (boss.health / CONFIG.boss.health) * 100 + "%";
    }
}

function powerupLabel(type, timeLeft) {
    if (timeLeft <= 0) return "";
    const info = POWERUPS[type];
    return `<span class="powerup" style="background:${info.color}">${info.name} ${Math.ceil(timeLeft)}s</span>`;
}

// Only touch the page when something changed. Rebuilding HTML 60 times a
// second for no reason is slow.
function setHtml(element, html) {
    if (element.lastHtml === html) return;
    element.lastHtml = html;
    element.innerHTML = html;
}


/* ---------- 17. GAME LOOP ------------------------------------------------- */

// Moves the whole game forward by dt seconds. After each part we check `mode`,
// because the game may have just been won or lost.
function update(dt) {
    modeTime += dt;
    updateEffects(dt);
    if (mode !== "playing") return;

    updatePlayer(dt);
    updateBullets(dt);
    zombies = zombies.filter((zombie) => !zombie.dead);
    if (mode !== "playing") return;

    updateZombies(dt);
    if (mode !== "playing") return;

    updateBoss(dt);
    if (mode !== "playing") return;

    updatePickups(dt);
    updateWave(dt);
}

let lastTime = 0;

// The browser calls this before every screen refresh. `time` is in milliseconds.
function gameLoop(time) {
    // Delta time (dt) is the seconds since the last frame. Multiplying speeds by
    // dt makes the game run at the same speed on a 60Hz and a 144Hz screen.
    // Capping it stops everything from teleporting after a lag spike.
    const dt = Math.min((time - lastTime) / 1000, CONFIG.maxDeltaTime);
    lastTime = time;

    update(dt);
    draw();
    updateHud();
    requestAnimationFrame(gameLoop);
}

buildDecorations();
buildTrees();
requestAnimationFrame(gameLoop);
