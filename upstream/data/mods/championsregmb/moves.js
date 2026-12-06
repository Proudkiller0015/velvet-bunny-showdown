// Showdown 7aa073fb: data/mods/championsregmb/moves.ts, transpiled by scripts/sync-showdown.js. Do not edit.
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
  Moves: () => Moves
});
module.exports = __toCommonJS(stdin_exports);
const Moves = {
  conversion: {
    inherit: true,
    isNonstandard: "Future"
  },
  conversion2: {
    inherit: true,
    isNonstandard: "Future"
  },
  courtchange: {
    inherit: true,
    isNonstandard: "Future"
  },
  crushgrip: {
    inherit: true,
    isNonstandard: "Future"
  },
  doodle: {
    inherit: true,
    isNonstandard: "Future"
  },
  doubleshock: {
    inherit: true,
    isNonstandard: "Future"
  },
  dragonenergy: {
    inherit: true,
    isNonstandard: "Future"
  },
  drumbeating: {
    inherit: true,
    isNonstandard: "Future"
  },
  frostbreath: {
    inherit: true,
    accuracy: 90
  },
  glaiverush: {
    inherit: true,
    isNonstandard: "Future"
  },
  jawlock: {
    inherit: true,
    isNonstandard: "Future"
  },
  lusterpurge: {
    inherit: true,
    isNonstandard: "Future"
  },
  magmastorm: {
    inherit: true,
    isNonstandard: "Future"
  },
  metalsound: {
    inherit: true,
    accuracy: 85
  },
  milkdrink: {
    inherit: true,
    isNonstandard: "Future"
  },
  mistball: {
    inherit: true,
    isNonstandard: "Future"
  },
  orderup: {
    inherit: true,
    isNonstandard: "Future"
  },
  overdrive: {
    inherit: true,
    isNonstandard: "Future"
  },
  pyroball: {
    inherit: true,
    isNonstandard: "Future"
  },
  revivalblessing: {
    inherit: true,
    isNonstandard: "Future"
  },
  rockslide: {
    inherit: true,
    accuracy: 90,
    secondary: {
      chance: 30,
      volatileStatus: "flinch"
    }
  },
  screech: {
    inherit: true,
    accuracy: 85
  },
  shiftgear: {
    inherit: true,
    isNonstandard: "Future"
  },
  slash: {
    inherit: true,
    isNonstandard: "Future"
  },
  snipeshot: {
    inherit: true,
    isNonstandard: "Future"
  },
  steelwing: {
    inherit: true,
    accuracy: 90
  },
  strengthsap: {
    inherit: true,
    pp: 10
  },
  thundercage: {
    inherit: true,
    isNonstandard: "Future"
  },
  wish: {
    inherit: true,
    pp: 10
  },
  zingzap: {
    inherit: true,
    isNonstandard: "Future"
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Moves
});
