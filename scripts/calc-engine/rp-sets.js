'use strict';
/**
 * The sets the calculators have for the Pokemon RP changed (client/calc/rp-sets.js, made by
 * scripts/build-calc-engine.js).
 *
 * The page and the battle's panel guess with Smogon's sets, and Smogon's Torterra has Overgrow and Wood Hammer:
 * its Elder Timber showed 53-62% where a battle has 73%. So a Pokemon with an ability, a signature move, stats or
 * types of RP's own comes with the sets the server itself builds for it (src/role-sets.js), before theirs.
 */
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const { Dex } = require('pokemon-showdown');
const RS = require(path.join(ROOT, 'src', 'role-sets'));
const { SETS } = require(path.join(ROOT, 'data', 'velvet', 'random-sets'));

const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/** The same lots for the same Pokemon in every build. */
function lots(text) {
	let seed = 7;
	for (const letter of text) seed = (seed * 31 + letter.charCodeAt(0)) % 2147483647;
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Whether RP made it another Pokemon than the official one of that name. */
function changed(dex, species) {
	const official = Dex.mod('gen9').species.get(species.id);
	if (SETS[species.id] || !official.exists || official.types.join() !== species.types.join()) return true;
	if (STATS.some(stat => official.baseStats[stat] !== species.baseStats[stat])) return true;
	if (Object.values(species.abilities).some(ability => ability && dex.abilities.get(ability).num < 0)) return true;
	return [...RS.learnable(dex, species)].some(id => {
		const move = dex.moves.get(id);
		return move.num < 0 && (!move.velvetShared || move.flags.nosketch);
	});
}

/** { Torterra: [{ name, ability, abilities, item, nature, evs, ivs, moves, pool, tera }] } */
exports.make = () => {
	const dex = require(path.join(ROOT, 'src', 'rp-dex'))();
	const out = {};
	for (const species of dex.species.all()) {
		if (!species.exists || species.isCosmeticForme || /Gmax$/.test(species.forme) || ['CAP', 'Future', 'LGPE'].includes(species.isNonstandard) || !changed(dex, species)) continue;
		const roles = new Map(RS.roleSets(dex, species.name).map(set => [set.role, set]));
		for (const [role, { movepool }] of roles) {
			const set = RS.buildSet(dex, species.name, { role, rng: lots(species.id + role) });
			if (!set || !set.moves.length) continue;
			(out[species.name] = out[species.name] || []).push({
				name: `RP ${role}`,
				ability: set.ability,
				abilities: Object.values(species.abilities).filter(Boolean),
				item: species.requiredItem || set.item || '',
				nature: set.nature,
				evs: Object.fromEntries(Object.entries(set.evs).filter(([, value]) => value)),
				...(set.ivs ? { ivs: set.ivs } : {}),
				moves: set.moves,
				pool: [...new Set([...set.moves, ...movepool])],
				tera: species.types[0], // (the server draws one by lot, and most of RP has no Terastallization)
			});
		}
	}
	return out;
};
