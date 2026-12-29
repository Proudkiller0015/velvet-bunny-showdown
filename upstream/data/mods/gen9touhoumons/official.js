// Showdown 7aa073fb: data/mods/gen9touhoumons/scripts.ts, transpiled by scripts/sync-showdown.js. Do not edit.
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
  Scripts: () => Scripts
});
module.exports = __toCommonJS(stdin_exports);
const Scripts = {
  gen: 9,
  inherit: "gen9",
  runAction(action) {
    if (action.choice === "runDynamax") {
      const pokemon = action.pokemon;
      pokemon.m.hasDynamaxed = true;
      if (pokemon.baseSpecies.baseSpecies !== "Shinmyoumaru Sukuna") {
        pokemon.side.dynamaxUsed = true;
        if (pokemon.side.allySide) pokemon.side.allySide.dynamaxUsed = true;
        return false;
      }
    }
    return Object.getPrototypeOf(this).runAction.call(this, action);
  },
  pokemon: {
    hasAbility(ability) {
      if (this.ignoringAbility()) return false;
      if (Array.isArray(ability)) return ability.some((abil) => this.hasAbility(abil));
      const abilityid = this.battle.toID(ability);
      return this.ability === abilityid || !!this.volatiles["ability:" + abilityid];
    },
    getDynamaxRequest(skipChecks) {
      if (!skipChecks && !(this.hasAbility("growbigger") && !this.m.hasDynamaxed)) return;
      return Object.getPrototypeOf(this).getDynamaxRequest.call(this, skipChecks);
    },
    // functions for Shadow Shroud and Lunatic Torch
    effectiveWeather(sourceEffect, message) {
      if (!sourceEffect && this.battle.effect) sourceEffect = this.battle.effect;
      const weather = this.battle.field.effectiveWeather();
      if (this.battle.activePokemon?.hasAbility("megasol") && sourceEffect && (sourceEffect.id === "megasol" || sourceEffect.effectType === "Move" || sourceEffect.effectType === "Weather")) {
        if (weather !== "sunnyday" && message) this.battle.add("-activate", this, "ability: Mega Sol");
        return "sunnyday";
      }
      switch (weather) {
        case "sunnyday":
        case "desolateland":
          if (this.hasAbility("shadowshroud") || this.hasItem("utilityumbrella")) return "";
          break;
        case "raindance":
        case "primordialsea":
          if (this.hasItem("utilityumbrella")) return "";
          break;
      }
      if (this.hasAbility("lunatictorch") && this.battle.activePokemon === this && weather !== "sunnyday" && this.battle.field.isTerrain("psychicterrain")) {
        return "sunnyday";
      }
      return weather;
    }
  },
  side: {
    canDynamaxNow() {
      if (this.battle.gameType === "multi" && this.battle.turn % 2 !== [1, 1, 0, 0][this.n]) return false;
      return this.active.some((pokemon) => !!pokemon?.hp && pokemon.hasAbility("growbigger") && !pokemon.m.hasDynamaxed);
    }
  },
  actions: {
    // echo
    runMove(moveOrMoveName, pokemon, targetLoc, options) {
      Object.getPrototypeOf(this).runMove.call(this, moveOrMoveName, pokemon, targetLoc, options);
      const move = this.battle.activeMove;
      if (!move || options?.externalMove || move.isExternal) return;
      if (!move.flags["sound"]) return;
      const targetOf1stSound = this.battle.activeTarget;
      if (!targetOf1stSound) return;
      const sounders = [];
      for (const currentPoke of this.battle.getAllActive()) {
        if (pokemon === currentPoke) continue;
        if (currentPoke.hasAbility("echo") && !currentPoke.isSemiInvulnerable()) sounders.push(currentPoke);
      }
      sounders.sort(
        (a, b) => -(b.storedStats["spe"] - a.storedStats["spe"]) || b.abilityState.effectOrder - a.abilityState.effectOrder
      );
      for (const sounder of sounders) {
        if (((o = {}) => this.battle.resolveFaints ? this.battle.resolveFaints(o) : this.battle.faintMessages(!!o.lastFaintFirst, !!o.checkWinIfNoFaints, o.checkWin !== false))()) break;
        if (sounder.fainted) continue;
        this.battle.add("-activate", sounder, "ability: Echo");
        const sounderTarget = !targetOf1stSound.isAlly(sounder) && pokemon.isAlly(sounder) ? targetOf1stSound : pokemon;
        this.runMove(move.id, sounder, sounder.getLocOf(sounderTarget), {
          sourceEffect: this.dex.abilities.get("echo"),
          externalMove: true
        });
      }
    }
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Scripts
});
