'use strict';
/**
 * What the AI knows of this server's own Pokemon: the RP dex, and once a battle of the Partner section
 * has come up, that section's Pokemon with it (data/velvet/partner.js).
 *
 * Nothing of theirs is read before that, and it is let go of when their battles are over
 * (forgetPartner, called by src/bots.js): the server has 512 MB, and most days nobody plays a Partner
 * format. RP comes first where both know a name, which is every official one; the partner Pokemon, moves,
 * abilities and stones carry names RP does not have, so to an RP battle nothing changes.
 *
 * A fan game's own format (Fangames, data/velvet/fangame.js) is played with that game's dex and
 * nothing else, in its own generation: `use(format)` before each decision says whether this battle is one.
 */
const rpDex = require('./rp-dex');
const partnerGames = () => require('pokemon-showdown/dist/data/velvet/partner.js');
const fanGames = () => require('pokemon-showdown/dist/data/velvet/fangame.js');

let known = null;
let game = null;   // the fan game of the battle being thought about

/** `mine`, and `theirs` for what it has never heard of. `about` are the methods that ask about a Pokemon. */
function both(mine, theirs, about = []) {
	const out = Object.create(mine);
	out.get = name => {
		const found = mine.get(name);
		// Unless the name is short for it, and theirs in full: "Wildfire", to RP, is G-Max Wildfire.
		const id = typeof name === 'string' ? name.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
		if (found && found.exists && (!id || found.id === id)) return found;
		const other = theirs.get(name);
		if (found && found.exists) return other && other.exists && other.id === id ? other : found;
		return other && other.exists ? other : found;
	};
	const has = id => mine.get(id).exists || !theirs.get(id).exists;
	for (const method of about) out[method] = (id, ...rest) => (has(id.id || id) ? mine : theirs)[method](id, ...rest);
	return out;
}

function aiDex() {
	return aiDex.fanGame() || known || rpDex();
}

/** The battle being thought about: its fan game's dex from here on, or the usual one. */
aiDex.use = format => { game = fanGames().gameOf(format); };
/** The dex of the fan game whose battle it is, or null. */
aiDex.fanGame = () => (game ? require('pokemon-showdown').Dex.mod(fanGames().modOf(game)) : null);

/** Whether a format is one of the Partner section's ("[Gen 9] Partner: Everything" or its id), the fan games' own included. */
aiDex.isPartner = format => partnerGames().isFormat(format) || fanGames().isFormat(format);

/** A battle of the Partner section: from here on the AI knows its Pokemon. A fan game's own come with its dex. */
aiDex.learnPartner = format => {
	if (known || fanGames().isFormat(format)) return;
	const partner = require('pokemon-showdown').Dex.mod('gen9partner');
	const rp = rpDex();
	known = Object.create(rp);
	known.species = both(rp.species, partner.species, ['getByID', 'getMovePool', 'getLearnsetData', 'getFullLearnset', 'learnsetParent']);
	for (const table of ['moves', 'abilities', 'items']) known[table] = both(rp[table], partner[table], ['getByID']);
	require('./velvet-pkmn').patchPartnerData();
};

aiDex.knowsPartner = () => !!known || fanGames().loaded().length > 0;

/** Whether anything is loaded that none of these battles' formats needs. */
aiDex.partnerIdle = (formats = []) => (!!known && !formats.some(partnerGames().isFormat)) ||
	fanGames().loaded().some(id => !formats.some(format => fanGames().gameOf(format) === id));

/** No battle of theirs is on but those of `formats`: what was loaded for the others goes, here and in the team builder. `others`: what else is on. */
aiDex.forgetPartner = (builder, formats = [], others = []) => {
	const playing = formats.map(fanGames().gameOf).filter(Boolean);
	const partner = formats.some(partnerGames().isFormat);
	if (!partner) known = null;
	game = null;
	require('./calc-dex').forget();
	const needed = format => (partnerGames().isFormat(format) ? partner : playing.includes(fanGames().gameOf(format)));
	if (builder) builder.forget(format => aiDex.isPartner(format) && !needed(format));
	const used = gen => others.some(format => /^gen\d/.test(format) && format.slice(0, 4) <= gen);
	fanGames().forget(playing, used);
	if (!partner) partnerGames().forget(used);
};

module.exports = aiDex;
