// Showdown fa76963d: data/mods/championsregmb/moves.ts, transpiled by scripts/sync-showdown.js. Do not edit.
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
  frostbreath: {
    inherit: true,
    accuracy: 90
  },
  metalsound: {
    inherit: true,
    accuracy: 85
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
  steelwing: {
    inherit: true,
    accuracy: 90
  },
  strengthsap: {
    inherit: true,
    pp: 10
  },
  wish: {
    inherit: true,
    pp: 10
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Moves
});
