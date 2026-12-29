'use strict';
/**
 * Partner: the fan games' hazards, all in one list, and what clears or swaps them as it does Spikes: Rapid
 * Spin, Mortal Spin, Defog, Tidy Up and Court Change (partner.js lays it into the section's dex). A move of
 * their own that sweeps goes by the same list (Infinity's Transcendent Sword). A new game's hazard needs a
 * line in HAZARDS and nothing else.
 */

/** Theirs, by what the battle calls them. */
const HAZARDS = {
	permafrost: 'Permafrost', livewire: 'Livewire', stealthcoal: 'Stealth Coal', // Insurgence
	velvetscales: 'Velvet Scales', scorchedashes: 'Scorched Ashes', // Xenoverse
};
/** With the official ones. */
const NAMES = {
	spikes: 'Spikes', toxicspikes: 'Toxic Spikes', stealthrock: 'Stealth Rock', stickyweb: 'Sticky Web', gmaxsteelsurge: 'G-Max Steelsurge', hotcoals: 'Hot Coals',
	...HAZARDS,
};
const ALL = Object.keys(NAMES);
/** What Court Change takes across too, as it does Tailwind. */
const SWAPPED = [...Object.keys(HAZARDS), 'jetstream'];

function patch({ Moves }, change) {
	const sweep = (battle, side, ...from) => Object.keys(HAZARDS).filter(id => side.removeSideCondition(id) && (battle.add('-sideend', side, HAZARDS[id], ...from), true)).length > 0;
	for (const id of ['rapidspin', 'mortalspin']) {
		const spin = pokemon => [`[from] move: ${Moves[id].name}`, `[of] ${pokemon}`];
		change(Moves, id, 'onAfterHit', own => function (target, pokemon, move) {
			own.call(this, target, pokemon, move);
			if (!move.hasSheerForce) sweep(this, pokemon.side, ...spin(pokemon));
		});
		change(Moves, id, 'onAfterSubDamage', own => function (damage, target, pokemon, move) {
			own.call(this, damage, target, pokemon, move);
			if (!move.hasSheerForce && pokemon.hp) sweep(this, pokemon.side, ...spin(pokemon));
		});
	}
	change(Moves, 'defog', 'onHit', own => function (target, source, ...rest) {
		const swept = [target.side, source.side].map(side => sweep(this, side, '[from] move: Defog', `[of] ${source}`)).some(Boolean);
		return own.call(this, target, source, ...rest) || swept;
	});
	change(Moves, 'tidyup', 'onHit', own => function (pokemon, ...rest) {
		const swept = [pokemon.side, ...pokemon.side.foeSidesWithConditions()].map(side => sweep(this, side)).some(Boolean);
		return own.call(this, pokemon, ...rest) || swept;
	});
	change(Moves, 'courtchange', 'onHitField', own => function (target, source, ...rest) {
		const [mine, theirs] = [source.side, source.side.foe];
		let moved = false;
		for (const id of SWAPPED) {
			const [a, b] = [mine.sideConditions[id], theirs.sideConditions[id]];
			if (!a && !b) continue;
			moved = true;
			delete mine.sideConditions[id];
			delete theirs.sideConditions[id];
			if (a) { theirs.sideConditions[id] = a; a.target = theirs; }
			if (b) { mine.sideConditions[id] = b; b.target = mine; }
		}
		const done = own.call(this, target, source, ...rest);
		if (done !== false || !moved) return done;
		this.add('-swapsideconditions');
		this.add('-activate', source, 'move: Court Change');
	});
}

module.exports = { HAZARDS, NAMES, ALL, patch };
