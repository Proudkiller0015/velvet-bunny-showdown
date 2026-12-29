'use strict';
/**
 * Fangames, Touhoumons: what is ours in Showdown's Pet Mod of December 2026 (smogon/pokemon-showdown,
 * data/mods/gen9touhoumons, MIT; upstream/ has it as it is, scripts/sync-showdown.js brings it). The mod is
 * made of it by ruleset.js.
 *
 * It is not RP's Touhou (touhou.js), which came from the mod's first version, with types, stats, moves and
 * rules of RP's own. Neither knows of the other; the pictures are the same.
 *
 * Changed, each because the mod's own text says so:
 *   - snow: the mod asks for the weather "snow", which the engine calls "snowscape", so nothing answered to it:
 *     Netherworld's Spring, Winter Hearth and Okina Matara's Winter forme.
 *   - the formes that are turned into in battle are not picked for a team (Keine-Hakutaku and Unzan, much
 *     stronger than who turns into them, and Hecatia's other two bodies).
 */

/** What is only turned into, and from whom. */
const TURNED = { keinehakutaku: 'Keine', ichirinandunzan: 'Ichirin Kumoi', hecatiaearth: 'Hecatia-Otherworld', hecatiamoon: 'Hecatia-Otherworld' };

/** Runs a handler of theirs with "snowscape" answering to "snow". */
const snowy = handler => function (...args) {
	const { field } = this;
	const had = Object.prototype.hasOwnProperty.call(field, 'isWeather');
	const { isWeather } = field;
	field.isWeather = weather => isWeather.call(field, [weather].flat().flatMap(one => (one === 'snow' ? ['snow', 'snowscape'] : [one])));
	try {
		return handler.apply(this, args);
	} finally {
		if (had) field.isWeather = isWeather; else delete field.isWeather;
	}
};

function patch({ Pokedex, Abilities }, change) {
	for (const mon in TURNED) Pokedex[mon] = { ...Pokedex[mon], battleOnly: TURNED[mon] };
	change(Abilities, 'netherworldsspring', 'onResidual', snowy);
	change(Abilities, 'winterhearth', 'onBasePower', snowy);
	change(Abilities, 'fourseasons', 'onWeatherChange', theirs => function (pokemon) {
		if (pokemon.effectiveWeather() !== 'snowscape') return theirs.call(this, pokemon);
		if (pokemon.baseSpecies.baseSpecies !== 'Okina Matara' || pokemon.transformed || pokemon.species.id === 'okinamatarawinter') return;
		if (pokemon.isActive) pokemon.formeChange('Okina Matara-Winter', this.effect, false, '[msg]');
	});
}

module.exports = { patch };
