'use strict';
/**
 * Fangames: what Pokémon Xenoverse has in its own format beyond partner-xenoverse.js and the numbers in
 * fangame-xenoverse.json: the Fairy and Sound types in a fifth generation, Regigigas' second type and its punch,
 * and the few official moves with another effect.
 *
 * Credit: Pokémon Xenoverse by Team WEEDle; everything here as the game's own files have it. The code is ours.
 *
 * A critical hit does 1.5 times the damage, not the generation's 2: the game does so in battles between players
 * (`crit` in fangame.js). Weather from an Ability stays, as in the generation.
 */

/** The rock Regigigas holds, and the type it gives. */
const ROCKS = { smoothrock: 'Electric', heatrock: 'Fire', icyrock: 'Ice', damprock: 'Water', kingsrock: 'Rock' };
const rockOf = pokemon => (pokemon.ignoringItem() ? null : ROCKS[pokemon.item] || null);
const SAYS = 'Smooth Rock Electric, Heat Rock Fire, Icy Rock Ice, Damp Rock Water, King\'s Rock Rock';

const MOVES = {
	elepunch: {
		num: -2313, name: 'Elepunch', type: 'Normal', category: 'Physical', basePower: 85, accuracy: 100, pp: 10,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1, punch: 1 },
		desc: `This move's type depends on the rock the user holds: ${SAYS}.`, shortDesc: 'Type depends on the rock the user holds.',
		onModifyType(move, pokemon) {
			move.type = rockOf(pokemon) || 'Normal';
		},
	},
};
/** The official move each is animated as (scripts/build-fangame.js). */
const LIKE = { elepunch: 'megapunch' };

const ABILITIES = {
	titan: {
		num: -2314, name: 'Titan', rating: 3, flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1 },
		desc: `This Pokemon has a second type by the rock it holds: ${SAYS}. It is gone with the rock.`, shortDesc: 'Its second type depends on the rock it holds.',
		// Not a change of type that a Soak would end: asked for whenever its types are.
		onType(types, pokemon) {
			const type = pokemon.transformed ? null : rockOf(pokemon);
			return type && !types.includes(type) ? [...types, type] : types;
		},
	},
};

function patch({ Moves, TypeChart }, change) {
	const { damageTaken } = TypeChart.steel;
	TypeChart.steel = { ...TypeChart.steel, damageTaken: { ...damageTaken, Dark: 0, Ghost: 0, Fairy: 2 } };
	TypeChart.fairy = { ...TypeChart.fairy, isNonstandard: null };
	// Defog takes the hazards off both sides.
	change(Moves, 'defog', 'onHit', own => function (target, source, ...rest) {
		own.call(this, target, source, ...rest);
		for (const id of ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb', 'velvetscales', 'scorchedashes']) {
			if (source.side.removeSideCondition(id)) this.add('-sideend', source.side, this.dex.conditions.get(id).name, '[from] move: Defog', `[of] ${source}`);
		}
	});
	Moves.defog = { ...Moves.defog, desc: "Lowers the target's evasiveness by 1 stage and ends Reflect, Light Screen, Safeguard and Mist on its side, and the hazards on both sides.", shortDesc: '-1 evasion; ends hazards on both sides, and the target\'s screens.' };
	Moves.leaftornado = { ...Moves.leaftornado, secondary: { chance: 30, boosts: { accuracy: -1 } }, desc: "Has a 30% chance to lower the target's accuracy by 1 stage.", shortDesc: "30% chance to lower the target's accuracy by 1." };
	Moves.moonblast = { ...Moves.moonblast, secondary: { chance: 10, boosts: { spa: -1 } }, desc: "Has a 10% chance to lower the target's Special Attack by 1 stage.", shortDesc: "10% chance to lower the target's Sp. Atk by 1." };
	Moves.freezedry = { ...Moves.freezedry, secondary: null, desc: "This move's type effectiveness against Water is changed to be super effective no matter what this move's type is.", shortDesc: 'Super effective on Water.' };
}

module.exports = { ABILITIES, MOVES, LIKE, patch };
