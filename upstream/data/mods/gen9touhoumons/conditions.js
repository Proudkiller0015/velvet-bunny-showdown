// Showdown 7aa073fb: data/mods/gen9touhoumons/conditions.ts, transpiled by scripts/sync-showdown.js. Do not edit.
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
  Conditions: () => Conditions
});
module.exports = __toCommonJS(stdin_exports);
const Conditions = {
  raindance: {
    inherit: true,
    onWeatherModifyDamage(damage, source, target, move) {
      if (target.hasItem("utilityumbrella")) return;
      if (move.type === "Water") {
        this.debug("rain water boost");
        return this.chainModify(1.5);
      }
      if (move.type === "Fire" && !source?.hasAbility("hakkero")) {
        this.debug("rain fire suppress");
        return this.chainModify(0.5);
      }
    }
  },
  dynamax: {
    inherit: true,
    onResidual(pokemon) {
      pokemon.removeVolatile("dynamax");
      pokemon.m.hasDynamaxed = true;
    }
  },
  cirno: {
    name: "Cirno",
    onBattleStart(pokemon) {
      if (pokemon.item !== "summerbackdoor") return;
      const ct = this.dex.species.get("Cirno-Tanned");
      const species = pokemon.setSpecies(ct);
      if (!species) return;
      pokemon.baseSpecies = ct;
      pokemon.details = pokemon.getUpdatedDetails();
      pokemon.setAbility(species.abilities["0"], null, null, true);
      pokemon.baseAbility = pokemon.ability;
    }
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Conditions
});
