'use strict';
/**
 * What the AI knows of this server's own Pokemon: the RP dex, and once a battle of the Partner section
 * has come up, that section's Pokemon with it (data/velvet/partner.js).
 *
 * Nothing of theirs is read before that: the server has 512 MB, and most days nobody plays a Partner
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
		if (found && found.exists) return found;
		const other = theirs.get(name);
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
aiDex.isPartner = format => /^gen9partner(?!sincrime)/.test(String(format || '').toLowerCase().replace(/[^a-z0-9]/g, ''));

/** A battle of the Partner section: from here on the AI knows its Pokemon. */
aiDex.learnPartner = () => {
	if (known) return;
	const partner = require('pokemon-showdown').Dex.mod('gen9partner');
	const rp = rpDex();
	known = Object.create(rp);
	known.species = both(rp.species, partner.species, ['getByID', 'getMovePool', 'getLearnsetData', 'getFullLearnset', 'learnsetParent']);
	for (const table of ['moves', 'abilities', 'items']) known[table] = both(rp[table], partner[table], ['getByID']);
	require('./velvet-pkmn').patchPartnerData(partner);
};

module.exports = aiDex;
