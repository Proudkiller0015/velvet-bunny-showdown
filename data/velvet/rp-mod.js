'use strict';
/**
 * The RP data, as a mod of its own, so the official formats stay vanilla.
 *
 * Everything in data/velvet - the buffs, the un-nerfs, the re-tiers, our own
 * Pokemon, moves and abilities, the Z-A Megas, Halloween - used to be written
 * straight into Showdown's base dex. The base dex is every format's dex, so
 * Gen 9 OU and Random Battle ran on RP's Normalize and RP's Luxray, and `/dt9`
 * showed our numbers as if they were Game Freak's.
 *
 * Now the base dex is left alone, and each generation RP is played in gets a mod
 * (gen9rp, gen8rp ... gen1rp) that the RP formats use. The data files in
 * data/velvet are still written as patches over a whole table, which is what
 * they have always been, so this file runs them once over a copy of the base
 * tables and keeps only what they changed: that difference is the RP layer.
 * Each mod lays it over its own generation at load.
 *
 * Over a past generation, a field is only replaced where that generation still
 * has the base value - where it has its own (Gen 8's tiers, Gen 2's
 * learnsets), the RP layer leaves it, exactly as the old in-place patch did,
 * since a generation's own entry always overrode the patched base one.
 */

const slim = require('./slim.js');

const TABLES = [
	['Pokedex', 'pokedex'],
	['Abilities', 'abilities'],
	['Moves', 'moves'],
	['Items', 'items'],
	['FormatsData', 'formats-data'],
	['Learnsets', 'learnsets'],
	// Only for the terrains Makuro and Raishin summon (abyss-shrine.js).
	['Conditions', 'conditions'],
];
// The order the dex loads them in; data/velvet/index.js copes with any order,
// but the same one keeps its logs reading the same.
const HOOK = { Abilities: 'abilities', FormatsData: 'formatsData', Items: 'items', Learnsets: 'learnsets', Moves: 'moves', Pokedex: 'pokedex', Conditions: 'conditions' };

function clone(v) {
	if (Array.isArray(v)) return v.map(clone);
	if (v && typeof v === 'object') {
		const out = {};
		for (const k of Object.keys(v)) out[k] = clone(v[k]);
		return out;
	}
	return v;
}

function same(a, b) {
	if (a === b) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	const ka = Object.keys(a);
	if (ka.length !== Object.keys(b).length) return false;
	for (const k of ka) if (!(k in b) || !same(a[k], b[k])) return false;
	return true;
}

let DIFF = null;

/*
 * The tiers RP was built on (7 Nov 2026, the owner: update Showdown's own metas "without touching rp").
 * Showdown's own formats now take their tiers from current Showdown (upstream/, scripts/sync-showdown.js),
 * which replaces the base formats-data. RP keeps the one it had: data/frozen-base is that file as the
 * package shipped it, and the RP layer is worked out from it and laid over it, so no tier shift, ban or
 * legality change upstream reaches an RP format. Without the frozen copy (it is copied in by
 * setup-config), RP simply follows the base as before.
 */
function frozenFormatsData() {
	try {
		return require('../frozen-base/formats-data.js').FormatsData;
	} catch (e) {
		return null;
	}
}

/** What data/velvet changes, table by table: whole new entries, and changed fields of existing ones. */
function diff() {
	if (DIFF) return DIFF;
	const pristine = {};
	const patched = {};
	for (const [table, file] of TABLES) {
		pristine[table] = (table === 'FormatsData' && frozenFormatsData()) || require(`../${file}.js`)[table];
		if (table === 'Learnsets') {
			slim.learnsets(pristine[table]);
			slim.forgetText(require.resolve(`../${file}.js`));
		}
		patched[table] = {};
		for (const id of Object.keys(pristine[table])) patched[table][id] = clone(pristine[table][id]);
	}
	const velvet = require('./index.js');
	for (const table of ['Abilities', 'Conditions', 'FormatsData', 'Items', 'Learnsets', 'Moves', 'Pokedex']) {
		velvet[HOOK[table]](patched[table]);
	}
	velvet.release();

	DIFF = {};
	for (const [table] of TABLES) {
		const out = DIFF[table] = {};
		for (const id of Object.keys(patched[table])) {
			const now = patched[table][id];
			const was = pristine[table][id];
			if (!was) { out[id] = { added: now }; continue; }
			const fields = {};
			const removed = [];
			let learnset = null;
			for (const k of Object.keys(now)) {
				if (same(now[k], was[k])) continue;
				if (table === 'Learnsets' && k === 'learnset' && was.learnset) {
					learnset = { add: {}, del: [] };
					for (const move of Object.keys(now.learnset)) {
						if (!same(now.learnset[move], was.learnset[move])) learnset.add[move] = now.learnset[move];
					}
					for (const move of Object.keys(was.learnset)) if (!(move in now.learnset)) learnset.del.push(move);
					continue;
				}
				fields[k] = now[k];
			}
			for (const k of Object.keys(was)) if (!(k in now)) removed.push(k);
			if (Object.keys(fields).length || removed.length || learnset) out[id] = { fields, removed, learnset, was };
		}
		// Anything data/velvet deleted outright.
		for (const id of Object.keys(pristine[table])) if (!(id in patched[table])) out[id] = { deleted: true };
	}
	return DIFF;
}

/**
 * Back to the frozen tiers wherever a dex still has the base entry (see frozenFormatsData). Also used by
 * the frozen Season 1 draft's mod (scripts/setup-config.js), whose own files may never change.
 */
