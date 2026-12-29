'use strict';
/**
 * The dex the AI calculates with: @pkmn/dex, or in a battle of a fan game's own format (Partner: Fangame,
 * data/velvet/fangame.js) that game's. `aiDex.use(format)` says which, at the start of every decision.
 *
 * A fan game's is the server's own mod, read through @pkmn/data, which asks a dex for the same things
 * @pkmn/dex answers: so the calculator has its Pokemon, stats, types and moves as the battle has them, and
 * there is no second copy of anything. Whichever generation is asked for, it is the game's.
 */

// Our moves and abilities into the AI's data before anything caches it (src/velvet-pkmn.js).
require('./velvet-pkmn').patchPkmnData();
const { Generations } = require('@pkmn/data');
const { Dex: PkmnDex } = require('@pkmn/dex');
const aiDex = require('./ai-dex');

const GENERATIONS = new Generations(PkmnDex);
let game = null;   // { dex, gens }: the last fan game asked about

function fanGame() {
	const mod = aiDex.fanGame();
	if (!mod) return null;
	if (!game || game.mod !== mod) {
		const { Pokedex: Species, TypeChart: Types, Moves, Abilities, Items, Natures, Learnsets } = mod.data;
		const dex = Object.create(mod, { data: { value: { Species, Types, Moves, Abilities, Items, Natures, Learnsets } } });
		game = { mod, dex, gens: new Generations({ forGen: () => dex }) };
	}
	return game;
}

module.exports = {
	Dex: { forGen: n => (fanGame() || {}).dex || PkmnDex.forGen(n) },
	GENS: { get: n => (fanGame() ? game.gens.get(game.mod.gen) : GENERATIONS.get(n)) },
	/** A battle's over and its game is let go of (src/ai-dex.js). */
	forget() { game = null; },
};
