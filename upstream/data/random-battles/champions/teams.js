// Showdown 7aa073fb: data/random-battles/champions/teams.ts, transpiled by scripts/sync-showdown.js. Do not edit.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var stdin_exports = {};
__export(stdin_exports, {
  RandomChampionsTeams: () => RandomChampionsTeams,
  default: () => stdin_default
});
module.exports = __toCommonJS(stdin_exports);
var import_teams = require("../gen9/teams");
var import_dex = require("../../../sim/dex");
const RECOVERY_MOVES = [
  "healorder",
  "milkdrink",
  "moonlight",
  "morningsun",
  "recover",
  "roost",
  "shoreup",
  "slackoff",
  "softboiled",
  "strengthsap",
  "synthesis"
];
const PHYSICAL_SETUP = [
  "bellydrum",
  "bulkup",
  "coil",
  "curse",
  "dragondance",
  "fellstinger",
  "honeclaws",
  "howl",
  "meditate",
  "poweruppunch",
  "swordsdance",
  "tidyup",
  "victorydance"
];
const SPEED_SETUP = [
  "agility",
  "autotomize",
  "flamecharge",
  "raindance",
  "rockpolish",
  "snowscape",
  "sunnyday",
  "trailblaze"
];
const SETUP = [
  "acidarmor",
  "agility",
  "autotomize",
  "bellydrum",
  "bulkup",
  "calmmind",
  "clangoroussoul",
  "coil",
  "cosmicpower",
  "curse",
  "dragondance",
  "fellstinger",
  "flamecharge",
  "growth",
  "honeclaws",
  "howl",
  "irondefense",
  "meditate",
  "nastyplot",
  "noretreat",
  "poweruppunch",
  "quiverdance",
  "raindance",
  "rockpolish",
  "shellsmash",
  "shelter",
  "shiftgear",
  "sunnyday",
  "swordsdance",
  "tailglow",
  "takeheart",
  "tidyup",
  "trailblaze",
  "workup",
  "victorydance"
];
const SPEED_CONTROL = [
  "electroweb",
  "glare",
  "icywind",
  "nuzzle",
  "quash",
  "tailwind",
  "thunderwave",
  "trickroom"
];
const NO_STAB = [
  "acidspray",
  "accelerock",
  "aquajet",
  "bounce",
  "breakingswipe",
  "bulletpunch",
  "chatter",
  "chloroblast",
  "clearsmog",
  "covet",
  "dragontail",
  "doomdesire",
  "electroweb",
  "eruption",
  "explosion",
  "fakeout",
  "feint",
  "fellstinger",
  "flamecharge",
  "flipturn",
  "futuresight",
  "grassyglide",
  "iceshard",
  "icywind",
  "incinerate",
  "infestation",
  "machpunch",
  "meteorbeam",
  "mortalspin",
  "nuzzle",
  "pluck",
  "pursuit",
  "quickattack",
  "rapidspin",
  "reversal",
  "selfdestruct",
  "shadowsneak",
  "skydrop",
  "snarl",
  "snaptrap",
  "strugglebug",
  "suckerpunch",
  "trailblaze",
  "uturn",
  "vacuumwave",
  "voltswitch",
  "watershuriken",
  "waterspout"
];
const HAZARDS = [
  "spikes",
  "stealthrock",
  "stickyweb",
  "toxicspikes"
];
const PROTECT_MOVES = [
  "banefulbunker",
  "burningbulwark",
  "detect",
  "kingsshield",
  "protect",
  "silktrap",
  "spikyshield"
];
const PIVOT_MOVES = [
  "chillyreception",
  "flipturn",
  "partingshot",
  "shedtail",
  "teleport",
  "uturn",
  "voltswitch"
];
const MOVE_PAIRS = [
  ["sleeptalk", "rest"],
  ["protect", "wish"],
  ["leechseed", "substitute"],
  ["reflect", "lightscreen"]
];
const PRIORITY_POKEMON = [
  "golisopod",
  "golisopodmega",
  "mimikyu",
  "palafin",
  "scizor",
  "scizormega"
];
const NO_LEAD_POKEMON = [
  "kingambit"
];
const DOUBLES_NO_LEAD_POKEMON = [
  "basculegion",
  "basculegionf",
  "houndstone"
];
const TYPE_BOOSTING_ITEMS = {
  "Bug": "Silver Powder",
  "Dark": "Black Glasses",
  "Dragon": "Dragon Fang",
  "Electric": "Magnet",
  "Fairy": "Fairy Feather",
  "Fighting": "Black Belt",
  "Fire": "Charcoal",
  "Flying": "Sharp Beak",
  "Ghost": "Spell Tag",
  "Grass": "Miracle Seed",
  "Ground": "Soft Sand",
  "Ice": "Never-Melt Ice",
  "Normal": "Silk Scarf",
  "Poison": "Poison Barb",
  "Psychic": "Twisted Spoon",
  "Rock": "Hard Stone",
  "Steel": "Metal Coat",
  "Water": "Mystic Water"
};
const RESIST_BERRIES = {
  "Bug": "Tanga Berry",
  "Dark": "Colbur Berry",
  "Dragon": "Haban Berry",
  "Electric": "Wacan Berry",
  "Fairy": "Roseli Berry",
  "Fighting": "Chople Berry",
  "Fire": "Occa Berry",
  "Flying": "Coba Berry",
  "Ghost": "Kasib Berry",
  "Grass": "Rindo Berry",
  "Ground": "Shuca Berry",
  "Ice": "Yache Berry",
  "Poison": "Kebia Berry",
  "Psychic": "Payapa Berry",
  "Rock": "Charti Berry",
  "Steel": "Babiri Berry",
  "Water": "Passho Berry"
};
const WEATHER_ROCKS = {
  "Drizzle": "Damp Rock",
  "Drought": "Heat Rock",
  "Sand Stream": "Smooth Rock",
  "Snow Warning": "Icy Rock"
};
const TERRAIN_SEEDS = {
  "electricterrain": "Electric Seed",
  "grassyterrain": "Grassy Seed",
  "mistyterrain": "Misty Seed",
  "psychicterrain": "Psychic Seed"
};
const TERRAIN_ABILITIES = [
  "Electric Surge",
  "Grassy Surge",
  "Misty Surge",
  "Psychic Surge"
];
const BIG_ROOT_MOVES = [
  "aquaring",
  "ingrain",
  "leechseed",
  "strengthsap"
];
class RandomChampionsTeams extends import_teams.RandomTeams {
  randomSets = require("./sets.json");
  randomDoublesSets = require("./doubles-sets.json");
  constructor(format, prng) {
    super(format, prng);
    this.noStab = NO_STAB;
    this.priorityPokemon = PRIORITY_POKEMON;
    this.moveEnforcementCheckers = {
      Bug: (movePool, moves, abilities, types, counter) => {
        if (["Fire", "Steel"].some((m) => types.has(m))) return false;
        return !counter.get("Bug");
      },
      Dark: (movePool, moves, abilities, types, counter) => !counter.get("Dark"),
      Dragon: (movePool, moves, abilities, types, counter) => !counter.get("Dragon"),
      Electric: (movePool, moves, abilities, types, counter) => !counter.get("Electric"),
      Fairy: (movePool, moves, abilities, types, counter) => !counter.get("Fairy"),
      Fighting: (movePool, moves, abilities, types, counter) => !counter.get("Fighting"),
      Fire: (movePool, moves, abilities, types, counter) => !counter.get("Fire"),
      Flying: (movePool, moves, abilities, types, counter, species) => !counter.get("Flying"),
      Ghost: (movePool, moves, abilities, types, counter) => !counter.get("Ghost"),
      Grass: (movePool, moves, abilities, types, counter, species) => !counter.get("Grass") && species.id !== "abomasnowmega" && (species.baseStats.atk >= 100 || movePool.includes("leafstorm") || types.has("Ghost") || abilities.includes("Seed Sower")),
      Ground: (movePool, moves, abilities, types, counter) => !counter.get("Ground"),
      Ice: (movePool, moves, abilities, types, counter) => !counter.get("Ice"),
      Normal: (movePool, moves, abilities, types, counter, species) => !counter.get("Normal") && (movePool.includes("boomburst") || ["Electric", "Fire", "Ghost", "Grass", "Ground"].some((t) => types.has(t)) || species.baseSpecies === "Squawkabilly"),
      Poison: (movePool, moves, abilities, types, counter) => !counter.get("Poison"),
      Psychic: (movePool, moves, abilities, types, counter, species, teamDetails, isLead, isDoubles) => {
        if (["Dark", "Ice"].some((m) => types.has(m))) return false;
        if (["Water", "Steel"].some((m) => types.has(m)) && !isDoubles) return false;
        return !counter.get("Psychic");
      },
      Rock: (movePool, moves, abilities, types, counter, species) => !counter.get("Rock") && species.baseStats.atk >= 80,
      Steel: (movePool, moves, abilities, types, counter, species) => !counter.get("Steel") && species.baseStats.atk >= 60,
      Water: (movePool, moves, abilities, types, counter) => !counter.get("Water")
    };
    this.cachedStatusMoves = this.dex.moves.all().filter((move) => move.category === "Status").map((move) => move.id);
  }
  cullMovePool(types, moves, abilities, counter, movePool, teamDetails, species, isLead, preferredType, role, isDoubles) {
    if (moves.size + movePool.length <= this.maxMoveCount) return;
    if (moves.size === this.maxMoveCount - 2) {
      const unpairedMoves = [...movePool];
      for (const pair of MOVE_PAIRS) {
        if (movePool.includes(pair[0]) && movePool.includes(pair[1])) {
          this.fastPop(unpairedMoves, unpairedMoves.indexOf(pair[0]));
          this.fastPop(unpairedMoves, unpairedMoves.indexOf(pair[1]));
        }
      }
      if (unpairedMoves.length === 1) {
        this.fastPop(movePool, movePool.indexOf(unpairedMoves[0]));
      }
    }
    if (moves.size === this.maxMoveCount - 1) {
      for (const pair of MOVE_PAIRS) {
        if (movePool.includes(pair[0]) && movePool.includes(pair[1])) {
          this.fastPop(movePool, movePool.indexOf(pair[0]));
          this.fastPop(movePool, movePool.indexOf(pair[1]));
        }
      }
    }
    if (teamDetails.stickyWeb) {
      if (movePool.includes("stickyweb")) this.fastPop(movePool, movePool.indexOf("stickyweb"));
      if (moves.size + movePool.length <= this.maxMoveCount) return;
    }
    if (teamDetails.stealthRock) {
      if (movePool.includes("stealthrock")) this.fastPop(movePool, movePool.indexOf("stealthrock"));
      if (moves.size + movePool.length <= this.maxMoveCount) return;
    }
    if (teamDetails.defog || teamDetails.rapidSpin) {
      if (movePool.includes("defog")) this.fastPop(movePool, movePool.indexOf("defog"));
      if (movePool.includes("rapidspin")) this.fastPop(movePool, movePool.indexOf("rapidspin"));
      if (moves.size + movePool.length <= this.maxMoveCount) return;
    }
    if (teamDetails.toxicSpikes) {
      if (movePool.includes("toxicspikes")) this.fastPop(movePool, movePool.indexOf("toxicspikes"));
      if (moves.size + movePool.length <= this.maxMoveCount) return;
    }
    if (teamDetails.spikes && teamDetails.spikes >= 2) {
      if (movePool.includes("spikes")) this.fastPop(movePool, movePool.indexOf("spikes"));
      if (moves.size + movePool.length <= this.maxMoveCount) return;
    }
    if (teamDetails.statusCure) {
      if (movePool.includes("healbell")) this.fastPop(movePool, movePool.indexOf("healbell"));
      if (moves.size + movePool.length <= this.maxMoveCount) return;
    }
    const statusMoves = this.cachedStatusMoves;
    const statusInflictingMoves = ["nuzzle", "thunderwave", "toxic", "willowisp", "yawn"];
    if (isDoubles) {
      const doublesIncompatiblePairs = [
        // In order of decreasing generalizability
        [SPEED_CONTROL, SPEED_CONTROL],
        [SETUP, "helpinghand"],
        [RECOVERY_MOVES, ["healpulse", "lifedew"]],
        ["healpulse", "lifedew"],
        ["coaching", "helpinghand"]
      ];
      for (const pair of doublesIncompatiblePairs) this.incompatibleMoves(moves, movePool, pair[0], pair[1]);
      if (!["Offensive Protect", "Doubles Fast Attacker"].includes(role)) {
        this.incompatibleMoves(moves, movePool, PROTECT_MOVES, "uturn");
      }
    }
    const incompatiblePairs = [
      // These moves don't mesh well with other aspects of the set
      [statusMoves, ["healingwish", "switcheroo", "trick"]],
      [SETUP, PIVOT_MOVES],
      [SETUP, HAZARDS],
      [SETUP, ["defog", "fakeout", "haze", "toxic"]],
      [PHYSICAL_SETUP, PHYSICAL_SETUP],
      [SPEED_SETUP, ["aquajet", "quickattack"]],
      ["curse", ["irondefense", "rapidspin"]],
      ["defog", HAZARDS],
      ["uturn", "trick"],
      ["substitute", PIVOT_MOVES],
      // These attacks are redundant with each other
      [["psychic", "psychicnoise"], ["psyshock", "psychicnoise"]],
      [["scald", "surf", "waterfall"], "hydropump"],
      ["muddywater", "weatherball"],
      ["aquajet", "flipturn"],
      [["gigadrain", "hornleech", "tropkick"], ["leafblade", "leafstorm", "powerwhip", "woodhammer"]],
      ["dazzlinggleam", ["alluringvoice", "moonblast", "playrough"]],
      [["fireblast", "flamethrower", "weatherball", "magmastorm"], ["fierydance", "heatwave", "overheat", "lavaplume"]],
      ["aurasphere", "focusblast"],
      ["closecombat", "drainpunch"],
      [["dragonpulse", "ficklebeam"], "dracometeor"],
      ["thunderbolt", "discharge"],
      ["risingvoltage", "volttackle"],
      ["bodyslam", "doubleedge"],
      ["gunkshot", "sludgewave"],
      ["rockslide", "stoneedge"],
      ["foulplay", "knockoff"],
      // Status move incompatibilities
      [["taunt", "clearsmog"], "encore"],
      ["roar", "yawn"],
      [statusInflictingMoves, "toxicspikes"],
      [statusInflictingMoves, statusInflictingMoves]
    ];
    for (const pair of incompatiblePairs) this.incompatibleMoves(moves, movePool, pair[0], pair[1]);
    if (!types.has("Dark") && preferredType !== "Dark") {
      this.incompatibleMoves(moves, movePool, "knockoff", "suckerpunch");
    }
    if (!types.has("Ice") && preferredType !== "Ice") {
      this.incompatibleMoves(moves, movePool, "icebeam", "icywind");
    }
    if (!isDoubles) {
      if (species.id === "cameruptmega") this.incompatibleMoves(moves, movePool, "ancientpower", "willowisp");
      if (species.id === "rillaboom") this.incompatibleMoves(moves, movePool, "highhorsepower", "knockoff");
    }
  }
  // Generate random moveset for a given species, role, preferred type.
  randomMoveset(types, abilities, teamDetails, species, isLead, movePool, preferredType, role, isDoubles) {
    const moves = /* @__PURE__ */ new Set();
    let counter = this.queryMoves(moves, species, preferredType, abilities);
    this.cullMovePool(
      types,
      moves,
      abilities,
      counter,
      movePool,
      teamDetails,
      species,
      isLead,
      preferredType,
      role,
      isDoubles
    );
    if (movePool.length <= this.maxMoveCount) {
      while (movePool.length) {
        const moveid = this.sample(movePool);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
      return moves;
    }
    const runEnforcementChecker = (checkerName) => {
      if (!this.moveEnforcementCheckers[checkerName]) return false;
      return this.moveEnforcementCheckers[checkerName](
        movePool,
        moves,
        abilities,
        types,
        counter,
        species,
        teamDetails,
        isLead,
        isDoubles,
        preferredType,
        role
      );
    };
    if (species.requiredMove) {
      const move = this.dex.moves.get(species.requiredMove).id;
      counter = this.addMove(
        move,
        moves,
        types,
        abilities,
        teamDetails,
        species,
        isLead,
        movePool,
        preferredType,
        role,
        isDoubles
      );
    }
    if (movePool.includes("facade") && abilities.includes("Guts")) {
      counter = this.addMove(
        "facade",
        moves,
        types,
        abilities,
        teamDetails,
        species,
        isLead,
        movePool,
        preferredType,
        role,
        isDoubles
      );
    }
    for (const moveid of ["auroraveil", "blizzard", "revivalblessing", "stickyweb"]) {
      if (movePool.includes(moveid)) {
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (role === "Bulky Support" && !teamDetails.defog && !teamDetails.rapidSpin) {
      if (movePool.includes("rapidspin")) {
        counter = this.addMove(
          "rapidspin",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
      if (movePool.includes("defog")) {
        counter = this.addMove(
          "defog",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (types.size === 1 && (types.has("Normal") || types.has("Fighting"))) {
      if (movePool.includes("knockoff")) {
        counter = this.addMove(
          "knockoff",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (movePool.includes("irondefense") || movePool.includes("shelter")) {
      if (movePool.includes("bodypress")) {
        counter = this.addMove(
          "bodypress",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (["dragontail", "roar", "whirlwind"].some((m) => movePool.includes(m)) && species.baseStats.spe <= 60) {
      if (movePool.includes("stealthrock") && !teamDetails.stealthRock) {
        counter = this.addMove(
          "stealthrock",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (species.baseSpecies === "Sharpedo") {
      if (movePool.includes("protect")) {
        counter = this.addMove(
          "protect",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (species.id === "aegislash" && role === "Bulky Attacker") {
      if (movePool.includes("kingsshield")) {
        counter = this.addMove(
          "kingsshield",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (species.id === "qwilfish") {
      if (movePool.includes("flipturn")) {
        counter = this.addMove(
          "flipturn",
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (["Bulky Setup", "Wallbreaker", "Doubles Wallbreaker"].includes(role) || this.priorityPokemon.includes(species.id)) {
      const priorityMoves = [];
      for (const moveid of movePool) {
        const move = this.dex.moves.get(moveid);
        const moveType = this.getMoveType(move, species, abilities, preferredType);
        if (types.has(moveType) && move.priority > 0 && (move.basePower || move.basePowerCallback)) {
          priorityMoves.push(moveid);
        }
      }
      if (priorityMoves.length) {
        const moveid = this.sample(priorityMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    for (const type of types) {
      const stabMoves = [];
      for (const moveid of movePool) {
        const move = this.dex.moves.get(moveid);
        const moveType = this.getMoveType(move, species, abilities, preferredType);
        if (!this.noStab.includes(moveid) && (move.basePower || move.basePowerCallback) && type === moveType) {
          stabMoves.push(moveid);
        }
      }
      while (runEnforcementChecker(type)) {
        if (!stabMoves.length) break;
        const moveid = this.sampleNoReplace(stabMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (!counter.get(preferredType)) {
      const stabMoves = [];
      for (const moveid of movePool) {
        const move = this.dex.moves.get(moveid);
        const moveType = this.getMoveType(move, species, abilities, preferredType);
        if (!this.noStab.includes(moveid) && (move.basePower || move.basePowerCallback) && preferredType === moveType) {
          stabMoves.push(moveid);
        }
      }
      if (stabMoves.length) {
        const moveid = this.sample(stabMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (!counter.get("stab")) {
      const stabMoves = [];
      for (const moveid of movePool) {
        const move = this.dex.moves.get(moveid);
        const moveType = this.getMoveType(move, species, abilities, preferredType);
        if (!this.noStab.includes(moveid) && (move.basePower || move.basePowerCallback) && types.has(moveType)) {
          stabMoves.push(moveid);
        }
      }
      if (stabMoves.length) {
        const moveid = this.sample(stabMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (["Bulky Support", "Bulky Attacker", "Bulky Setup"].includes(role)) {
      const recoveryMoves = movePool.filter((moveid) => RECOVERY_MOVES.includes(moveid));
      if (recoveryMoves.length) {
        const moveid = this.sample(recoveryMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (role === "AV Pivot") {
      const pivotMoves = movePool.filter((moveid) => ["uturn", "voltswitch"].includes(moveid));
      if (pivotMoves.length) {
        const moveid = this.sample(pivotMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (role.includes("Setup")) {
      const nonSpeedSetupMoves = movePool.filter((moveid) => SETUP.includes(moveid) && !SPEED_SETUP.includes(moveid));
      if (nonSpeedSetupMoves.length) {
        const moveid = this.sample(nonSpeedSetupMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      } else {
        const setupMoves = movePool.filter((moveid) => SETUP.includes(moveid));
        if (setupMoves.length) {
          const moveid = this.sample(setupMoves);
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
    }
    if (isDoubles) {
      for (const moveid of ["finalgambit", "mortalspin", "shedtail", "followme", "ragepowder"]) {
        if (movePool.includes(moveid)) {
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
      if (role.includes("Protect")) {
        const protectMoves = movePool.filter((moveid) => PROTECT_MOVES.includes(moveid));
        if (protectMoves.length) {
          const moveid = this.sample(protectMoves);
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
      if (role === "Doubles Support") {
        if (movePool.includes("fakeout")) {
          counter = this.addMove(
            "fakeout",
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
      if (role === "Doubles Wallbreaker" || species.baseStats.spe <= 50) {
        if (movePool.includes("trickroom")) {
          counter = this.addMove(
            "trickroom",
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
      if (["Doubles Fast Attacker", "Doubles Support"].includes(role)) {
        const speedControl = movePool.filter((moveid) => SPEED_CONTROL.includes(moveid));
        if (speedControl.length) {
          const moveid = this.sample(speedControl);
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
      if (role === "Doubles Fast Attacker") {
        if (movePool.includes("fakeout")) {
          counter = this.addMove(
            "fakeout",
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        } else {
          const protectMoves = movePool.filter((moveid) => PROTECT_MOVES.includes(moveid));
          if (protectMoves.length) {
            const moveid = this.sample(protectMoves);
            counter = this.addMove(
              moveid,
              moves,
              types,
              abilities,
              teamDetails,
              species,
              isLead,
              movePool,
              preferredType,
              role,
              isDoubles
            );
          }
        }
      }
      if (role === "Doubles Bulky Setup" && !counter.get("setup")) {
        const recoveryMoves = movePool.filter((moveid) => RECOVERY_MOVES.includes(moveid));
        if (recoveryMoves.length) {
          const moveid = this.sample(recoveryMoves);
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
        const protectMoves = movePool.filter((moveid) => PROTECT_MOVES.includes(moveid));
        if (protectMoves.length) {
          const moveid = this.sample(protectMoves);
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
    }
    if (!counter.damagingMoves.size) {
      const attackingMoves = [];
      for (const moveid of movePool) {
        const move = this.dex.moves.get(moveid);
        if (!this.noStab.includes(moveid) && move.category !== "Status") attackingMoves.push(moveid);
      }
      if (attackingMoves.length) {
        const moveid = this.sample(attackingMoves);
        counter = this.addMove(
          moveid,
          moves,
          types,
          abilities,
          teamDetails,
          species,
          isLead,
          movePool,
          preferredType,
          role,
          isDoubles
        );
      }
    }
    if (![
      "AV Pivot",
      "Fast Support",
      "Bulky Support",
      "Bulky Setup",
      "Doubles Bulky Setup",
      "Doubles Support"
    ].includes(role)) {
      if (counter.damagingMoves.size === 1) {
        const currentAttackType = counter.damagingMoves.values().next().value.type;
        const coverageMoves = [];
        for (const moveid of movePool) {
          const move = this.dex.moves.get(moveid);
          const moveType = this.getMoveType(move, species, abilities, preferredType);
          if (!this.noStab.includes(moveid) && (move.basePower || move.basePowerCallback)) {
            if (currentAttackType !== moveType) coverageMoves.push(moveid);
          }
        }
        if (coverageMoves.length) {
          const moveid = this.sample(coverageMoves);
          counter = this.addMove(
            moveid,
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
    }
    while (moves.size < this.maxMoveCount && movePool.length) {
      const moveid = this.sample(movePool);
      counter = this.addMove(
        moveid,
        moves,
        types,
        abilities,
        teamDetails,
        species,
        isLead,
        movePool,
        preferredType,
        role,
        isDoubles
      );
      for (const pair of MOVE_PAIRS) {
        if (moveid === pair[0] && movePool.includes(pair[1])) {
          counter = this.addMove(
            pair[1],
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
        if (moveid === pair[1] && movePool.includes(pair[0])) {
          counter = this.addMove(
            pair[0],
            moves,
            types,
            abilities,
            teamDetails,
            species,
            isLead,
            movePool,
            preferredType,
            role,
            isDoubles
          );
        }
      }
    }
    return moves;
  }
  shouldCullAbility(ability, types, moves, abilities, counter, teamDetails, species) {
    switch (ability) {
      case "Chlorophyll":
      case "Solar Power":
        return !teamDetails.sun;
      case "Hydration":
      case "Swift Swim":
        return !teamDetails.rain;
      case "Overgrow":
        return !counter.get("Grass");
      case "Sand Force":
      case "Sand Rush":
        return !teamDetails.sand;
      case "Slush Rush":
        return !teamDetails.snow;
      case "Sheer Force":
      case "Skill Link":
        return !counter.get((0, import_dex.toID)(ability));
    }
    return false;
  }
  getAbility(types, moves, abilities, counter, teamDetails, species) {
    if (abilities.length <= 1) return abilities[0];
    if (species.id === "toucannon") {
      if (counter.get("skilllink")) return "Skill Link";
      if (counter.get("sheerforce")) return "Sheer Force";
    }
    if (abilities.includes("Slush Rush") && moves.has("snowscape")) return "Slush Rush";
    const abilityAllowed = [];
    for (const ability of abilities) {
      if (!this.shouldCullAbility(ability, types, moves, abilities, counter, teamDetails, species)) {
        abilityAllowed.push(ability);
      }
    }
    if (abilityAllowed.length >= 1) return this.sample(abilityAllowed);
    if (!abilityAllowed.length) {
      const weatherAbilities = abilities.filter(
        (a) => ["Chlorophyll", "Sand Rush", "Slush Rush", "Solar Power", "Swift Swim"].includes(a)
      );
      if (weatherAbilities.length) return this.sample(weatherAbilities);
    }
    if (abilityAllowed.length >= 1) return this.sample(abilityAllowed);
    return this.sample(abilities);
  }
  getPriorityItem(ability, types, moves, counter, teamDetails, species, isLead, preferredType, role, isDoubles) {
    if (species.requiredItems) return this.sample(species.requiredItems);
    if (species.id === "pikachu") return "Light Ball";
    if (role === "AV Pivot") return "Assault Vest";
    if (["farfetchd", "sirfetchd"].includes(species.id)) return "Leek";
    if (role === "Choice Item user") return "Choice Scarf";
    if (["Cheek Pouch", "Cud Chew", "Emergency Exit", "Harvest", "Ripen"].some((m) => ability === m) || moves.has("bellydrum")) return "Sitrus Berry";
    if (species.id === "alakazam" && this.randomChance(1, 2)) return "Focus Sash";
    if (species.id === "glimmora") return "Focus Sash";
    if (moves.has("dragonenergy")) return "Choice Scarf";
    if (species.id === "rampardos" && role === "Fast Attacker") return "Choice Scarf";
    if (species.id === "ditto" && !isDoubles) return "Choice Scarf";
    if (species.id === "inteleon" && moves.has("focusenergy")) return "Scope Lens";
    if (["switcheroo", "trick"].some((m) => moves.has(m))) {
      if (species.baseStats.spe >= 60 && species.baseStats.spe <= 108 && role !== "Wallbreaker" && !counter.get("priority")) {
        return "Choice Scarf";
      } else {
        return counter.get("Physical") > counter.get("Special") ? "Choice Band" : "Choice Specs";
      }
    }
    if (ability === "Unburden") return moves.has("closecombat") || moves.has("leafstorm") ? "White Herb" : "Sitrus Berry";
    if (moves.has("shellsmash")) return "White Herb";
    if (ability === "Poison Heal" || ability === "Toxic Boost") return "Toxic Orb";
    if (ability === "Guts") return types.has("Fire") ? "Toxic Orb" : "Flame Orb";
    if ((ability === "Magic Guard" || ability === "Sheer Force") && species.id !== "toucannon") return "Life Orb";
    if (moves.has("acrobatics")) return "";
    if (moves.has("auroraveil") || moves.has("lightscreen") && moves.has("reflect")) return "Light Clay";
    if (moves.has("rest") && !moves.has("sleeptalk") && ability !== "Natural Cure" && ability !== "Shed Skin") return "Chesto Berry";
    if (types.has("Normal") && moves.has("doubleedge") && moves.has("fakeout")) return "Silk Scarf";
    if (species.id === "froslass" && moves.has("tripleaxel") || moves.has("populationbomb") || ability === "Hustle" && counter.get("setup") && this.randomChance(1, 2) || species.id === "tsareena" && role === "Offensive Protect") return "Wide Lens";
    if (types.has(preferredType)) return TYPE_BOOSTING_ITEMS[preferredType];
  }
  getDoublesItem(ability, types, moves, counter, teamDetails, species, isLead, preferredType, role) {
    if (role === "Doubles Fast Attacker") return "Focus Sash";
    if (species.baseStats.spe <= 70 && (moves.has("ragepowder") || moves.has("followme"))) return "Rocky Helmet";
    if (role === "Doubles Bulky Setup" && !moves.has("dragondance")) return "Leftovers";
    if (["Offensive Protect", "Doubles Wallbreaker", "Doubles Setup Sweeper"].includes(role)) return "Life Orb";
    return "Sitrus Berry";
  }
  getItem(ability, types, moves, counter, teamDetails, species, isLead, preferredType, role) {
    if ((counter.get("Physical") >= moves.size || counter.get("Physical") >= moves.size - 1 && moves.has("partingshot") && role === "Wallbreaker") && ["dragontail", "fakeout", "firstimpression", "flamecharge", "rapidspin", "trailblaze"].every((m) => !moves.has(m))) {
      const scarfReqs = role !== "Wallbreaker" && (species.baseStats.atk >= 100 || ability === "Huge Power" || ability === "Pure Power") && species.baseStats.spe >= 60 && species.baseStats.spe <= 108 && ability !== "Speed Boost" && !counter.get("priority");
      return scarfReqs && this.randomChance(1, 2) ? "Choice Scarf" : "Choice Band";
    }
    if (counter.get("Special") >= moves.size || counter.get("Special") >= moves.size - 1 && ["flipturn", "healingwish", "uturn"].some((m) => moves.has(m))) {
      const scarfReqs = role !== "Wallbreaker" && species.baseStats.spe >= 60 && species.baseStats.spe <= 108 && ability !== "Speed Boost" && !moves.has("uturn") && !counter.get("priority");
      return scarfReqs && this.randomChance(1, 2) ? "Choice Scarf" : "Choice Specs";
    }
    if (role === "Bulky Setup" && counter.get("speedsetup") && !counter.get("physicalsetup") && counter.get("Status") <= 1) {
      return "Weakness Policy";
    }
    if (!counter.get("Status") && ["Fast Support", "Bulky Support", "Bulky Attacker"].some((m) => role === m)) {
      return "Assault Vest";
    }
    if (["flamecharge", "kingsshield", "nuzzle", "substitute"].some((m) => moves.has(m))) return "Leftovers";
    if (moves.has("outrage") && counter.get("setup")) return "Lum Berry";
    if (moves.has("dragondance") && role === "Bulky Setup") return "Weakness Policy";
    if (ability === "Rough Skin" || ability === "Regenerator" && (role === "Bulky Support" || role === "Bulky Attacker") && species.baseStats.hp + species.baseStats.def >= 180 && this.randomChance(1, 2) || ability !== "Regenerator" && !counter.get("setup") && counter.get("recovery") && species.baseStats.hp + species.baseStats.def > 200 && this.randomChance(1, 2)) return "Rocky Helmet";
    if (role.includes("Bulky")) return "Leftovers";
    if (["Fast Attacker", "Setup Sweeper", "Wallbreaker"].includes(role) && this.dex.getEffectiveness("Rock", species) < 2) return "Life Orb";
    if (role === "Fast Support") {
      if (isLead && !counter.get("recovery") && !counter.get("recoil") && counter.get("hazards")) return "Focus Sash";
      return counter.get("Physical") + counter.get("Special") >= 3 && this.dex.getEffectiveness("Rock", species) < 2 ? "Life Orb" : "Leftovers";
    }
    return "Leftovers";
  }
  randomSet(species, teamDetails = {}, isLead = false, isDoubles = false) {
    const ruleTable = this.dex.formats.getRuleTable(this.format);
    species = this.dex.species.get(species);
    let forme = this.getForme(species);
    const sets = this[`random${isDoubles ? "Doubles" : ""}Sets`][species.id]["sets"];
    const possibleSets = [];
    for (const set2 of sets) possibleSets.push(set2);
    const set = this.sampleIfArray(possibleSets);
    const role = set.role;
    const movePool = [];
    for (const movename of set.movepool) {
      movePool.push(this.dex.moves.get(movename).id);
    }
    const preferredTypes = set.preferredTypes;
    const preferredType = this.sampleIfArray(preferredTypes) || "";
    let ability = "";
    let item = void 0;
    const evs = { hp: 11, atk: 11, def: 11, spa: 11, spd: 11, spe: 11 };
    const ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    const types = new Set(species.types);
    const baseAbilities = set.abilities;
    const abilities = species.battleOnly && !species.requiredAbility ? Object.values(species.abilities) : baseAbilities;
    const moves = this.randomMoveset(
      types,
      abilities,
      teamDetails,
      species,
      isLead,
      movePool,
      preferredType,
      role,
      isDoubles
    );
    const counter = this.queryMoves(moves, species, preferredType, abilities);
    ability = this.getAbility(types, moves, baseAbilities, counter, teamDetails, species);
    if (species.id === "greninjamega" && ability === "Battle Bond") forme = "Greninja-Bond";
    item = this.getPriorityItem(
      ability,
      types,
      moves,
      counter,
      teamDetails,
      species,
      isLead,
      preferredType,
      role,
      isDoubles
    );
    if (item === void 0) {
      if (isDoubles) {
        item = this.getDoublesItem(ability, types, moves, counter, teamDetails, species, isLead, preferredType, role);
      } else {
        item = this.getItem(ability, types, moves, counter, teamDetails, species, isLead, preferredType, role);
      }
    }
    const level = this.getLevel(species, isDoubles);
    const noAttackStatMoves = [...moves].every((m) => {
      const move = this.dex.moves.get(m);
      if (move.damageCallback || move.damage) return true;
      if (move.id === "shellsidearm") return false;
      return move.category !== "Physical" || move.id === "bodypress" || move.id === "foulplay";
    });
    if (noAttackStatMoves && !moves.has("transform") && this.format.mod !== "partnersincrime" && !ruleTable.has("forceofthefallenmod")) {
      evs.atk = 0;
    }
    const srImmunity = ability === "Magic Guard";
    let srWeakness = srImmunity ? 0 : this.dex.getEffectiveness("Rock", species);
    if (["axekick", "highjumpkick", "jumpkick", "supercellslam"].some((m) => moves.has(m))) srWeakness = 2;
    if (species.id === "charizardmegax") srWeakness = 2;
    while (evs.hp > 0) {
      const hp = Math.floor((2 * species.baseStats.hp + ivs.hp + Math.max(2 * evs.hp - 1, 0) + 100) * level / 100) + 10;
      if (moves.has("substitute") && item !== "Leftovers") {
        if (item === "Sitrus Berry" || item === "Salac Berry") {
          if (hp % 4 === 0) break;
        } else {
          if (hp % 4 > 0) break;
        }
      } else if ((moves.has("bellydrum") || moves.has("shedtail")) && item === "Sitrus Berry") {
        if (hp % 2 === 0) break;
      } else {
        if (srWeakness <= 0 || ability === "Regenerator") break;
        if (srWeakness === 1 && (item === "Leftovers" || isDoubles)) break;
        if (item !== "Sitrus Berry" && hp % (4 / srWeakness) > 0) break;
        if (item === "Sitrus Berry" && hp % (4 / srWeakness) === 0) break;
      }
      evs.hp--;
    }
    if (["gyroball", "metalburst", "trickroom"].some((m) => moves.has(m))) evs.spe = 0;
    const shuffledMoves = Array.from(moves);
    this.prng.shuffle(shuffledMoves);
    return {
      name: species.baseSpecies,
      species: forme,
      speciesId: species.id,
      gender: species.baseSpecies === "Greninja" ? "M" : species.gender || (this.random(2) ? "F" : "M"),
      shiny: this.randomChance(1, 1024),
      level,
      moves: shuffledMoves,
      ability,
      evs,
      ivs,
      item,
      role
    };
  }
  /**
   * Checks if the new species is compatible with the other mons currently on the team.
   */
  getPokemonCompatibility(species, pokemon, isDoubles = false) {
    const webSetters = ["ariados", "slurpuff", "araquanid"];
    const screenSetters = [
      "ninetalesalola",
      "abomasnow",
      "abomasnowmega",
      "froslassmega",
      "vanilluxe",
      "aurorus",
      "grimmsnarl",
      "meowstic"
    ];
    const doublesScreenSetters = [...screenSetters, "klefki"];
    const sunSetters = ["charizardmegay", "ninetales", "torkoal"];
    const rainSetters = ["politoed", "pelipper"];
    const sandSetters = ["tyranitar", "tyranitarmega", "hippowdon"];
    const snowSetters = ["ninetalesalola", "abomasnow", "abomasnowmega", "froslassmega", "vanilluxe", "aurorus"];
    const incompatiblePokemon = [
      // These combinations are prevented to avoid double webs or screens.
      [webSetters, webSetters],
      [screenSetters, screenSetters],
      // These Pokemon are incompatible because the presence of one actively harms the other.
      // Screen Cleaner is a bad ability
      ["mrrime", screenSetters],
      // Prevent Dry Skin + sun setting ability
      [["toxicroak", "heliolisk"], sunSetters]
    ];
    const doublesIncompatiblePokemon = [
      // Lightning Rod Electrics
      [["pikachu", "raichu", "manectric"], ["pikachu", "raichu", "manectric"]],
      // These combinations are prevented to avoid double webs or screens.
      [webSetters, webSetters],
      [doublesScreenSetters, doublesScreenSetters],
      // These Pokemon are incompatible because the presence of one actively harms the other.
      // Screen Cleaner is a bad ability
      ["mrrime", doublesScreenSetters],
      // Prevent Dry Skin + sun setting ability
      [["toxicroak", "heliolisk"], sunSetters],
      // Prevent conflicting weather abilities from generating together
      [sunSetters, [...rainSetters, ...sandSetters, ...snowSetters]],
      [rainSetters, [...sandSetters, ...snowSetters]],
      [sandSetters, snowSetters],
      // Prevent conflicting terrain abilities from generating together
      ["pincurchin", ["indeedee", "indeedeef", "rillaboom", "arboliva"]],
      [["rillaboom", "arboliva"], ["indeedee", "indeedeef"]]
    ];
    const incompatibilityList = isDoubles ? doublesIncompatiblePokemon : incompatiblePokemon;
    for (const pair of incompatibilityList) {
      const monsArrayA = Array.isArray(pair[0]) ? pair[0] : [pair[0]];
      const monsArrayB = Array.isArray(pair[1]) ? pair[1] : [pair[1]];
      if (monsArrayB.includes(species.id)) {
        if (pokemon.some((m) => monsArrayA.includes(m.speciesId))) return false;
      }
      if (monsArrayA.includes(species.id)) {
        if (pokemon.some((m) => monsArrayB.includes(m.speciesId))) return false;
      }
    }
    return true;
  }
  randomTeam() {
    this.enforceNoDirectCustomBanlistChanges();
    const seed = this.prng.getSeed();
    const ruleTable = this.dex.formats.getRuleTable(this.format);
    const pokemon = [];
    const isMonotype = !!this.forceMonotype || ruleTable.has("sametypeclause");
    const isDoubles = this.format.gameType !== "singles";
    const typePool = this.dex.types.names().filter((name) => name !== "Stellar");
    const type = this.forceMonotype || this.sample(typePool);
    const baseFormes = {};
    let hasMega = false;
    const typeCount = {};
    const typeComboCount = {};
    const typeWeaknesses = {};
    const typeDoubleWeaknesses = {};
    const teamDetails = {};
    const pokemonList = isDoubles ? Object.keys(this.randomDoublesSets) : Object.keys(this.randomSets);
    const [pokemonPool, baseSpeciesPool] = this.getPokemonPool(type, pokemon, isMonotype, pokemonList);
    while (baseSpeciesPool.length && pokemon.length < this.maxTeamSize) {
      const baseSpecies = this.sampleNoReplace(baseSpeciesPool);
      const currentSpeciesPool = [];
      let canMega = false;
      for (const poke of pokemonPool[baseSpecies]) {
        const species2 = this.dex.species.get(poke);
        if (!hasMega && species2.isMega) canMega = true;
      }
      for (const poke of pokemonPool[baseSpecies]) {
        const species2 = this.dex.species.get(poke);
        if (hasMega && species2.isMega) continue;
        if (canMega && !species2.isMega) continue;
        currentSpeciesPool.push(species2);
      }
      const species = this.sample(currentSpeciesPool);
      if (!species.exists) continue;
      if (baseFormes[species.baseSpecies]) continue;
      if (species.baseSpecies === "Zoroark" && pokemon.length < 1) continue;
      const types = species.types;
      const typeCombo = types.slice().sort().join();
      const weakToFreezeDry = this.dex.getEffectiveness("Ice", species) > 0 || this.dex.getEffectiveness("Ice", species) > -2 && types.includes("Water");
      const limit = (base) => Math.max(1, Math.round(base * this.maxTeamSize / 6));
      if (!isMonotype && !this.forceMonotype) {
        let skip = false;
        for (const typeName of types) {
          if (typeCount[typeName] >= limit(2)) {
            skip = true;
            break;
          }
        }
        if (skip) continue;
        for (const typeName of this.dex.types.names()) {
          if (this.dex.getEffectiveness(typeName, species) > 0) {
            if (!typeWeaknesses[typeName]) typeWeaknesses[typeName] = 0;
            if (typeWeaknesses[typeName] >= limit(3)) {
              skip = true;
              break;
            }
          }
          if (this.dex.getEffectiveness(typeName, species) > 1) {
            if (!typeDoubleWeaknesses[typeName]) typeDoubleWeaknesses[typeName] = 0;
            if (typeDoubleWeaknesses[typeName] >= limit(1)) {
              skip = true;
              break;
            }
          }
        }
        if (skip) continue;
        if (this.dex.getEffectiveness("Fire", species) === 0 && Object.values(species.abilities).filter((a) => ["Dry Skin", "Fluffy"].includes(a)).length) {
          if (!typeWeaknesses["Fire"]) typeWeaknesses["Fire"] = 0;
          if (typeWeaknesses["Fire"] >= limit(3)) continue;
        }
        if (weakToFreezeDry) {
          if (!typeWeaknesses["Freeze-Dry"]) typeWeaknesses["Freeze-Dry"] = 0;
          if (typeWeaknesses["Freeze-Dry"] >= limit(4)) continue;
        }
        if (!this.getPokemonCompatibility(species, pokemon, isDoubles)) continue;
      }
      if (!this.forceMonotype && isMonotype && typeComboCount[typeCombo] >= limit(3)) continue;
      const isLead = (pokemon.length === this.maxTeamSize - 1 || isDoubles && pokemon.length === this.maxTeamSize - 2) && !ruleTable.has("pickedteamsize") && !ruleTable.has("teampreview");
      const set = this.randomSet(species, teamDetails, isLead, isDoubles);
      if (isDoubles && DOUBLES_NO_LEAD_POKEMON.includes(species.id) && isLead || !isDoubles && NO_LEAD_POKEMON.includes(species.id) && isLead) {
        pokemon.push(set);
      } else {
        pokemon.unshift(set);
      }
      if (pokemon.length === this.maxTeamSize) break;
      baseFormes[species.baseSpecies] = 1;
      for (const typeName of types) {
        if (typeName in typeCount) {
          typeCount[typeName]++;
        } else {
          typeCount[typeName] = 1;
        }
      }
      if (typeCombo in typeComboCount) {
        typeComboCount[typeCombo]++;
      } else {
        typeComboCount[typeCombo] = 1;
      }
      for (const typeName of this.dex.types.names()) {
        if (this.dex.getEffectiveness(typeName, species) > 0) {
          typeWeaknesses[typeName]++;
        }
        if (this.dex.getEffectiveness(typeName, species) > 1) {
          typeDoubleWeaknesses[typeName]++;
        }
      }
      if (["Dry Skin", "Fluffy"].includes(set.ability) && this.dex.getEffectiveness("Fire", species) === 0) {
        typeWeaknesses["Fire"]++;
      }
      if (weakToFreezeDry) typeWeaknesses["Freeze-Dry"]++;
      if (this.dex.items.get(set.item).megaStone) hasMega = true;
      if (set.ability === "Drizzle" || set.moves.includes("raindance")) teamDetails.rain = 1;
      if (set.ability === "Drought" || set.moves.includes("sunnyday")) teamDetails.sun = 1;
      if (set.ability === "Sand Stream") teamDetails.sand = 1;
      if (set.ability === "Snow Warning" || set.moves.includes("snowscape") || set.moves.includes("chillyreception")) {
        teamDetails.snow = 1;
      }
      if (set.moves.includes("healbell")) teamDetails.statusCure = 1;
      if (set.moves.includes("spikes") || set.moves.includes("ceaselessedge")) {
        teamDetails.spikes = (teamDetails.spikes || 0) + 1;
      }
      if (set.moves.includes("toxicspikes") || set.ability === "Toxic Debris") teamDetails.toxicSpikes = 1;
      if (set.moves.includes("stealthrock") || set.moves.includes("stoneaxe")) teamDetails.stealthRock = 1;
      if (set.moves.includes("stickyweb")) teamDetails.stickyWeb = 1;
      if (set.moves.includes("defog")) teamDetails.defog = 1;
      if (set.moves.includes("rapidspin") || set.moves.includes("mortalspin")) teamDetails.rapidSpin = 1;
      if (set.moves.includes("auroraveil")) teamDetails.screens = 1;
    }
    if (pokemon.length < this.maxTeamSize && pokemon.length < 12 && !isMonotype) {
      throw new Error(`Could not build a random team for ${this.format} (seed=${seed})`);
    }
    return pokemon;
  }
  /**
   * Picks a Roster Ranch Rumble item. Rules are checked in order and the first one that
   * applies decides the item; an empty string means the Pokemon holds nothing.
   */
  getRRRItem(ability, types, moves, counter, species, evs, nature) {
    const moveData = [...moves].map((m) => this.dex.moves.get(m));
    const attacks = moveData.filter((move) => move.category !== "Status" && !move.damage && !move.damageCallback);
    const countMoves = (filter) => moveData.filter(filter).length;
    const countAttacks = (filter) => attacks.filter(filter).length;
    const countType = (type) => countAttacks((move) => move.type === type);
    const isHighCrit = (move) => (move.critRatio || 1) >= 2;
    const isInaccurate = (move) => move.accuracy !== true && move.accuracy < 100;
    const contactMoves = countMoves((move) => !!move.flags["contact"]);
    const weaknessTo = (type) => {
      if (!this.dex.getImmunity(type, species) || type === "Ground" && ability === "Levitate") return 0;
      return this.dex.getEffectiveness(type, species);
    };
    if (species.id === "pikachu") return "Light Ball";
    if (["farfetchd", "sirfetchd"].includes(species.id)) return "Leek";
    if (species.id === "ditto") return this.sample(["Choice Scarf", "Sitrus Berry"]);
    if (["switcheroo", "trick"].some((m) => moves.has(m))) {
      if (moves.has("thief")) return "";
      if (species.baseStats.spe < 60 || attacks.length <= 1 || ability === "Klutz") return "Iron Ball";
      return "Choice Scarf";
    }
    if (["belch", "stuffcheeks"].some((m) => moves.has(m)) || ["Cheek Pouch", "Cud Chew", "Harvest", "Ripen"].includes(ability) || moves.has("bellydrum") && countAttacks(
      (move) => move.category === "Physical" && !["bodypress", "foulplay"].includes(move.id)
    )) return "Sitrus Berry";
    if (moves.has("fling")) return species.baseStats.spe <= 100 ? "Iron Ball" : "King's Rock";
    if (moves.has("recycle")) return ability === "Regenerator" ? "Eject Button" : "Red Card";
    if (["Magician", "Pickpocket", "Pickup", "Unburden"].includes(ability) || moves.has("acrobatics") && ability !== "Klutz") {
      const terrainMove = [...moves].find((m) => TERRAIN_SEEDS[m]);
      if (terrainMove) return TERRAIN_SEEDS[terrainMove];
      if (moves.has("fakeout")) return "Normal Gem";
      if (moveData.some((move) => Object.values(move.self?.boosts || {}).some((boost) => boost < 0))) return "White Herb";
      if (weaknessTo("Ground") > 0) return "Air Balloon";
      return "Sitrus Berry";
    }
    if (moves.has("thief") || moves.has("acrobatics") && ability === "Klutz") return "";
    if (ability === "Magic Guard") return "Life Orb";
    if (moves.has("lightscreen") && moves.has("reflect") || moves.has("auroraveil") && (ability === "Snow Warning" || moves.has("snowscape"))) return "Light Clay";
    if (species.id === "abomasnow" && ability !== "Snow Warning" && !moves.has("solarbeam")) return "Abomasite";
    if (species.id === "absol") {
      if (ability === "Super Luck" && attacks.some(isHighCrit)) return "Scope Lens";
      if (attacks.some((move) => move.flags["slicing"] || move.type === "Ghost")) return "Absolite Z";
      if (counter.get("Special")) return "Absolite";
    }
    if (species.id === "aerodactyl" && contactMoves >= 2) return "Aerodactylite";
    if (species.id === "aggron") {
      if (countType("Rock") >= 2 || ability === "Rock Head" && counter.get("recoil")) return "Life Orb";
      if (moves.has("heavyslam")) return ability === "Heavy Metal" ? "Life Orb" : "Aggronite";
      if (moves.has("bodypress")) return "Aggronite";
    }
    if (species.id === "alakazam" && attacks.length >= 3) return "Alakazite";
    if (species.id === "altaria" && countType("Normal")) return "Altarianite";
    if (species.id === "ampharos" && countType("Dragon")) return "Ampharosite";
    if (species.id === "audino") return ability === "Regenerator" ? "Leftovers" : "Audinite";
    if (species.id === "banette" && counter.get("Status") >= 2) return "Banettite";
    if (species.id === "barbaracle") {
      if (ability === "Sniper" && countAttacks(isHighCrit) >= 2) return "Scope Lens";
      if (countType("Water") >= 2) return moves.has("shellsmash") ? "White Herb" : "Life Orb";
      if (countType("Fighting") >= 2) return "Barbaracite";
    }
    if (species.id === "baxcalibur" && moves.has("dracometeor")) return "Baxcalibrite";
    if (species.id === "beedrill" && countType("Bug") >= 2) return "Beedrillite";
    if (species.id === "blastoise" && countAttacks((move) => !!move.flags["pulse"]) >= 2) return "Blastoisinite";
    if (species.id === "blaziken" && ability !== "Speed Boost") return "Blazikenite";
    if (species.id === "camerupt" && (counter.get("sheerforce") >= 2 || ["bodypress", "heatcrash", "heavyslam"].some((m) => moves.has(m)))) return "Cameruptite";
    if (species.id === "charizard") {
      if (counter.get("Physical") >= 2 || countType("Dragon")) return "Charizardite X";
      if (moves.has("sunnyday")) return ability === "Solar Power" ? "Life Orb" : "Heat Rock";
      if (!counter.get("Physical") && ability !== "Solar Power") return "Charizardite Y";
    }
    if (species.id === "chesnaught") {
      if (moves.has("trailblaze")) return counter.get("recovery") ? "Rocky Helmet" : "Leftovers";
      if (["gyroball", "irondefense"].some((m) => moves.has(m))) return "Chesnaughtite";
    }
    if (species.id === "chimecho" && (countType("Steel") || moves.has("cosmicpower"))) return "Chimechite";
    if (species.id === "clefable" && (ability === "Cute Charm" || moves.has("airslash"))) return "Clefablite";
    if (species.id === "crabominable" && ability !== "Iron Fist" && counter.get("ironfist")) return "Crabominite";
    if (species.id === "delphox" && moves.has("psychicterrain")) return "Terrain Extender";
    if (species.id === "dragalge" && (moves.has("flipturn") || ability !== "Adaptability")) return "Dragalgite";
    if (species.id === "dragonite" && ability === "Multiscale" && (moves.has("dragondance") || !counter.get("Special"))) {
      return moves.has("outrage") ? "Lum Berry" : "Leftovers";
    }
    if (species.id === "drampa" && moves.has("roost") && ability !== "Berserk") return "Drampanite";
    if (species.id === "eelektross" && (counter.get("Physical") >= 3 || ["bulkup", "coil", "heavyslam"].some((m) => moves.has(m)))) return "Eelektrossite";
    if (species.id === "emboar") {
      if (ability === "Reckless" && counter.get("recoil") >= 2) return "Life Orb";
      if (["bodypress", "heatcrash", "heavyslam"].some((m) => moves.has(m))) return "Emboarite";
    }
    if (species.id === "excadrill") {
      if (ability === "Sand Rush" && moves.has("sandstorm")) return "Life Orb";
      if (moves.has("irondefense") || counter.get("Special") || contactMoves >= 2) return "Excadrite";
    }
    if (species.id === "falinks" && (moves.has("bodypress") || ability !== "Defiant")) return "Falinksite";
    if (species.id === "feraligatr") {
      if (ability === "Sheer Force") {
        return ["breakingswipe", "bulldoze", "chillingwater", "rocktomb", "snarl"].some((m) => moves.has(m)) ? "Feraligite" : "Life Orb";
      }
      if (countType("Normal") || countType("Dragon")) return "Feraligite";
    }
    if (species.id === "froslass") {
      if (moves.has("poltergeist") && moves.has("tripleaxel")) return "Wide Lens";
      if (moves.has("auroraveil")) return "Froslassite";
    }
    if (species.id === "gallade" && ability === "Sharpness" && countAttacks((move) => !!move.flags["slicing"]) >= 2) return "Life Orb";
    if (species.id === "garchomp") {
      if (moves.has("dracometeor")) return "Garchompite Z";
      if (moves.has("sandstorm") && ability !== "Sand Veil") return "Garchompite";
      if (ability === "Rough Skin" && (evs.hp === 32 || evs.def === 32)) return "Rocky Helmet";
    }
    if (species.id === "gardevoir" && (countType("Normal") || ability === "Synchronize")) return "Gardevoirite";
    if (species.id === "medicham" && ability !== "Pure Power") return "Medichamite";
    if (["chandelure", "gallade", "gardevoir", "medicham"].includes(species.id) && moves.has("trickroom")) {
      return evs.spe === 32 ? "Focus Sash" : "Mental Herb";
    }
    if (species.id === "gengar" && ["hypnosis", "perishsong"].some((m) => moves.has(m))) return "Gengarite";
    if (species.id === "glalie" && countType("Normal")) return "Glalitite";
    if (species.id === "glimmora") {
      if (counter.get("Physical") >= 2 || countType("Rock") >= 2) return "Glimmoranite";
      if (ability === "Toxic Debris" && counter.get("Status") >= 2) return "Focus Sash";
    }
    if (species.id === "golisopod") {
      if (countType("Water") >= 2) return "Sitrus Berry";
      if (["bulkup", "endure", "irondefense", "snarl", "strugglebug", "swordsdance"].some((m) => moves.has(m)) || countType("Steel") || !countType("Water")) return "Golisopite";
    }
    if (species.id === "golurk") {
      if (ability === "No Guard" && moveData.some(isInaccurate) || ability === "Iron Fist" && counter.get("ironfist")) return "Life Orb";
      if (contactMoves >= 2 || ability === "Klutz") return "Golurkite";
    }
    if (species.id === "greninja" && ability !== "Protean") return "Greninjite";
    if (species.id === "gyarados" && countType("Dark")) return "Gyaradosite";
    if (species.id === "hawlucha" && (ability === "Limber" || moves.has("bodypress") || countMoves(isInaccurate) >= 2)) return "Hawluchanite";
    if (species.id === "heracross" && (ability === "Swarm" || counter.get("skilllink"))) return "Heracronite";
    if (species.id === "houndoom" && moves.has("sunnyday")) return "Houndoominite";
    if (species.id === "kangaskhan" && countAttacks((move) => ["allAdjacent", "allAdjacentFoes"].includes(move.target)) >= 2) return "Life Orb";
    if (species.id === "lopunny" && ability === "Klutz") return "Lopunnite";
    if (species.id === "lucario") {
      if (moves.has("finalgambit")) return !counter.get("Status") ? "Choice Scarf" : "Lucarionite Z";
      if (countAttacks((move) => types.has(move.type)) >= 2) return "Lucarionite";
      if (moves.has("swordsdance")) return this.randomChance(1, 2) ? "Lucarionite" : "Lucarionite Z";
    }
    if (species.id === "malamar" && ability !== "Contrary" && moves.has("superpower")) return "Malamarite";
    if (species.id === "manectric" && ["charge", "eerieimpulse", "snarl"].some((m) => moves.has(m))) return "Manectite";
    if (species.id === "mawile") {
      if (ability !== "Sheer Force" && counter.get("Physical") >= 2) return "Mawilite";
      if (ability === "Sheer Force" && ["icywind", "rocktomb"].some((m) => moves.has(m))) return "Mawilite";
      if (ability === "Sheer Force" && moves.has("fireblast")) return "Life Orb";
    }
    if (species.id === "meganium" && ["dazzlinggleam", "solarbeam", "synthesis", "weatherball"].some((m) => moves.has(m))) return "Meganiumite";
    if (["meowstic", "meowsticf"].includes(species.id)) {
      if (attacks.length >= 2 && ability === "Keen Eye") return "Meowsticite";
      if (ability === "Prankster" && (attacks.length === 4 || attacks.length === 3 && counter.get("setup"))) return "Meowsticite";
    }
    if (species.id === "metagross" && (contactMoves >= 2 || ability === "Light Metal")) return "Metagrossite";
    if (species.id === "pidgeot" && counter.get("Special") >= 2) return "Pidgeotite";
    if (species.id === "pinsir" && countAttacks((move) => move.type === "Normal" && move.id !== "guillotine")) {
      return "Pinsirite";
    }
    if (species.id === "pyroar" && countType("Fire") >= 2) return "Pyroarite";
    if (species.id === "raichu") {
      if (["risingvoltage", "volttackle"].some((m) => moves.has(m)) || counter.get("Physical") >= 2) return "Raichunite X";
      if (moves.has("zapcannon") || countMoves(isInaccurate) >= 2) return "Raichunite Y";
    }
    if (species.id === "sableye" && (ability !== "Prankster" || attacks.length === 4 || attacks.length === 3 && counter.get("setup"))) return "Sablenite";
    if (species.id === "salamence" && (countType("Normal") >= 2 || !countType("Flying"))) return "Salamencite";
    if (species.id === "sceptile") {
      if (countType("Dragon")) return "Sceptilite";
      if (moves.has("shedtail")) return "Sitrus Berry";
    }
    if (species.id === "scizor" && ability !== "Technician") return "Scizorite";
    if (species.id === "scolipede") {
      if (ability !== "Speed Boost" && evs.spe !== 32) return "Scolipite";
      if (moves.has("irondefense") && !moves.has("batonpass")) return "Scolipite";
    }
    if (species.id === "scovillain" && ability === "Chlorophyll" && moves.has("sunnyday")) return "Life Orb";
    if (species.id === "scrafty" && ability === "Intimidate") return "Scraftinite";
    if (species.id === "sharpedo" && counter.get("strongjaw") >= 2) return "Sharpedonite";
    if (species.id === "skarmory") {
      if (moves.has("swordsdance")) return "Skarmorite";
      if (counter.get("Status") >= 2 || moves.has("bodypress")) return counter.get("recovery") ? "Rocky Helmet" : "Leftovers";
    }
    if (species.id === "slowbro" && (ability !== "Regenerator" || moves.has("bodypress") || counter.get("setup") && moves.has("slackoff"))) return "Slowbronite";
    if (species.id === "staraptor") {
      if (moves.has("finalgambit") && !counter.get("Status")) return "Choice Scarf";
      if (ability === "Reckless" && counter.get("recoil") >= 2) return "Life Orb";
      if (moves.has("closecombat")) return "Staraptite";
    }
    if (species.id === "starmie" && (moves.has("skillswap") || countAttacks((move) => move.category === "Physical" && move.id !== "rapidspin"))) return "Starminite";
    if (species.id === "steelix") {
      if (ability === "Sheer Force" && ["breakingswipe", "rocktomb"].some((m) => moves.has(m))) return "Steelixite";
      if (moves.has("sandstorm")) return "Steelixite";
      if (ability === "Rock Head" && counter.get("recoil")) return "Life Orb";
      if (["bodypress", "heavyslam"].some((m) => moves.has(m))) return "Steelixite";
    }
    if (species.id === "swampert" && ["bulkup", "raindance"].some((m) => moves.has(m))) return "Swampertite";
    if (species.id === "tyranitar" && (ability !== "Sand Stream" || moves.has("bodypress"))) return "Tyranitarite";
    if (species.id === "victreebel") {
      if (ability === "Gluttony") return "Victreebelite";
      if (ability === "Chlorophyll" && moves.has("sunnyday")) return "Life Orb";
      if (evs.hp === 32 && (nature.minus === "def" || nature.minus === "spd")) return "Victreebelite";
    }
    const megaStones = [];
    for (const forme of this.dex.species.get(species.baseSpecies).otherFormes || []) {
      const mega = this.dex.species.get(forme);
      if (mega.isNonstandard || !mega.forme.includes("Mega") || !mega.requiredItem) continue;
      if (mega.battleOnly !== species.name || / [XZ]$/.test(mega.requiredItem)) continue;
      megaStones.push(mega.requiredItem);
    }
    if (megaStones.length && this.randomChance(1, 2)) return this.sample(megaStones);
    if (ability === "Klutz") return "";
    if (ability === "Sheer Force" && counter.get("sheerforce") >= 2) return "Life Orb";
    if (ability === "Snow Cloak" && moves.has("snowscape") || ability === "Sand Veil" && moves.has("sandstorm")) return "Bright Powder";
    if (WEATHER_ROCKS[ability]) return WEATHER_ROCKS[ability];
    if (TERRAIN_ABILITIES.includes(ability)) return "Terrain Extender";
    if (moves.has("tailwind") && species.baseStats.hp + species.baseStats.def + species.baseStats.spd <= 220) return "Focus Sash";
    if (moves.has("trickroom")) {
      return species.baseStats.hp + species.baseStats.def + species.baseStats.spd <= 220 ? "Focus Sash" : "Mental Herb";
    }
    if (ability === "Emergency Exit") return "Sitrus Berry";
    if (ability === "Quick Draw") return "Quick Claw";
    if (moves.has("populationbomb")) return "Wide Lens";
    if (ability === "Skill Link" && counter.get("skilllink")) return "King's Rock";
    if (moves.has("shellsmash")) return "White Herb";
    if (moves.has("rest")) return "Chesto Berry";
    if (["outrage", "ragingfury", "thrash"].some((m) => moves.has(m))) return "Lum Berry";
    if (moves.has("curse") && types.has("Ghost") && !counter.get("recovery")) return "Sitrus Berry";
    if (moveData.some((move) => move.volatileStatus === "partiallytrapped") && (PROTECT_MOVES.some((m) => moves.has(m)) || counter.get("recovery"))) return "Binding Band";
    if (weaknessTo("Ground") >= 2 && this.randomChance(1, 2)) return "Air Balloon";
    const doubleWeaknesses = Object.keys(RESIST_BERRIES).filter((type) => weaknessTo(type) >= 2);
    if (doubleWeaknesses.length && this.randomChance(1, 2)) return RESIST_BERRIES[this.sample(doubleWeaknesses)];
    if (attacks.length <= 1) return "Mental Herb";
    if (counter.get("drain") + countMoves((move) => BIG_ROOT_MOVES.includes(move.id)) >= 2) return "Big Root";
    if (species.baseStats.spe <= 60 && countMoves(isInaccurate) >= 2) return "Zoom Lens";
    if (attacks.length === 4 && !counter.get("priority") && species.baseStats.spe >= 60 && species.baseStats.spe <= 100) return "Choice Scarf";
    if (PROTECT_MOVES.some((m) => moves.has(m)) || moveData[0].category === "Status" || species.baseStats.hp + species.baseStats.def + species.baseStats.spd >= 275 && !counter.get("recovery")) return "Leftovers";
    if (species.baseStats.hp + species.baseStats.def > 200) return "Rocky Helmet";
    if (attacks.length === 4 || attacks.length === 3 && (counter.get("setup") || counter.get("recovery"))) return "Life Orb";
    return attacks.includes(moveData[0]) && TYPE_BOOSTING_ITEMS[moveData[0].type] || "Leftovers";
  }
  rrrSets = require("./rrr-sets.json");
  randomRRRTeam() {
    this.enforceNoDirectCustomBanlistChanges();
    const team = [];
    const natures = this.dex.natures.all();
    const isMonotype = !!this.forceMonotype || this.dex.formats.getRuleTable(this.format).has("sametypeclause");
    const typePool = this.dex.types.names().filter((name) => name !== "Stellar");
    const type = isMonotype ? this.forceMonotype || this.sample(typePool) : void 0;
    const pokemonList = Object.keys(this.rrrSets);
    const baseFormes = {};
    while (team.length < this.maxTeamSize) {
      const pokemonName = this.sampleNoReplace(pokemonList);
      const species = this.dex.species.get(pokemonName);
      if (type && !species.types.includes(type)) continue;
      if (baseFormes[species.baseSpecies]) continue;
      const abilities = Object.values(species.abilities).filter((a) => a !== species.abilities.S);
      const ability = this.sample(abilities);
      const moves = [];
      if (this.rrrSets[pokemonName]["flagshipMove"]) moves.push(this.rrrSets[pokemonName]["flagshipMove"]);
      if (this.rrrSets[pokemonName]["secondaryMove"]) moves.push(this.rrrSets[pokemonName]["secondaryMove"]);
      if (this.rrrSets[pokemonName]["otherMoves"]) {
        const otherMoves = [];
        for (const movename of this.rrrSets[pokemonName]["otherMoves"]) {
          otherMoves.push(movename);
        }
        while (moves.length < this.maxMoveCount && otherMoves.length) {
          moves.push(this.sampleNoReplace(otherMoves));
        }
      }
      const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
      const stats = ["hp", "atk", "def", "spa", "spd", "spe"];
      const nonOffensiveStats = ["hp", "def", "spd", "spe"];
      const firstMove = this.dex.moves.get(moves[0]);
      if (firstMove.category === "Physical") evs["atk"] = 32;
      if (firstMove.category === "Special") evs["spa"] = 32;
      if (firstMove.category === "Status") evs[this.sample(nonOffensiveStats)] = 32;
      evs[this.sample(nonOffensiveStats.filter((s) => evs[s] === 0))] = 32;
      const hasPhysicalMove = moves.some((m) => this.dex.moves.get(m).category === "Physical");
      const hasSpecialMove = moves.some((m) => this.dex.moves.get(m).category === "Special");
      const allowedStats = nonOffensiveStats.filter((s) => evs[s] === 0);
      if (hasPhysicalMove && evs["atk"] === 0) allowedStats.push("atk");
      if (hasSpecialMove && evs["spa"] === 0) allowedStats.push("spa");
      evs[this.sample(allowedStats)] = 2;
      const ivs = {
        hp: 31,
        atk: 31,
        def: 31,
        spa: 31,
        spd: 31,
        spe: 31
      };
      const increasedStat = this.sample(stats.filter((s) => s !== "hp" && evs[s] === 32));
      const decreasedStat = this.sample(stats.filter((s) => s !== "hp" && evs[s] === 0));
      let nature = this.sample(natures).name;
      for (const n of natures) {
        if (increasedStat === n.plus && decreasedStat === n.minus) nature = n.name;
      }
      const moveSet = new Set(moves.map((m) => this.dex.moves.get(m).id));
      const counter = this.queryMoves(moveSet, species, "", [ability]);
      const item = this.getRRRItem(
        ability,
        new Set(species.types),
        moveSet,
        counter,
        species,
        evs,
        this.dex.natures.get(nature)
      );
      const level = this.adjustLevel || 50;
      const happiness = 255;
      const shiny = this.randomChance(1, 1024);
      const set = {
        name: species.baseSpecies,
        species: species.name,
        gender: species.gender || (this.random(2) ? "F" : "M"),
        item,
        ability,
        moves,
        evs,
        ivs,
        nature,
        level,
        happiness,
        shiny
      };
      team.push(set);
      baseFormes[species.baseSpecies] = 1;
    }
    return team;
  }
}
var stdin_default = RandomChampionsTeams;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  RandomChampionsTeams
});