function pinFrozenTiers(dex) {
	const data = dex.dataCache;
	const frozen = frozenFormatsData();
	const base = require('../formats-data.js').FormatsData;
	if (frozen && data.FormatsData && frozen !== base) {
		// Only entries no generation on the way down has its own of (an own entry replaces the base
		// one whole, unless it says `inherit`): those came from the base, and go back to the frozen ones.
		const gen = Number((/^gen(\d)/.exec(dex.currentMod) || [])[1]) || 9;
		const own = [];
		for (let g = gen; g < 9; g++) {
			try {
				own.push(require(`../mods/gen${g}/formats-data.js`).FormatsData);
			} catch (e) {
				// That generation has no tiers of its own.
			}
		}
		for (const id of new Set([...Object.keys(base), ...Object.keys(frozen)])) {
			if (same(base[id], frozen[id])) continue;
			const mine = own.find(t => t[id]);
			if (mine && !mine[id].inherit) continue;
			const entry = data.FormatsData[id];
			const next = { ...(frozen[id] || {}) };
			// An `inherit` entry keeps its own fields over the frozen base.
			if (mine) for (const k of Object.keys(mine[id])) if (k !== 'inherit') next[k] = entry[k];
			if (!(id in frozen) && !mine) delete data.FormatsData[id];
			else data.FormatsData[id] = next;
		}
	}
}

/**
 * Runs `fn` with the base formats-data swapped for the frozen one, so code that reads the base as
 * "what Showdown ships" (the draft's own rp-mod.js) still reads what it was built on.
 */
function withFrozenBase(fn) {
	const frozen = frozenFormatsData();
	const id = require.resolve('../formats-data.js');
	const cached = require.cache[id];
	if (!frozen || !cached) return fn();
	const real = cached.exports;
	cached.exports = { FormatsData: frozen };
	try {
		return fn();
	} finally {
		cached.exports = real;
	}
}

/**
 * Lay the RP layer over a mod's own tables. Called from each RP mod's
 * scripts.js init, with `this` the mod's dex; its tables are fresh objects
 * holding the parent's entries by reference, so an entry is replaced, never
 * edited, and the parent generation is untouched.
 */
function apply(dex) {
	const d = diff();
	const data = dex.dataCache;
	/*
	 * Bird, MissingNo.'s glitch type (missingno.js): the engine throws on a move of a type
	 * it has no chart row for. Neutral against everything and from everything, and marked
	 * Custom so nobody can Terastallize into a type with no weaknesses.
	 */
	if (data.TypeChart && !data.TypeChart.bird) {
		const damageTaken = {};
		for (const row of Object.values(data.TypeChart)) for (const k of Object.keys(row.damageTaken || {})) damageTaken[k] = 0;
		damageTaken.Bird = 0;
		data.TypeChart.bird = { damageTaken, isNonstandard: 'Custom' };
	}
	pinFrozenTiers(dex);
	for (const [table] of TABLES) {
		const mine = data[table];
		if (!mine) continue;
		for (const [id, change] of Object.entries(d[table])) {
			// Gen 1 has the real Wrap, which gen1-wrap.js is after.
			if (table === 'Moves' && id === 'wrap' && dex.currentMod === 'gen1rp') continue;
			if (change.deleted) { delete mine[id]; continue; }
			if (change.added) { if (!(id in mine)) mine[id] = change.added; continue; }
			const entry = mine[id];
			if (!entry) continue;
			let next = null;
			const own = k => !same(entry[k], change.was[k]);
			for (const [k, v] of Object.entries(change.fields)) {
				if (own(k)) continue;
				(next || (next = { ...entry }))[k] = v;
			}
			for (const k of change.removed) {
				if (own(k)) continue;
				next = next || { ...entry };
				delete next[k];
			}
			if (change.learnset && entry.learnset === change.was.learnset) {
				next = next || { ...entry };
				const learnset = { ...entry.learnset, ...change.learnset.add };
				for (const move of change.learnset.del) delete learnset[move];
				next.learnset = learnset;
			}
			if (next) mine[id] = next;
		}
	}
}

/** The mods, one per generation RP is played in. */
const MODS = [9, 8, 7, 6, 5, 4, 3, 2, 1].map(gen => ({ id: `gen${gen}rp`, gen, inherit: `gen${gen}` }));

/*
 * Moemon sprites (the owner, 28 Oct 2026): a look picked in the builder, carried on the set
 * as `pokeball: 'Moemon'`. The details every client gets say so (", moemon"), so the
 * opponent draws it too, at team preview, on switch-in and after a forme change. The
 * client takes the tag out before it parses the rest (client/js/velvet-data.js).
 */
// 'Moemon' is the first look, 'Moemon 2' the second, and so on (client/js/velvet-moemon.js).
const MOEMON = /^moemon[0-9]*$/;
const POKEMON = {
	getUpdatedDetails(level) {
		const details = Object.getPrototypeOf(this).getUpdatedDetails.call(this, level);
		const tag = String((this.set && this.set.pokeball) || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
		return MOEMON.test(tag) ? details + ', ' + tag : details;
	},
};

exports.apply = apply;
exports.pinFrozenTiers = pinFrozenTiers;
exports.withFrozenBase = withFrozenBase;
exports.POKEMON = POKEMON;
exports.MOEMON = MOEMON;
exports.diff = diff;
exports.MODS = MODS;
