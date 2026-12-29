'use strict';
/**
 * The types the fan games have beside the official ones, for the Partner section alone.
 *
 * `takes` is how a Pokemon of the type takes each attack, as the partner server's public type chart has
 * it. What an official type takes from an attack of the new one is not in that chart: `given` is that,
 * from the game itself. The numbers are Showdown's: 0 neutral, 1 super effective, 2 resisted, 3 immune.
 * A type or attack left out is neutral.
 *
 * To add one: a row here, and its icon (32x14) as client/sprites/partner/types/<Name>.png. The mod
 * (partner.js), the AI (src/velvet-pkmn.js) and the client (scripts/build-partner.js) read it from here.
 */
exports.TYPES = {
	// Pokemon Uranium: weak to everything and strong against everything, but for itself and Steel.
	Nuclear: {
		takes: {
			fallout: 3, Bug: 1, Dark: 1, Dragon: 1, Electric: 1, Fairy: 1, Fighting: 1, Fire: 1, Flying: 1, Ghost: 1, Grass: 1,
			Ground: 1, Ice: 1, Normal: 1, Poison: 1, Psychic: 1, Rock: 1, Steel: 1, Water: 1, Nuclear: 2,
		},
		given: {
			Bug: 1, Dark: 1, Dragon: 1, Electric: 1, Fairy: 1, Fighting: 1, Fire: 1, Flying: 1, Ghost: 1, Grass: 1,
			Ground: 1, Ice: 1, Normal: 1, Poison: 1, Psychic: 1, Rock: 1, Steel: 2, Water: 1,
		},
	},
	// Pokemon Infinity: immune to Fire. What it does to others is from Pokeathlon's chart.
	Cosmic: {
		takes: { Fire: 3, Normal: 2, Cosmic: 0 },
		given: { Fairy: 1, Normal: 1, Psychic: 2 },
	},
	// Pokemon Infinity's ??? type under the name Dawn gives it: neutral to everything, both ways.
	Neutral: { takes: {}, given: {} },
	// Pokemon Insurgence: neutral to everything, both ways.
	Crystal: { takes: {}, given: {} },
	// Pokemon Xenoverse: what it does to others is from the game's own chart (types.txt, where it is "Suono").
	Sound: {
		takes: { Dragon: 1, Electric: 1, Fairy: 2, Flying: 2, Water: 2 },
		given: { Dragon: 2, Electric: 2, Fairy: 1, Flying: 1, Psychic: 2, Water: 1 },
	},
	// Sanctified's two. What they do to the official types is said nowhere: neutral, until somebody knows better.
	Clean: { takes: { Clean: 2, Ground: 2, Poison: 1, Water: 1 }, given: {} },
	Elastic: { takes: { Elastic: 2, Electric: 2, Fairy: 2, Fighting: 2, Ice: 1, Poison: 2, Psychic: 1 }, given: {} },
};

/**
 * Lay them over a type chart ({ fire: { damageTaken } }), with `more` in their rows. The official rows
 * are replaced, not edited: a mod's table holds its parent's. `names`: only these (fangame.js); an older
 * generation's chart may lack an official one.
 */
exports.lay = (chart, more = {}, names = Object.keys(exports.TYPES)) => {
	for (const name of names) {
		const { takes, given } = exports.TYPES[name];
		const id = name.toLowerCase();
		if (chart[id]) throw new Error(`partner: there is already the type ${name}`);
		for (const [type, how] of Object.entries(given)) {
			const row = chart[type.toLowerCase()];
			if (!row) continue;
			chart[type.toLowerCase()] = { ...row, damageTaken: { ...row.damageTaken, [name]: how } };
		}
		chart[id] = { ...more, damageTaken: { ...takes } };
	}
};
