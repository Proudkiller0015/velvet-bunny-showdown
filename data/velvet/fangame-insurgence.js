'use strict';
/**
 * Partner: Fangame: what Pokémon Insurgence has in its own format beyond partner-insurgence.js, which has the New
 * Moon and nearly all it does to official moves and abilities, and the numbers in fangame-insurgence.json.
 *
 * Credit: Pokémon Insurgence (thesuzerain and the Insurgence team). After the gen6insurgence and gen9insurgence
 * mods of Pokéathlon (github.com/pokeathlon/pokemon-showdown), under the MIT License (partner-licenses.txt).
 */

const ABILITIES = {
	icecleats: {
		num: -2301, name: 'Ice Cleats', rating: 3, flags: {},
		desc: "If Hail or Snow is active, this Pokemon's Speed is doubled.",
		shortDesc: "If Hail/Snow is active, this Pokemon's Speed is doubled.",
		onModifySpe() {
			if (this.field.isWeather(['hail', 'snowscape'])) return this.chainModify(2);
		},
	},
};

function patch({ Moves, Abilities, Items }, change) {
	// No Guard does not make a one-hit KO move certain, nor does it reach somebody underground with one.
	for (const key of ['onAnyInvulnerability', 'onAnyAccuracy']) {
		change(Abilities, 'noguard', key, own => function (...args) {
			const move = key === 'onAnyAccuracy' ? args[3] : args[2];
			if (move && move.ohko) return key === 'onAnyAccuracy' ? args[0] : undefined;
			return own.apply(this, args);
		});
	}
	Abilities.noguard.shortDesc = 'Every move used by or against this Pokemon always hits, but OHKO moves.';
	Abilities.noguard.desc = 'Every move used by or against this Pokemon always hits, except one-hit KO moves.';
	Moves.sheercold = { ...Moves.sheercold, desc: `${Moves.sheercold.desc || "Deals damage to the target equal to the target's maximum HP."} Ice-type Pokemon are immune.`, shortDesc: 'OHKOs non-Ice targets. Fails if user\'s lower level.' };
	// Its Mega Meganium, Feraligatr and Froslass were there before the official ones and have the stones of those here.
	for (const [stone, mon] of [['meganiumite', 'Meganium'], ['feraligite', 'Feraligatr'], ['froslassite', 'Froslass']]) {
		Items[stone] = { ...Items[stone], itemUser: [mon] };
	}
}

module.exports = { ABILITIES, patch };
