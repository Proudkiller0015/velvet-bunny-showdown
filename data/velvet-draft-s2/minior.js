'use strict';
/**
 * Mega Minior (a friend's design, sent in by the owner, 30 Dec 2026).
 *
 *   Minior-Mega    Rock/Psychic, 60 / 90 / 80 / 155 / 80 / 135 (Minior's 500 + 100)
 *   Meteor Storm   while it is on the field Gravity is always in effect, and Meteor Beam
 *                  needs no charge turn, whoever uses it.
 *
 * Every core colour Mega Evolves, and so does one still in its Meteor Forme. The pictures are the
 * designer's own.
 */

const FORME = 'Minior-Mega';
const STONE = 'Miniorite';
const ABILITY = 'Meteor Storm';

exports.pokedex = (data) => {
	const base = data.minior;
	if (!base) return data;
	data.miniormega = {
		num: base.num, name: FORME, baseSpecies: 'Minior', forme: 'Mega', gender: 'N',
		types: ['Rock', 'Psychic'],
		baseStats: { hp: 60, atk: 90, def: 80, spa: 155, spd: 80, spe: 135 },
		abilities: { 0: ABILITY },
		heightm: 0.6, weightkg: 0.6, color: 'Black', eggGroups: ['Mineral'],
		requiredItem: STONE,
		// The Megas' generation, so it is legal wherever Megas are (Gen 6 on).
		gen: 7,
	};
	if (!(base.otherFormes || []).includes(FORME)) base.otherFormes = [...(base.otherFormes || []), FORME];
	base.formeOrder = base.formeOrder || ['Minior'];
	if (!base.formeOrder.includes(FORME)) base.formeOrder = [...base.formeOrder, FORME];
	return data;
};

exports.formatsData = (data) => {
	// The owner's call, "for now" (30 Dec 2026).
	data.miniormega = { tier: 'UUBL', natDexTier: 'UUBL' };
	return data;
};

exports.items = (data) => {
	const stone = data.abomasite;
	if (!stone) return data;
	data.miniorite = {
		...stone,
		name: STONE, num: 3026, gen: 7, spritenum: data.diancite ? data.diancite.spritenum : stone.spritenum,
		megaStone: { Minior: FORME }, itemUser: ['Minior'],
		// Not 'Past', or the National Dex RP ladders refuse it (see halloween.js).
		isNonstandard: null,
		desc: "If held by a Minior, this item allows it to Mega Evolve in battle: Rock/Psychic, 60/90/80/155/80/135, ability Meteor Storm (Gravity is always in effect while it is on the field, and Meteor Beam needs no charge turn).",
		shortDesc: "If held by a Minior, this item allows it to Mega Evolve in battle.",
	};
	return data;
};

/** Keeps Gravity up for as long as a Meteor Storm is out: no turn count, and back if anything ended it. */
function hold(battle, pokemon) {
	const { field } = battle;
	if (!field.pseudoWeather.gravity) {
		battle.add('-ability', pokemon, ABILITY);
		field.addPseudoWeather('gravity', pokemon, battle.dex.abilities.get(ABILITY));
	}
	if (field.pseudoWeather.gravity) {
		field.pseudoWeather.gravity.duration = 0;
		field.pseudoWeather.gravity.meteorStorm = true;
	}
}

exports.abilities = (data) => {
	data.meteorstorm = {
		name: ABILITY, num: -321, gen: 9, rating: 4.5,
		onStart(pokemon) {
			hold(this, pokemon);
		},
		onUpdate(pokemon) {
			if (!this.field.pseudoWeather.gravity) hold(this, pokemon);
		},
		// It leaves the field, or loses the ability: Gravity goes with it, unless another one holds it.
		onEnd(pokemon) {
			const { gravity } = this.field.pseudoWeather;
			if (!gravity || !gravity.meteorStorm) return;
			if (this.getAllActive().some(other => other !== pokemon && !other.fainted && other.hasAbility('meteorstorm'))) return;
			this.field.removePseudoWeather('gravity');
		},
		// Before a Power Herb is asked, so it is kept.
		onAnyChargeMovePriority: 10,
		onAnyChargeMove(pokemon, target, move) {
			if (move.id !== 'meteorbeam') return;
			this.attrLastMove('[still]');
			this.addMove('-anim', pokemon, move.name, target);
			return false;
		},
		flags: {},
		desc: "While this Pokemon is on the field, Gravity is always in effect: accuracy is 5/3 of what it was, Ground moves and entry hazards hit airborne Pokemon, and moves like Fly can't be used. Meteor Beam needs no charge turn, whoever uses it. Gravity ends when this Pokemon leaves the field.",
		shortDesc: "On field: Gravity is always in effect, and Meteor Beam needs no charge turn.",
	};
	return data;
};

exports.FORME = FORME;
exports.ITEM_IDS = ['miniorite'];
exports.ABILITY_IDS = ['meteorstorm'];
