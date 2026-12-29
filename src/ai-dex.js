'use strict';
/**
 * What the AI knows of this server's own Pokemon: the RP dex, and once a battle of the Partner section
 * has come up, that section's Pokemon with it (data/velvet/partner.js).
 *
 * Nothing of theirs is read before that, and it is let go of when their battles are over
 * (forgetPartner, called by src/bots.js): the server has 512 MB, and most days nobody plays a Partner
 * format. RP comes first where both know a name, which is every official one; the partner Pokemon, moves,
 * abilities and stones carry names RP does not have, so to an RP battle nothing changes.
 */
const rpDex = require('./rp-dex');

let known = null;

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
	return known || rpDex();
}

/** Whether a format is one of the Partner section's ("[Gen 9] Partner: Everything" or its id). */
aiDex.isPartner = format => require('pokemon-showdown/dist/data/velvet/partner.js').isFormat(format);

/** A battle of the Partner section: from here on the AI knows its Pokemon. */
aiDex.learnPartner = () => {
	if (known) return;
	const partner = require('pokemon-showdown').Dex.mod('gen9partner');
	const rp = rpDex();
	known = Object.create(rp);
	known.species = both(rp.species, partner.species, ['getByID', 'getMovePool', 'getLearnsetData', 'getFullLearnset', 'learnsetParent']);
	for (const table of ['moves', 'abilities', 'items']) known[table] = both(rp[table], partner[table], ['getByID']);
	require('./velvet-pkmn').patchPartnerData();
};

aiDex.knowsPartner = () => !!known;

/** No battle of theirs is on: what was loaded for them goes, here and in the team builder. */
aiDex.forgetPartner = builder => {
	known = null;
	if (builder) builder.forget(aiDex.isPartner);
	require('pokemon-showdown/dist/data/velvet/partner.js').forget();
};

module.exports = aiDex;
