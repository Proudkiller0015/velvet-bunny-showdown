'use strict';
// The usage weight our own new Pokemon are drafted at (see rank()): a Pokemon a few per cent of teams bring.
const NEW_SPECIES_USAGE = 0.03;
// The weight Pokemon our tier table moved into a format are drafted at (see rank()).
const MOVED_USAGE = 0.08;
/*
 * How much of a draw our own players' usage decides (owner, 31 Dec 2026: "dont have it
 * determine the full meta but the bot should bring some of em more often"). The rest is
 * Smogon's usage. It was a fixed 3x before, which grew with every match counted until
 * our numbers were nearly the whole draw.
 */
const LOCAL_SHARE = 0.3;
/** What one point of our own usage weighs, so that all of it together is LOCAL_SHARE of the draw. */
function localWeight(list, usageOf, localOf) {
	let usage = 0, local = 0;
	for (const x of list) { usage += usageOf(x); local += localOf(x); }
	if (!local) return 0;
	return usage ? (LOCAL_SHARE / (1 - LOCAL_SHARE)) * usage / local : 1;   // no Smogon numbers at all: ours are what there is
}
/**
 * Legal team generation for ANY Pokemon Showdown format.
 *
 * The contract is simple: whatever format a player picks, hand back a team that
 * TeamValidator accepts for that exact format. Nothing else is trusted - every
 * set is run through the real validator, and the validator's own complaints are
 * used to repair the set. If a set cannot be repaired the species is dropped and
 * another is drawn, so an unknown or brand-new format degrades to "legal but
 * plain" rather than to "rejected challenge".
 *
 * Repair happens at two levels:
 *   - per set   (bad move / item / ability / EVs / level / tera)
 *   - per team  (shared-type clauses, total level caps, format-specific bans)
 * Team-level lessons are carried between attempts as `constraints`, so a format
 * like Monotype is solved on the retry instead of being brute-forced.
 *
 * Set quality comes from the best source that covers the species, in order:
 *   1. Smogon strategy-dex sets for THIS EXACT FORMAT  (data.pkmn.cc/sets)
 *   2. Usage statistics for this exact format          (data.pkmn.cc/stats)
 *   3. Battle Factory sets  (gens 6-9) - real competitive sets, tier tagged
 *   4. Random Battle sets   (gens 2-9) - role based movepools for every species
 *   5. Gen 1 random data    (gen 1)
 *   6. Movepool synthesis   - anything the above do not cover (LC, CAP, mods)
 *
 * 1 and 2 are fetched once per format and cached on disk; everything from 3 down
 * ships with the package, so the bot still builds legal teams with no network.
 */

const PS = require('pokemon-showdown');
const OFFICIAL = require('@pkmn/dex').Dex.forGen(9);
const { Dex, TeamValidator, Teams } = PS;
const TeamLogic = require('./team-logic');
// How often a format's bot teams are dedicated stall (see stallTeam).
const { stallShare } = require('./ladder-defaults');
const WeatherPlan = require('./weather-plan');
const { BANNED_AS, drawStaples, fitTeam, onlySets, ownSet, setsRoom, slowAttacker, tooOften, wear, wholeTeam } = require('./staples');
// About one built team in seven is a weather team, where the format can field one.
const WEATHER_SHARE = 0.15;

/**
 * The cut-Pokemon machine moves, read once from the installed copy.
 *
 * Missing is not an error: without it the bot builds exactly as it did before,
 * which is also what happens for every format that does not lend them.
 */
let CUT_MOVES = null;
function cutMoveTable() {
	if (CUT_MOVES) return CUT_MOVES;
	try {
		CUT_MOVES = require('pokemon-showdown/dist/data/velvet/cut-moves.json');
	} catch (e) {
		CUT_MOVES = {};
	}
	return CUT_MOVES;
}

// Some format handlers in the published pokemon-showdown build reference `Dex`,
// `toID` and `Teams` as globals, which only exist when the full server boots
// (Inheritance throws "Dex is not defined" otherwise). Provide them.
for (const [name, value] of [['Dex', Dex], ['toID', PS.toID], ['Teams', Teams]]) {
	if (global[name] === undefined) global[name] = value;
}

const DATA = require.resolve('pokemon-showdown/package.json').replace(/package\.json$/, 'data/random-battles/');
function tryRequire(p) { try { return require(DATA + p); } catch (e) { return null; } }

const FACTORY = {};   // gen -> { tier -> { speciesid -> {sets:[...]} } }
const RANDSETS = {};  // gen -> { speciesid -> {level, sets:[...]} }
for (let g = 1; g <= 9; g++) {
	const f = tryRequire(`gen${g}/factory-sets.json`); if (f) FACTORY[g] = f;
	const s = tryRequire(`gen${g}/sets.json`); if (s) RANDSETS[g] = s;
}
const GEN1 = tryRequire('gen1/data.json');

const fs = require('fs');
const path = require('path');
const CACHE_DIR = process.env.PS_CACHE_DIR || path.join(__dirname, '..', 'cache');
const REMOTE = 'https://data.pkmn.cc';
const CACHE_TTL = 7 * 24 * 3600 * 1000;

/*
 * Usage statistics without what nothing here reads: who it is played with and against, and every spread somebody tried
 * once. National Dex took 12.5 MB of the bots' heap, on a host with 512 MB for everything.
 */
const KEPT_SPREADS = 25;
function slim(kind, data) {
	if (kind !== 'stats' || !data || !data.pokemon) return data;
	for (const entry of Object.values(data.pokemon)) {
		for (const key of ['teammates', 'counters', 'happinesses', 'lead', 'count', 'viability']) delete entry[key];
		if (entry.spreads) entry.spreads = Object.fromEntries(Object.entries(entry.spreads).sort((a, b) => b[1] - a[1]).slice(0, KEPT_SPREADS));
	}
	// A fresh copy: the trimmed one keeps the room of what was taken out.
	return JSON.parse(JSON.stringify(data));
}

const STAT_ORDER = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/*
 * The RP tier of a Pokemon, as the RP ladders enforce it (config/custom-formats.js
 * lowTierOf): our own tier table, not National Dex's opinion (the owner, 30 Sep 2026).
 */
const RP_RANK = { AG: 8, Uber: 7, UUber: 6.5, OU: 6, UUBL: 5.5, UU: 5, RUBL: 4.5, RU: 4, NUBL: 3.5, NU: 3, PUBL: 2.5, PU: 2, ZUBL: 1.5, ZU: 1, NFE: 0, LC: 0 };
const PLAYED_IN = { UUBL: 'OU', RUBL: 'UU', NUBL: 'RU', PUBL: 'NU', ZUBL: 'PU' };
function rpTierOf(species) {
	const nd = String(species.natDexTier || '').replace(/[()]/g, '');
	if (RP_RANK[nd] !== undefined && RP_RANK[nd] > RP_RANK.RU) return nd;
	if (species.rpLowTier) return species.rpLowTier;
	const sv = String(species.tier || '').replace(/[()]/g, '');
	return RP_RANK[sv] !== undefined && RP_RANK[sv] <= RP_RANK.RU ? sv : (RP_RANK[nd] !== undefined ? nd : sv);
}
/** The tier an RP format id plays ("gen9rpuu" -> "UU"), or null for anything else. */
function formatTierOf(id) {
	const m = /rp(ubers|uuber|ou|uu|ru|nu|pu|zu)$/.exec(String(id || ''));
	return m ? ({ ubers: 'Uber', uuber: 'UUber' }[m[1]] || m[1].toUpperCase()) : null;
}
// Who our tier table moved (data/velvet/tiering.js): their usage was measured in another tier.
let MOVED = null;
function movedByUs() {
	if (MOVED) return MOVED;
	try { MOVED = new Set(Object.keys(require('../data/velvet/tiering.js').TIERS)); } catch (e) { MOVED = new Set(); }
	return MOVED;
}

/** Weighted pick from a {key: weight} usage table. */
function pickWeighted(rng, table, reject) {
	const entries = Object.entries(table || {}).filter(([k, v]) => v > 0 && (!reject || !reject(k)));
	if (!entries.length) return null;
	const total = entries.reduce((a, [, v]) => a + v, 0);
	let r = rng() * total;
	for (const [k, v] of entries) { r -= v; if (r <= 0) return k; }
	return entries[0][0];
}

/** Showdown refuses a nickname longer than this, which Cross Evolution cares about. */
const MAX_NICKNAME = 18;

const NATURES_PHYS = ['Adamant', 'Jolly'];
const NATURES_SPEC = ['Modest', 'Timid'];
const NATURES_BULK = ['Careful', 'Bold', 'Impish', 'Calm'];
const ITEM_PREFS = ['Leftovers', 'Life Orb', 'Choice Band', 'Choice Specs', 'Choice Scarf',
	'Assault Vest', 'Heavy-Duty Boots', 'Focus Sash', 'Rocky Helmet', 'Sitrus Berry', 'Eviolite'];

/*
 * How much each kind of set suits each archetype (24 Sep 2026), from the
 * archetype descriptions in docs/teambuilding-checklist.md section 2 and
 * Pinkacross's pacing and passivity (B7, B8 in docs/research-pinkacross.md):
 * hyper offense wants setup, Choice breakers and win-or-fail-fast items and no
 * passive walls; bulky offense a sweeper, breakers and pivots; balance
 * breakers, pivots and walls, and no one-use items ("no temporary items on
 * balance and bulkier"); stall walls, with a setup wall its wincon. A factor
 * per feature a set has, multiplied; 1 is neutral.
 */
const ARCHETYPE_WEIGHTS = {
	// Choice on hyper offense is below neutral: "avoid it on HO, which has no switch-ins" (Pinkacross, R-T12).
	'hyper offense': { setup: 3, choice: 0.8, oneUse: 1.5, pivot: 1, wall: 0.25 },
	'bulky offense': { setup: 1.5, choice: 1.8, oneUse: 0.7, pivot: 1.6, wall: 1 },
	balance: { setup: 0.8, choice: 1.8, oneUse: 0.3, pivot: 2, wall: 2 },
	stall: { setup: 0.7, choice: 0.3, oneUse: 0.2, pivot: 1, wall: 4 },
};
/*
 * How often a draft aims at each: the offense-to-balance middle is what the
 * ladder plays most. Stall is not drawn here any more (24 Sep 2026): a usage
 * draft aimed at stall came out as an offense-usage team with bulkier sets,
 * because stall's Pokemon are exactly the ones usage ranks low. Stall has its
 * own path, by role (src/stall-builder.js), at the share stallShare() gives
 * each format (src/ladder-defaults.js).
 */
const ARCHETYPE_ODDS = [['hyper offense', 0.28], ['bulky offense', 0.33], ['balance', 0.39]];

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Curated JSON is inconsistent about single value vs array - normalise. */
function arr(v) { return v === undefined || v === null ? null : Array.isArray(v) ? v : [v]; }
function pick(rng, a) { return a[Math.floor(rng() * a.length)]; }
function shuffled(rng, a) {
	const out = a.slice();
	for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
	return out;
}

/** Abilities that make their holder resist or ignore a type: see resistGaps. */
const TAKES = {
	flashfire: ['Fire'], wellbakedbody: ['Fire'], heatproof: ['Fire'], waterbubble: ['Fire'], thickfat: ['Fire', 'Ice'],
	waterabsorb: ['Water'], stormdrain: ['Water'], dryskin: ['Water'], voltabsorb: ['Electric'], lightningrod: ['Electric'], motordrive: ['Electric'],
	levitate: ['Ground'], eartheater: ['Ground'], sapsipper: ['Grass'], purifyingsalt: ['Ghost'],
};

class TeamBuilder {
	constructor() {
		// Each cached format context costs roughly 4MB (its own TeamValidator, a
		// format-specific Dex and a species pool). Caching all 283 formats would
		// be well over a gigabyte, so this is an LRU with a hard cap: a busy
		// server stays flat no matter how many formats players wander through.
		this.maxContexts = Number(process.env.PS_FORMAT_CACHE || 8);
		this.formats = new Map();     // insertion order is used as LRU order
		this.speciesOk = new Map();   // `${formatId}|${speciesid}` -> boolean
		this.smogon = new Map();      // formatId -> strategy-dex sets | null
		this.usage = new Map();       // formatId -> usage stats | null
		this.fetchedAt = new Map();   // `${kind}|${formatId}` -> when it was loaded; see prefetch()
		this.inflight = new Map();    // formatId -> the prefetch already under way
		this.parsed = new Map();      // cache file -> {mtimeMs, data}, shared between formats; see fetchJSON()
		this.refused = new WeakMap(); // set -> move ids the validator refused for it; see sane()
		this.ownIvs = new WeakSet();  // sets whose IVs are the builder's to choose (the source gave none); see sane()
	}

	/** Random-team formats are generated server-side; we must NOT send a team. */
	needsTeam(formatId) {
		const format = Dex.formats.get(formatId);
		return format.exists && !format.team;
	}

	/** Drop the least recently used format contexts once over the cap. */
	evict() {
		while (this.formats.size > this.maxContexts) {
			const oldest = this.formats.keys().next().value;
			this.formats.delete(oldest);
			// Its per-species verdicts are only meaningful for that format.
			const prefix = `${oldest}|`;
			for (const k of this.speciesOk.keys()) {
				if (k.startsWith(prefix)) this.speciesOk.delete(k);
			}
			// The Smogon/usage payloads for a format we are no longer building
			// are on disk anyway, so let them go too.
			this.smogon.delete(oldest);
			this.usage.delete(oldest);
			this.fetchedAt.delete(`sets|${oldest}`);
			this.fetchedAt.delete(`stats|${oldest}`);
		}
		// A parsed file nobody holds any more goes too, or the sharing above
		// would quietly become a cache of everything ever read.
		const held = new Set([...this.smogon.values(), ...this.usage.values()]);
		for (const [file, entry] of this.parsed) {
			const data = entry.data;
			if (data && !held.has(data) && !held.has(data.pokemon)) this.parsed.delete(file);
		}
	}

	// ------------------------------------------------------- remote Smogon data
	/**
	 * Pull the Smogon strategy-dex sets and usage stats for this format. Call and
	 * await this before build() to get format-accurate sets; skipping it (or
	 * having no network) just falls through to the bundled sources.
	 */
	async prefetch(formatId) {
		const id = Dex.formats.get(formatId).id;
		/*
		 * Once per format, not once per game.
		 *
		 * This was called before every challenge and every time a ladder queue
		 * went back into the queue, and every call read the cached file off disk
		 * and parsed it again - for gen9ou the usage stats alone are about 9MB of
		 * heap once parsed. The copy it replaced was only garbage if nothing still
		 * held it, and every AI mid-battle did, so a busy few minutes meant a
		 * dozen copies of the same statistics alive at once; the heap limit of
		 * the process running the bots was being hit by that and nothing else.
		 *
		 * The data is the same file for a week (CACHE_TTL), so what is already in
		 * memory is kept until then and every caller shares the one copy. Nothing
		 * writes to it. A kind that came back empty - offline, or a format Smogon
		 * has no page for - is still asked again next time, exactly as before, so
		 * an outage does not stick. Callers arriving together share one read.
		 */
		const fresh = (kind, map) => !!map.get(id) && Date.now() - (this.fetchedAt.get(`${kind}|${id}`) || 0) < CACHE_TTL;
		const load = (kind, map, pickData) => {
			if (fresh(kind, map)) return null;
			return this.fetchJSON(kind, id).then(d => {
				map.set(id, pickData(d));
				this.fetchedAt.set(`${kind}|${id}`, Date.now());
			});
		};
		if (fresh('sets', this.smogon) && fresh('stats', this.usage)) return;
		if (this.inflight.has(id)) return this.inflight.get(id);
		const loading = Promise.all([
			load('sets', this.smogon, d => d),
			load('stats', this.usage, d => d && d.pokemon),
		]).finally(() => this.inflight.delete(id));
		this.inflight.set(id, loading);
		return loading;
	}

	/** Formats data.pkmn.cc might file this format under, most specific first. */
	remoteAliases(id) {
		// Pokemon of these names, but a fan game's: other stats, movepools and tiers.
		if (Dex.formats.get(id).fanGame) return [];
		const out = [id];
		const trimmed = id.replace(/(blitz|bo3|bo5|suspecttest|beta|classic)$/, '');
		if (trimmed !== id) out.push(trimmed);
		const gen = (id.match(/^gen(\d)/) || [])[1];
		if (gen) {
			if (/doubles/.test(id)) out.push(`gen${gen}doublesou`);
			else if (/vgc|bss|battlestadium/.test(id)) out.push(`gen${gen}vgc2024regh`, `gen${gen}battlestadiumsingles`);
			else {
				/*
				 * Our own singles read National Dex, not Gen 9 OU (the owner, 1 Jan 2027: "this meta is closer to gen 8"):
				 * Megas, Z-Moves, Pursuit and every old Pokemon. Of what people brought to 316 RP OU games it knows 79%,
				 * Gen 9 OU 64% and Gen 8 OU 49%.
				 */
				if (/^gen9rp/.test(id)) out.push('gen9nationaldex');
				out.push(`gen${gen}ou`);
			}
		}
		return [...new Set(out)];
	}

	async fetchJSON(kind, id) {
		for (const alias of this.remoteAliases(id)) {
			const file = path.join(CACHE_DIR, kind, `${alias}.json`);
			try {
				const stat = fs.statSync(file);
				if (Date.now() - stat.mtimeMs < CACHE_TTL) {
					/*
					 * One parse per file, however many formats read it.
					 *
					 * Formats Smogon has no page for borrow a neighbour's -
					 * RP Battle and RP OU both fall back to National Dex - and each was
					 * given its own parse of the same file: 4.5MB of heap apiece
					 * for identical usage statistics, sitting side by side from
					 * the moment the ladder queues came up. Same file, same
					 * modification time, same object.
					 */
					const seen = this.parsed.get(file);
					if (seen && seen.mtimeMs === stat.mtimeMs) {
						if (seen.data === null) continue;
						return seen.data;
					}
					const raw = fs.readFileSync(file, 'utf8');
					const data = raw === 'null' ? null : slim(kind, JSON.parse(raw));
					this.parsed.set(file, { mtimeMs: stat.mtimeMs, data });
					if (data === null) continue;
					return data;
				}
			} catch (e) { /* not cached yet */ }

			let data = null;
			try {
				const res = await fetch(`${REMOTE}/${kind}/${alias}.json`, { signal: AbortSignal.timeout(15000) });
				if (res.ok) data = await res.json();
			} catch (e) { return null; }   // offline: do not poison the cache
			try {
				fs.mkdirSync(path.join(CACHE_DIR, kind), { recursive: true });
				fs.writeFileSync(file, JSON.stringify(data));
			} catch (e) { /* read-only fs is fine */ }
			if (data) return slim(kind, data);
		}
		return null;
	}

	context(formatId) {
		const key = Dex.formats.get(formatId).id;
		if (this.formats.has(key)) {
			// Re-insert so the most recently used format is last in iteration order.
			const cached = this.formats.get(key);
			this.formats.delete(key);
			this.formats.set(key, cached);
			return cached;
		}

		const format = Dex.formats.get(key);
		if (!format.exists) throw new Error(`Unknown format: ${formatId}`);
		const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
		// A fan game of Megas alone (Partner: Espionage): the stone each of its official Pokemon can hold.
		// So have the rulesets with Megas (ruleset.js); the other formats go on as they did.
		const { rulesetOf, stonesOf } = require('pokemon-showdown/dist/data/velvet/ruleset.js');
		const stones = partner.isFormat(key) ? partner.stonesOf(format.partnerGame) : rulesetOf(key) ? stonesOf(key) : format.fanGame === 'espionage' ? partner.stonesOf('espionage') : null;
		const validator = new TeamValidator(format);
		const dex = validator.dex;
		const ruleTable = validator.ruleTable;

		const pool = [];
		// The Partner section's formats: a fan game's own Pokemon, or the official ones and some of theirs.
		// In a fan game's own format (Fangames) its own ones, and as many official ones of its upper tiers.
		const games = format.fanGame ? require('pokemon-showdown/dist/data/velvet/fangame.js') : partner.isFormat(key) ? partner : null;
		const draw = games && games.draw(format.fanGame || format.partnerGame, this.partnerDraws = (this.partnerDraws || 0) + 1, key);
		for (const species of draw ? draw.map(id => dex.species.get(id)) : dex.species.all()) {
			if (species.battleOnly || species.isNonstandard === 'Custom') continue;
			if (species.forme && species.forme.startsWith('Mega')) continue;
			// (Pirouette Meloetta with its Reveal Glass is one of ours, and the bots play it.)
			if ((species.requiredItem && species.id !== 'meloettapirouette') || species.requiredMove) continue;
			if (ruleTable.isBannedSpecies(species)) continue;
			// Collab and Touhou Pokemon are legal in the RP Battle formats too, but the bot only brings
			// them to their own tier: Collab to RP Collab, Touhou to RP Touhou.
			if (species.tier === 'Collab' && !/rpcollab$/.test(format.id)) continue;
			if (species.tier === 'Touhou' && !/rptouhou$/.test(format.id)) continue;
			// Every partner Pokemon has a learnset (scripts/import-partner.js), unpacked only for those drawn.
			if (!species.game && !dex.species.getMovePool(species.id).size) continue;
			pool.push(species);
		}

		// Items that actually exist in this format's dex, preferred ones first.
		const items = [];
		// Not an item from a later generation: Gen 2 has no Life Orb, and a list that offered one refilled Item Clause slots with it.
		for (const name of ITEM_PREFS) { const it = dex.items.get(name); if (it.exists && it.isNonstandard !== 'Future' && it.gen <= dex.gen && !ruleTable.isBanned(`item:${it.id}`)) items.push(it.name); }
		if (!items.length) {
			for (const it of dex.items.all()) { if (it.exists && !it.isNonstandard && !ruleTable.isBanned(`item:${it.id}`)) items.push(it.name); if (items.length > 40) break; }
		}

		const ctx = {
			id: key, format, validator, dex, ruleTable,
			gen: dex.gen,
			size: Math.max(ruleTable.minTeamSize || 1, Math.min(ruleTable.maxTeamSize || 6, 6)),
			level: ruleTable.adjustLevel || ruleTable.defaultLevel || ruleTable.maxLevel || 100,
			gameType: format.gameType || 'singles',
			pool, items, stones,
		};
		this.formats.set(key, ctx);
		this.evict();
		return ctx;
	}

	/** Let go of the formats `gone` says yes to: each holds a validator and a dex. */
	forget(gone) {
		for (const map of [this.formats, this.smogon, this.usage]) for (const id of [...map.keys()]) if (gone(id)) map.delete(id);
		for (const key of [...this.speciesOk.keys()]) if (gone(key.split('|')[0])) this.speciesOk.delete(key);
	}

	// ------------------------------------------------------------ set sourcing
	/*
	 * Whether a forme can borrow its base species' sets: a Gmax or cosmetic forme
	 * can, a regional one cannot. Zapdos-Galar took Zapdos's Static, Thunder Wave
	 * and Discharge, failed validation and was rebuilt from its learnset into
	 * Aerial Ace, Brick Break, Counter and Light Screen.
	 */
	sameAsBase(ctx, species) {
		const base = ctx.dex.species.get(species.baseSpecies);
		/*
		 * Same types is not enough: Ursaluna-Bloodmoon is Ground/Normal like Ursaluna,
		 * borrowed its Guts + Flame Orb Facade set and ran a Flame Orb with Mind's Eye
		 * (owner, 24 Sep 2026). A forme that borrows must also keep the stats and the
		 * abilities - which is what a cosmetic or Gmax forme does.
		 */
		const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
		return base.exists && base.types.join() === species.types.join() && !species.forme.match(/alola|galar|hisui|paldea/i) &&
			same(base.baseStats, species.baseStats) && same(Object.values(base.abilities).sort(), Object.values(species.abilities).sort());
	}

	/*
	 * Which of a species' sets suits the team being built (24 Sep 2026).
	 *
	 * The draw took one of a species' Smogon sets at random, so a hyper offense
	 * draft got the Specially Defensive Clefable and a balance one the Booster
	 * Energy sweeper. "Mixing archetypes is the #1 mistake": a passive set on
	 * hyper offense, a one-shot set on balance, which plays a long game
	 * (Pinkacross, The #1 Team Building Mistake; B8 in docs/research-pinkacross.md).
	 * The same species belongs on either team - "it depends on the set, not the
	 * species: Curse Dondozo fits HO, Specs Iron Valiant fits balance" - so the
	 * choice is between its sets, read off their moves and items: setup, Choice,
	 * one-use item, pivot, and walls (recovery or Leftovers/Helmet with few
	 * attacks). Still a weighted draw, so every set keeps a chance.
	 */
	setFeatures(ctx, raw) {
		const dex = ctx.dex;
		const all = [];
		for (const slot of raw.moves || []) for (const m of arr(slot) || []) all.push(dex.moves.get(m));
		const firsts = (raw.moves || []).map(slot => dex.moves.get((arr(slot) || [])[0] || ''));
		const items = (arr(raw.item) || []).map(i => toID(i));
		const RS = require('./role-sets');
		const attacks = firsts.filter(m => m.exists && m.category !== 'Status').length;
		return {
			setup: all.some(m => RS.SETUP.includes(m.id)),
			choice: items.some(i => RS.CHOICE_ITEMS.includes(i)),
			oneUse: items.some(i => TeamLogic.ONE_USE_ITEMS.includes(i)),
			pivot: all.some(m => TeamLogic.MOVES.pivot.includes(m.id)),
			wall: attacks <= 2 && (all.some(m => RS.RECOVERY.includes(m.id)) || items.some(i => ['leftovers', 'rockyhelmet', 'blacksludge'].includes(i))),
		};
	}

	pickByArchetype(ctx, sets, rng, archetype, keys) {
		if (!archetype || sets.length < 2) return keys[Math.floor(rng() * keys.length)];
		const W = ARCHETYPE_WEIGHTS[archetype] || {};
		const entries = sets.map((raw, i) => {
			const f = this.setFeatures(ctx, raw);
			let w = 1;
			for (const k of Object.keys(f)) if (f[k] && W[k] !== undefined) w *= W[k];
			return [keys[i], w];
		});
		const total = entries.reduce((n, [, w]) => n + w, 0);
		let r = rng() * total;
		for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
		return entries[entries.length - 1][0];
	}

	/** A real Smogon analysis set for this species in this exact format. */
	smogonSet(ctx, species, rng, archetype = null) {
		const data = this.smogon.get(ctx.id);
		if (!data) return null;
		const entry = data[species.name] || (this.sameAsBase(ctx, species) && data[species.baseSpecies]);
		if (!entry) return null;
		const names = Object.keys(entry);
		if (!names.length) return null;
		const s = entry[this.pickByArchetype(ctx, names.map(n => entry[n]), rng, archetype, names)] || entry[pick(rng, names)];

		// A move slot is either a move or a list of alternatives for that slot.
		// If the drawn alternative is already on the set, take another from the
		// same slot rather than silently handing back a three-move Pokemon.
		const moves = [];
		for (const slot of s.moves || []) {
			const options = shuffled(rng, arr(slot) || []);
			const choice = options.find(m => m && !moves.includes(m));
			if (choice) moves.push(choice);
		}
		// `evs`/`ivs` are either one spread or a list of spreads to choose from.
		const spread = v => (v ? { ...pick(rng, arr(v)) } : undefined);
		return {
			moves,
			item: s.item ? pick(rng, arr(s.item)) : undefined,
			ability: s.ability ? pick(rng, arr(s.ability)) : undefined,
			nature: s.nature ? pick(rng, arr(s.nature)) : undefined,
			evs: spread(s.evs),
			ivs: spread(s.ivs),
			teraType: s.teratypes ? pick(rng, arr(s.teratypes)) : undefined,
			level: s.level,
			source: 'smogon',
		};
	}

	/** Fall back to what people actually run: sample the format's usage stats. */
	usageSet(ctx, species, rng) {
		const stats = this.usage.get(ctx.id);
		if (!stats) return null;
		const entry = stats[species.name] || (this.sameAsBase(ctx, species) && stats[species.baseSpecies]);
		if (!entry || !entry.moves) return null;

		/*
		 * The item first, then moves that go with it (24 Sep 2026). Usage statistics
		 * count moves and items apart, so drawing each on its own stapled a Choice
		 * Band to Will-O-Wisp (Dragapult) and a Scarf to Protect (Landorus): every
		 * pair is common, the combination is nobody's set. With a Choice item or an
		 * Assault Vest a status move is skipped (Trick and Switcheroo aside, which
		 * hand the Choice item over); a second setup move is skipped always.
		 */
		const item = entry.items ? pickWeighted(rng, entry.items, k => k === 'Nothing') || undefined : undefined;
		const itemId = toID(item);
		const RS = require('./role-sets');
		const locked = RS.CHOICE_ITEMS.includes(itemId) || itemId === 'assaultvest';
		const moves = [];
		const fits = name => {
			const move = ctx.dex.moves.get(name);
			if (!move.exists) return true;
			if (locked && move.category === 'Status' && !(itemId !== 'assaultvest' && ['trick', 'switcheroo'].includes(move.id))) return false;
			if (RS.SETUP.includes(move.id) && moves.some(n => RS.SETUP.includes(toID(n)))) return false;
			return true;
		};
		for (let i = 0; i < 40 && moves.length < 4; i++) {
			const m = pickWeighted(rng, entry.moves, k => k === 'Nothing' || moves.includes(k) || !fits(k));
			if (!m) break;
			moves.push(m);
		}
		if (!moves.length) return null;

		const raw = {
			moves,
			item,
			ability: entry.abilities ? pickWeighted(rng, entry.abilities) || undefined : undefined,
			teraType: entry.teraTypes ? pickWeighted(rng, entry.teraTypes) || undefined : undefined,
			source: 'usage',
		};
		const spread = entry.spreads ? pickWeighted(rng, entry.spreads) : null;
		if (spread) {
			const [nature, nums] = spread.split(':');
			const parts = (nums || '').split('/').map(n => parseInt(n, 10));
			if (parts.length === 6 && parts.every(n => !isNaN(n))) {
				raw.nature = nature;
				raw.evs = {};
				STAT_ORDER.forEach((st, i) => { if (parts[i]) raw.evs[st] = parts[i]; });
			}
		}
		return raw;
	}

	/** A move that raises the user's own stats - dead weight when locked in. */
	isSetupMove(ctx, moveName) {
		const move = ctx.dex.moves.get(moveName);
		if (!move.exists || move.category !== 'Status') return false;
		const boosts = move.boosts || (move.self && move.self.boosts);
		if (!boosts) return false;
		if (move.target !== 'self' && move.target !== 'adjacentAlly' && move.target !== 'allySide') return false;
		return Object.values(boosts).some(v => v > 0);
	}

	/**
	 * Keep a set internally coherent. Curated data is mixed and matched across
	 * slots, so a Choice item can end up stapled to a setup move - which is the
	 * single most obvious "the bot does not know what it is doing" tell.
	 * Utility status (Trick, Defog, Healing Wish, ...) stays: those are real sets.
	 */
	sanitize(ctx, species, set, rng) {
		const item = ctx.dex.items.get(set.item || '');
		const isChoice = /^(choiceband|choicespecs|choicescarf)$/.test(item.id);
		const isAV = item.id === 'assaultvest';
		if (!isChoice && !isAV) return set;

		const bad = set.moves.filter(m => {
			if (isAV) return ctx.dex.moves.get(m).category === 'Status';
			return this.isSetupMove(ctx, m);
		});
		if (!bad.length) return set;

		set.moves = set.moves.filter(m => !bad.includes(m));
		const pool = [...ctx.dex.species.getMovePool(species.id)]
			.map(id => ctx.dex.moves.get(id))
			.filter(m => m.exists && m.category !== 'Status' && !set.moves.includes(m.name));
		// STAB first so the replacement is actually worth clicking.
		pool.sort((a, b) => (species.types.includes(b.type) ? 1 : 0) - (species.types.includes(a.type) ? 1 : 0) ||
			(b.basePower || 0) - (a.basePower || 0));
		for (const m of pool) { if (set.moves.length >= 4) break; set.moves.push(m.name); }

		// Nothing left to click means the item was the wrong call, not the moves.
		if (!set.moves.length) { set.item = 'Leftovers'; set.moves = bad.slice(0, 4); }
		return set;
	}

	/** Every item this format allows, as ids (cached on the context): what itemFor() may choose from. */
	itemIds(ctx) {
		if (ctx.itemIds) return ctx.itemIds;
		const ids = new Set();
		for (const it of ctx.dex.items.all()) {
			if (!it.exists || it.isPokeball || it.megaStone || it.zMove || it.isGem) continue;
			if (it.isNonstandard && it.isNonstandard !== 'Custom') continue;
			if (ctx.ruleTable.isBanned(`item:${it.id}`)) continue;
			ids.add(it.id);
		}
		ctx.itemIds = ids;
		return ids;
	}

	/** The item that suits a finished set, from this format's items less `taken` (names): RS.itemFor on its inferred role. */
	fitItem(ctx, set, taken = new Set()) {
		const RS = require('./role-sets');
		const takenIds = new Set([...taken].map(toID));
		const free = new Set([...this.itemIds(ctx)].filter(id => !takenIds.has(id)));
		return RS.itemFor(ctx.dex, ctx.dex.species.get(set.species), { role: RS.inferRole(ctx.dex, set), ability: set.ability }, set.moves,
			RS.sideOf(ctx.dex, set), free, { threats: this.threats(ctx) }) || '';
	}

	/** Whether this format lets the species use a move, by the validator's own learn check. */
	canLearn(ctx, species, moveName) {
		const move = ctx.dex.moves.get(moveName);
		if (!move.exists) return false;
		try {
			if (ctx.ruleTable.isBanned(`move:${move.id}`)) return false;
			const v = ctx.validator;
			const check = (ctx.ruleTable.checkCanLearn && ctx.ruleTable.checkCanLearn[0]) || v.checkCanLearn;
			return !check.call(v, move, species, v.allSources(species), { species: species.name, name: species.name, level: ctx.level });
		} catch (e) {
			return false;
		}
	}

	/*
	 * Set sanity on every set the draw makes (24 Sep 2026): RS.repairSet() with
	 * this format's learn check, so a repair never swaps a bad move for an
	 * illegal one. Replaces sanitize() on the build path (kept for callers):
	 * that only knew Choice + setup and Assault Vest + status, and left Choice
	 * Specs with Protect, a Wide Lens and a two-move Pangoro alone. An item-less
	 * set (Random Battle data, the learnset) gets its item here, from its moves.
	 */
	sane(ctx, species, set, rng, constraints = {}) {
		const RS = require('./role-sets');
		const noItems = constraints.noItems || ctx.gen < 2;
		const oneUse = !['balance', 'stall'].includes(constraints.archetype);
		if (!noItems && !set.item) {
			const allowed = this.itemIds(ctx);
			set.item = RS.itemFor(ctx.dex, species, { role: RS.inferRole(ctx.dex, set), ability: set.ability }, set.moves, RS.sideOf(ctx.dex, set), allowed, { oneUse, threats: this.threats(ctx) }) ||
				ctx.items.find(name => allowed.has(toID(name))) || '';
		}
		if (constraints.onlyMove) return set;
		const cache = new Map();
		RS.repairSet(ctx.dex, set, {
			rng, threats: this.threats(ctx), allowedItems: noItems ? null : this.itemIds(ctx), items: !noItems,
			oneUse, gameType: ctx.gameType, avoid: this.refused.get(set) || null,
			canLearn: name => { if (!cache.has(name)) cache.set(name, this.canLearn(ctx, species, name)); return cache.get(name); },
		});
		// The Mega it will be decides the attacks, not the Pokemon it starts as.
		if (!noItems) RS.buildForMega(ctx.dex, set, { canLearn: name => this.canLearn(ctx, species, name) });
		// The repair can trade one status move for another (Guzzlord's Grand Feast for Toxic): then the vest goes, not the move.
		if (!noItems && toID(set.item) === 'assaultvest' && set.moves.some(m => ctx.dex.moves.get(m).category === 'Status')) {
			const allowed = new Set([...this.itemIds(ctx)].filter(id => id !== 'assaultvest'));
			set.item = RS.itemFor(ctx.dex, species, { role: RS.inferRole(ctx.dex, { ...set, item: '' }), ability: set.ability }, set.moves, RS.sideOf(ctx.dex, set), allowed, { oneUse, threats: this.threats(ctx) }) ||
				(allowed.has('leftovers') ? 'Leftovers' : '');
		}
		// 0 Attack on a set with no physical attack, 0 Speed on a slow Trick Room user, for the moves it ended with.
		if (this.ownIvs.has(set) && !constraints.noEVs) {
			const ivs = RS.ivsFor(ctx.dex, species, set.moves);
			if (ivs) set.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...ivs };
			else delete set.ivs;
		}
		return set;
	}

	/** The species whose sheets this server changed (data/velvet/unnerfs.js). */
	changedSpecies() {
		if (this._changed) return this._changed;
		this._changed = {};
		try {
			for (const id of require('pokemon-showdown/dist/data/velvet/unnerfs.js').CHANGED.species || []) this._changed[id] = true;
		} catch (e) { /* no custom data installed */ }
		return this._changed;
	}

	/**
	 * A set for a Pokemon this server rebuilt, from its role sets (src/role-sets.js).
	 *
	 * Smogon's analyses and Showdown's Random Battle data describe the Pokemon we
	 * changed, not the one we have: they gave Spiritomb Infiltrator and no Soul
	 * Toll, Glaceon a Calm Mind Wish set rather than the snow sweeper, and Togekiss
	 * three moves and an Eviolite. Where a species carries an ability or a move of
	 * ours, its own kit comes first.
	 */
	velvetSet(ctx, species, rng, archetype = null) {
		try {
			const RS = require('./role-sets');
			const roles = RS.roleSets(ctx.dex, species.name);
			if (!roles.length) return null;
			const changed = this.changedSpecies();
			/*
			 * Only for a Pokemon this server actually rebuilt: its sheet changed, it has an
			 * ability of ours, or it owns a signature move. Being able to learn a move we
			 * handed round (Wave Charge, Oxidize) is not the same thing - that took Smogon's
			 * Alomomola set away and gave a defensive Pokemon a Speed-boosting attack.
			 */
			const ours = changed[species.id] || changed[ctx.dex.species.get(species.baseSpecies).id] ||
				roles.some(r => r.abilities.some(a => ctx.dex.abilities.get(a).num < 0) ||
					r.movepool.some(m => { const move = ctx.dex.moves.get(m); return move.num < 0 && !move.velvetShared; }));
			if (!ours) return null;
			// One set per role, and the one that makes the most of this Pokemon wins: what
			// its attacks are worth, with its own moves and ability counting for more.
			let set = null, best = -Infinity;
			for (const role of roles) {
				const candidate = RS.buildSet(ctx.dex, species.name, { role: role.role, rng, level: ctx.level, threats: this.threats(ctx), archetype, allowedItems: this.itemIds(ctx) });
				if (!candidate || candidate.moves.length < 3) continue;
				let value = 0;
				for (const name of candidate.moves) {
					const move = ctx.dex.moves.get(name);
					if (move.category !== 'Status') value += RS.attackValue(species, move);
					if (move.num < 0) value += 40;
				}
				if (ctx.dex.abilities.get(candidate.ability).num < 0) value += 60;
				// A role that suits the team being built counts for a little (RS.archetypeFit).
				if (archetype) value *= 0.85 + 0.15 * RS.archetypeFit(candidate.role, archetype);
				if (value > best) { best = value; set = candidate; }
			}
			if (!set || set.moves.length < 3) return null;
			return {
				moves: set.moves, ability: set.ability, item: set.item,
				nature: set.nature, evs: { ...set.evs }, teraType: set.teraType, ivs: set.ivs ? { ...set.ivs } : undefined,
				source: 'velvet',
			};
		} catch (e) { return null; }
	}

	curatedSet(ctx, species, rng, archetype = null) {
		const id = species.id, gen = ctx.gen;

		// What this server made of it comes before what the outside world remembers.
		const ours = this.velvetSet(ctx, species, rng, archetype);
		if (ours && ours.moves.length) return ours;
		const smogon = this.smogonSet(ctx, species, rng, archetype);
		if (smogon && smogon.moves.length) return smogon;
		const usage = this.usageSet(ctx, species, rng);
		if (usage && usage.moves.length) return usage;

		const fac = FACTORY[gen];
		if (fac) {
			const tiers = shuffled(rng, Object.keys(fac)).filter(t => fac[t][id] && fac[t][id].sets && fac[t][id].sets.length);
			if (tiers.length) {
				const list = fac[pick(rng, tiers)][id].sets;
				const s = list[this.pickByArchetype(ctx, list, rng, archetype, list.map((x, i) => i))];
				const moveSlots = (s.moves || []).map(slot => pick(rng, arr(slot) || []));
				return {
					moves: moveSlots.filter(m => m),
					item: s.item ? pick(rng, arr(s.item)) : undefined,
					ability: s.ability ? pick(rng, arr(s.ability)) : undefined,
					nature: s.nature ? pick(rng, arr(s.nature)) : undefined,
					evs: s.evs ? { ...s.evs } : undefined,
					ivs: s.ivs ? { ...s.ivs } : undefined,
					teraType: s.teraType ? pick(rng, arr(s.teraType)) : undefined,
					source: 'factory',
				};
			}
		}

		/*
		 * A role set before a Random Battle movepool (24 Sep 2026), in the ninth
		 * generation where role-sets.js reads the same data: chooseMoves() took
		 * three random attacks and a random status move, which is how Pangoro
		 * came out as Snarl, Shuffle Jab, Low Sweep and Quash. RS.buildSet()
		 * picks by role - STAB, the role's job, coverage against the format's
		 * threats - from everything the species learns, this server's moves
		 * included, and covers species no data has a set for.
		 */
		if (gen >= 9) {
			try {
				const RS = require('./role-sets');
				const built = RS.buildSet(ctx.dex, species.name, { rng, level: ctx.level, threats: this.threats(ctx), archetype, allowedItems: this.itemIds(ctx) });
				if (built && built.moves.length >= 3) {
					return {
						moves: built.moves, ability: built.ability, item: built.item || undefined, nature: built.nature,
						evs: { ...built.evs }, teraType: built.teraType, source: 'roles',
					};
				}
			} catch (e) { /* fall through to the Random Battle data */ }
		}

		const rs = RANDSETS[gen];
		if (rs && rs[id] && rs[id].sets && rs[id].sets.length) {
			const s = pick(rng, rs[id].sets);
			const movepool = (arr(s.movepool) || []).map(m => ctx.dex.moves.get(m).name).filter(m => m);
			return {
				moves: this.chooseMoves(ctx, species, movepool, rng),
				ability: s.abilities ? pick(rng, arr(s.abilities)) : undefined,
				teraType: s.teraTypes ? pick(rng, arr(s.teraTypes)) : undefined,
				source: 'randbats',
			};
		}

		if (gen === 1 && GEN1 && GEN1[id] && GEN1[id].moves) {
			return { moves: GEN1[id].moves.map(m => ctx.dex.moves.get(m).name), source: 'gen1' };
		}
		return null;
	}

	/** Four moves from a bigger pool: keep the damage, cap the status, STAB first. */
	chooseMoves(ctx, species, movepool, rng) {
		const moves = movepool.map(m => ctx.dex.moves.get(m)).filter(m => m.exists);
		if (moves.length <= 4) return moves.map(m => m.name);
		const damaging = shuffled(rng, moves.filter(m => m.category !== 'Status'));
		const status = shuffled(rng, moves.filter(m => m.category === 'Status'));
		damaging.sort((a, b) => (species.types.includes(b.type) ? 1 : 0) - (species.types.includes(a.type) ? 1 : 0));

		const out = [];
		for (const m of damaging) { if (out.length >= 3) break; out.push(m.name); }
		for (const m of status) { if (out.length >= 4) break; out.push(m.name); }
		for (const m of damaging) { if (out.length >= 4) break; if (!out.includes(m.name)) out.push(m.name); }
		return out.slice(0, 4);
	}

	/**
	 * Which Pokemon this server changed, and what each of them gained.
	 *
	 * Read from the buff module itself rather than listed here, and read from the
	 * *installed* copy - the one inside the package, which is the copy that has
	 * actually run and therefore the only one whose record of what it did is
	 * filled in. Ours is the same file with an empty table.
	 *
	 * Missing is not an error: on a plain checkout with no buffs installed this
	 * is an empty object and everything below it quietly does nothing.
	 */
	/**
	 * Whole new Pokemon this server added (data/velvet/abyss-shrine.js, collab.js, touhou.js),
	 * by id. The collab ones only ever reach the draft in RP Collab and the Touhou ones in RP
	 * Touhou: context() leaves them out of every other format's pool, the RP Battle formats included.
	 */
	newSpecies() {
		if (this._newSpecies) return this._newSpecies;
		try {
			this._newSpecies = new Set([
				...require('pokemon-showdown/dist/data/velvet/abyss-shrine.js').SPECIES,
				...require('pokemon-showdown/dist/data/velvet/collab.js').SPECIES,
				...require('pokemon-showdown/dist/data/velvet/touhou.js').SPECIES,
			]);
		} catch (e) {
			this._newSpecies = new Set();
		}
		return this._newSpecies;
	}

	buffed() {
		if (this._buffed) return this._buffed;
		try {
			const buffs = require('pokemon-showdown/dist/data/velvet/buffs.js');
			this._buffed = buffs.applied || {};
		} catch (e) {
			this._buffed = {};
		}
		return this._buffed;
	}

	/**
	 * Abilities this Pokemon has because we gave them to it.
	 *
	 * Two markers, because there are two kinds. One is an ability we wrote, which
	 * carries a negative number like everything else of ours. The other is a real
	 * ability handed to something that never had it - Shadow Tag on a Chandelure -
	 * and those sit in slots named `V0`, `V1` and so on, because a species has
	 * only four real slots (0, 1, H, S) and a buff can hand out more than fit.
	 */
	ourAbilities(ctx, species) {
		const out = [];
		// A third kind sits in an ordinary slot that was empty: Gengar's Levitate, Florges's Unaware. Only the official
		// list tells those apart, and only the RP formats have them.
		const real = /^gen9rp/.test((ctx.format || {}).id || '') ? OFFICIAL.species.get(species.name) : null;
		const official = real && real.exists && real.num > 0 ? new Set(Object.values(real.abilities)) : null;
		for (const [slot, name] of Object.entries(species.abilities || {})) {
			const ability = ctx.dex.abilities.get(name);
			if (!ability.exists) continue;
			if (slot.startsWith('V') || ability.num < 0 || (official && !official.has(ability.name))) out.push(ability.name);
		}
		return out;
	}

	/**
	 * Use one, sometimes.
	 *
	 * An ability we added to a Pokemon was added because it suits it - Verdant
	 * Surge is the reason to bring a Simisage at all - so this does not try to
	 * judge it against the curated one on the numbers, the way the move rule
	 * does. It just takes it half the time. Half, rather than always, for the
	 * same reason as the moves: a server where every Simisage is identical is
	 * duller than one where it is a coin flip, and the curated ability is a
	 * perfectly good Pokemon too.
	 */
	considerOurAbilities(ctx, species, set, rng) {
		if (!set.ability) return;
		const ours = this.ourAbilities(ctx, species);
		if (!ours.length || ours.includes(set.ability)) return;
		/*
		 * Half the time where the two are a choice; nearly always where ours is plainly the better one. Bots left Gengar
		 * on Cursed Body, Florges on Flower Veil and Leavanny on Chlorophyll (1 Jan 2027).
		 */
		const { ABILITIES } = require('./paper-strength');
		const MORE = { sharpness: 12, stormdrain: 6, sapsipper: 6, lightningrod: 6, slushrush: 6, snowstalker: 6, sandforce: 4, chlorophyll: 4, swiftswim: 6, dragonize: 10, toughclaws: 8 };
		const worth = name => ABILITIES[toID(name)] || MORE[toID(name)] || (ctx.dex.abilities.get(name).num < 0 ? 8 : 2);
		const next = pick(rng, ours);
		const gain = worth(next) - worth(set.ability);
		if (rng() > (gain >= 4 ? 0.9 : gain >= 0 ? 0.5 : 0.25)) return;
		set.ability = next;
	}

	/**
	 * Items this server invented that name this Pokemon as their user.
	 *
	 * `itemUser` is the dex's own field for "this item is for these species" -
	 * it is what a Thick Club or a Light Ball carries - so the Elemental Banana
	 * naming the six monkeys and the Broken Pact naming Nuzleaf is the item
	 * itself saying who it is for. Nothing has to be listed here, which is the
	 * point: the next one is understood the day it is written.
	 */
	ourItems(ctx, species) {
		const out = [];
		for (const item of ctx.dex.items.all()) {
			if (!item.exists || item.num >= 0) continue;
			const users = item.itemUser || [];
			if (users.some(name => ctx.dex.species.get(name).id === species.id ||
				ctx.dex.species.get(name).id === species.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
				out.push(item.name);
			}
		}
		return out;
	}

	/**
	 * Hand one over, when it is both theirs and allowed.
	 *
	 * A signature item is a stronger claim than a signature move - the Elemental
	 * Banana does nothing at all for anybody else, so a Simisage holding one is
	 * simply a better Simisage - so this takes it more often than the move rule
	 * takes a move. Not always, because a monkey holding Leftovers is still a
	 * perfectly ordinary Pokemon and a server where the same six sets appear
	 * every game is duller.
	 *
	 * The ban check matters: the Broken Pact is Ubers-only, and a team built
	 * with one in RP OU is a team the validator throws back. It would be
	 * repaired rather than lost, but a rebuild is wasted work and the reason is
	 * knowable here.
	 */
	considerOurItems(ctx, species, set, rng) {
		const ours = this.ourItems(ctx, species);
		if (!ours.length || ours.includes(set.item)) return;
		if (rng() > 0.7) return;
		const allowed = ours.filter(name => {
			try {
				return !ctx.format || !ctx.format.ruleTable || !ctx.format.ruleTable.isBannedSpecies &&
					!ctx.format.ruleTable.has(`-item:${ctx.dex.items.get(name).id}`);
			} catch (e) {
				return true;
			}
		});
		if (!allowed.length) return;
		set.item = pick(rng, allowed);
	}

	/**
	 * This Pokemon's Mega Stone, if it has one and the format allows it.
	 *
	 * The item list the builder draws from is a short list of the items people
	 * actually run - eleven of them - so a Mega Stone was never a candidate and
	 * the bot has never Mega Evolved in its life. On a server whose main format
	 * exists to allow Megas, Dynamax and Tera, that is the one thing it should
	 * be doing.
	 *
	 * Whether Megas work here is asked of the Mega itself rather than of the
	 * rules: in a plain ninth-generation format every Mega forme is Illegal, and
	 * under National Dex they carry a real tier. That is the same signal the
	 * teambuilder uses, and it needs no list of which formats are which.
	 */
	megaStonesWork(ctx) {
		if (this._megasWork && this._megasWork.has(ctx.id)) return this._megasWork.get(ctx.id);
		this._megasWork = this._megasWork || new Map();

		let answer = false;
		try {
			const rules = ctx.validator ? ctx.validator.ruleTable : null;
			const gen = ctx.gen;
			if (gen === 6 || gen === 7) answer = true;                    // native
			else if (ctx.format.fanGame) answer = true;                   // Radical Red: what isn't there has no stone
			else if (rules && (rules.has('standardnatdex') || rules.has('natdexmod'))) answer = true;
			// A format that does not police formes at all - Custom Game, and RP
			// Battle, whose whole point is that everything is allowed.
			else if (rules && !rules.has('obtainableformes')) answer = true;
		} catch (e) {
			answer = false;
		}
		this._megasWork.set(ctx.id, answer);
		return answer;
	}

	megaStoneFor(ctx, species) {
		if (ctx.stones) return ctx.stones[species.id] || null;
		if (!this.megaStonesWork(ctx)) return null;
		const base = species.baseSpecies || species.name;
		/*
		 * `Past` is not `no`.
		 *
		 * Every classic Mega and every classic stone is marked Past in the ninth
		 * generation, because that is where they came from - and National Dex
		 * exists precisely to let Past things be played. Refusing anything with a
		 * mark left the bot with only the Z-A stones, which are the ones this
		 * server unmarked, and none of the forty that were there all along.
		 */
		const past = !ctx.format.fanGame || ctx.validator.ruleTable.has('+tag:past');
		const barred = mark => mark && !(past && mark === 'Past');
		// The first of its Megas this format allows: with X banned, Flygon kept being handed the X stone and never got onto a team (1 Jan 2027).
		const mega = (species.otherFormes || []).filter(name => name.includes('-Mega')).map(name => ctx.dex.species.get(name))
			.find(m => m.exists && !barred(m.isNonstandard) && !ctx.validator.ruleTable.isBannedSpecies(m));
		if (!mega) return null;

		for (const item of ctx.dex.items.all()) {
			if (!item.exists || !item.megaStone || barred(item.isNonstandard)) continue;
			/*
			 * `megaStone` is written two ways.
			 *
			 * In the simulator's own data it is the name of the forme; in the
			 * table this server ships for the Z-A stones it is a map of base name
			 * to forme, because that is the shape the *client* reads. Both turn up
			 * here, and checking only one of them is why the bot went on never
			 * Mega Evolving after the stones were already in its hands.
			 */
			const target = item.megaStone;
			const matches = typeof target === 'string' ?
				(target === mega.name || item.megaEvolves === base) :
				!!target && [target[base], target[species.name]].includes(mega.name);
			if (matches) return item.name;
		}
		return null;
	}

	/**
	 * Hand it over, sometimes.
	 *
	 * A third of the time, so a team is not six Pokemon all wishing they were
	 * the one that gets to Mega Evolve - build() keeps the first and strips the
	 * rest, and a team that proposes five is a team of five wasted items before
	 * it strips them. A third across six Pokemon means most teams bring one and
	 * some bring none, which is what a real team looks like.
	 */
	considerMegaStone(ctx, species, set, rng) {
		if (this.gimmickOf(ctx, set.item)) return;     // it already has one
		/*
		 * A Pokemon that is only here because of its Mega wants the stone. Banette
		 * (ZU) came to RP OU with a Life Orb and never Mega Evolved (owner, 24 Sep
		 * 2026, replay gen9rpou-9-tlvuiv): a one-in-three roll is right for a
		 * Garchomp that is fine either way, not for a base form two tiers below the
		 * format. Those take the stone nine times in ten.
		 */
		const RANK = RP_RANK;
		const m = /(ubers|uuber|ou|uu|ru|nu|pu|zu)$/.exec(String(ctx.id || ''));
		const formatRank = m ? RANK[{ ubers: 'Uber', uuber: 'UUber' }[m[1]] || m[1].toUpperCase()] : RANK.OU;
		// The RP tier, not Scarlet/Violet's: that is the tier this server plays it in.
		const baseRank = RANK[rpTierOf(species)];
		const onlyForTheMega = baseRank !== undefined && baseRank <= formatRank - 2;
		if (rng() > (onlyForTheMega ? 0.9 : 0.33)) return;
		const stone = this.megaStoneFor(ctx, species);
		if (stone && !this.weatherOnlyMega(ctx, stone)) set.item = stone;
	}

	/**
	 * A Mega that needs the weather comes only from the weather plan (owner, 1 Oct 2026:
	 * "mega swampert is exclusive to rain"). Given by the stone roll or by old Random
	 * Battle sets, it turned up on Gen 6 and 7 OU teams with no rain at all (owner,
	 * 14 Oct 2026). Only the speed doublers: Sand Force Garchomp or Steelix are Megas
	 * worth having without sand.
	 */
	weatherOnlyMega(ctx, itemName) {
		const item = ctx.dex.items.get(itemName);
		if (!item.exists || !item.megaStone) return false;
		const formes = typeof item.megaStone === 'string' ? [item.megaStone] : Object.values(item.megaStone);
		const doublers = ['swiftswim', 'chlorophyll', 'sandrush', 'slushrush'];
		return formes.some(name => Object.values(ctx.dex.species.get(name).abilities || {}).some(a => doublers.includes(toID(a))));
	}

	/**
	 * The moves this server invented, that this Pokemon can actually learn.
	 *
	 * Worked out from the dex rather than listed, by the same convention the rest
	 * of the project uses: anything we wrote has a negative number, because a
	 * real move's number is its place in the National Dex of moves and ours have
	 * no place in it. Add a move tomorrow and this finds it.
	 */
	ourMoves(ctx, species) {
		let pool;
		try {
			pool = ctx.dex.species.getMovePool(species.id);
		} catch (e) {
			return [];
		}
		const out = [];
		for (const id of pool) {
			const move = ctx.dex.moves.get(id);
			if (move.exists && move.num < 0) out.push(move);
		}
		return out;
	}

	/**
	 * Roughly what a move is worth to this Pokemon, in its own terms.
	 *
	 * Deliberately crude, and deliberately not a lookup table: it reads base
	 * power, type, category and priority off the move itself, so a move added
	 * next week is understood the same way. Enough to tell that Jungle Rush is a
	 * better Grass move on a Grass-type than a 60 base power one, and not enough
	 * to pretend it knows more than that.
	 */
	moveWorth(ctx, species, move, set) {
		if (move.category === 'Status') {
			/*
			 * What a status move is actually for.
			 *
			 * Every one of them scored 15, so the cheapest attack outbid a wall's whole
			 * job: Alomomola swapped Wish for a 50 base power Water move that raises its
			 * Speed, which is nothing it wants. Recovery, hazards, hazard control and a
			 * pivot are the moves those Pokemon are in the team for, and on something
			 * bulky they are worth more than a mediocre attack.
			 */
			const bulk = species.baseStats ? species.baseStats.hp + species.baseStats.def + species.baseStats.spd : 0;
			const tanky = bulk >= 300;
			const id = move.id;
			const RECOVERY = ['recover', 'roost', 'softboiled', 'slackoff', 'synthesis', 'moonlight', 'morningsun',
				'milkdrink', 'shoreup', 'strengthsap', 'wish', 'rest', 'healorder', 'junglehealing', 'lunarblessing', 'chrysalisveil'];
			const CONTROL = ['stealthrock', 'spikes', 'toxicspikes', 'stickyweb', 'defog', 'rapidspin', 'mortalspin', 'tidyup', 'courtchange'];
			const PIVOT = ['teleport', 'partingshot', 'chillyreception', 'shedtail', 'batonpass'];
			const STATUS = ['willowisp', 'thunderwave', 'toxic', 'spore', 'sleeppowder', 'glare', 'nuzzle', 'yawn', 'gleamstalk'];
			const SHIELD = ['protect', 'detect', 'substitute', 'kingsshield', 'banefulbunker', 'silktrap', 'burningbulwark'];
			const PHAZE = ['whirlwind', 'roar', 'dragontail', 'circlethrow', 'haze', 'clearsmog', 'encore', 'taunt', 'healbell', 'aromatherapy'];
			if (RECOVERY.includes(id)) return tanky ? 110 : 60;
			if (CONTROL.includes(id)) return 85;
			if (PIVOT.includes(id)) return 70;
			if (STATUS.includes(id)) return tanky ? 75 : 55;
			if (SHIELD.includes(id)) return tanky ? 65 : 40;
			if (PHAZE.includes(id)) return tanky ? 70 : 50;
			// A setup move is worth having; a second one usually is not - and the
			// move being scored is not its own second one. Comparing against the
			// whole set meant Shell Smash scored as a redundant setup move because
			// Shell Smash was in the set, and Blastoise cheerfully swapped it out.
			const boosts = move.boosts ? Object.values(move.boosts).reduce((n, v) => n + Math.max(0, v), 0) : 0;
			const alreadySetup = (set.moves || []).some(name => {
				if (name === move.name) return false;
				const other = ctx.dex.moves.get(name);
				return other.category === 'Status' && other.boosts;
			});
			return boosts && !alreadySetup ? 40 + boosts * 15 : 15;
		}
		const stab = species.types.includes(move.type) ? 1.5 : 1;
		/*
		 * A move that works out its own damage has no base power to read.
		 *
		 * Merchant's Call, Final Gambit, Seismic Toss, Night Shade: zero in the
		 * table and not zero in a battle. Scored on base power alone they are
		 * worthless and get dropped; scored generously they replace real moves.
		 * The middle is about right, and about as much as this is meant to know.
		 */
		const fixed = !move.basePower && (move.damage || move.damageCallback || /counter|toss|shade|gambit|call/i.test(move.name));
		const RS = require('./role-sets');
		const power = fixed ? 60 : RS.hitPower(move, set.ability) * stab;
		// Priority is worth a lot on something that is not fast, and little on
		// something that outruns the room anyway.
		const speed = species.baseStats ? species.baseStats.spe : 80;
		const priority = (move.priority || 0) > 0 ? (speed < 90 ? 35 : 15) : 0;
		// An attacking stat it cannot use is worth nothing at all.
		const attack = move.category === 'Physical' ? species.baseStats.atk : species.baseStats.spa;
		const other = move.category === 'Physical' ? species.baseStats.spa : species.baseStats.atk;
		const wrongSide = attack < other - 20 ? 0.6 : 1;
		/*
		 * The rest of what it does (the owner, 1 Jan 2027, on a Samurott-Hisui that clicked Superpower all game): the ability
		 * behind it, the Attack it costs, the hazard it lays, the item it takes, the switch it makes.
		 */
		const drops = (move.self && move.self.boosts) || {};
		const cost = ['atk', 'spa'].some(s => drops[s] < 0) ? 0.7 : RS.selfDrop(move) ? 0.9 : 1;
		const extra = ['ceaselessedge', 'stoneaxe'].includes(move.id) ? 60 : ['knockoff', 'rapidspin', 'mortalspin'].includes(move.id) ? 30 : move.selfSwitch ? 40 : 0;
		const acc = move.accuracy === true ? 1 : Math.pow((move.accuracy || 100) / 100, 1.5);
		return (power * RS.abilityPower(move, set.ability) * cost * acc + priority + extra) * wrongSide;
	}

	/**
	 * The TMs this format lends a Pokemon that was cut from the game.
	 *
	 * Measured by scripts/build-cut-moves.js and forgiven by the RP learn check -
	 * a Pokemon that was not in Sword and Shield or Scarlet and Violet was never
	 * offered the machines those games introduced, and RP hands them over. The
	 * bot has to be told, because everything it builds from - Smogon analyses,
	 * usage statistics, mined replays - was written about a game where Pidgeot
	 * does not learn Tera Blast.
	 *
	 * Only where the format actually forgives them, and the test for that is the
	 * same one the server makes: an RP tier is a format with a learn check of
	 * its own, and nothing else has one.
	 */
	cutMoves(ctx, species) {
		if (!ctx.format || typeof ctx.format.checkCanLearn !== 'function') return [];
		const table = cutMoveTable();
		const base = species.baseSpecies && species.baseSpecies !== species.name ?
			ctx.dex.species.get(species.baseSpecies) : species;
		const list = table[base.id] || table[species.id];
		if (!list) return [];
		const out = [];
		for (const id of list) {
			const move = ctx.dex.moves.get(id);
			// A ninth-generation machine is no use in a Gen 8 RP tier, and the
			// validator would say so.
			if (move.exists && move.gen <= ctx.gen) out.push(move);
		}
		return out;
	}

	/**
	 * Give one of ours a slot, when it earns one.
	 *
	 * The rule asked for is "when relevant, without making it a priority", and
	 * both halves matter. Relevant: it only ever replaces a *weaker* move of the
	 * same kind, judged by the numbers above, so a Simisage that has been handed
	 * Jungle Rush is holding something better than what it dropped. Not a
	 * priority: at most one per Pokemon, only sometimes, and never at the cost of
	 * the set's best move - a team where every Pokemon is showing off the new
	 * toys is a worse team and an obviously artificial one.
	 *
	 * A free slot is different. If the curated set came back with three moves
	 * there is nothing to weigh, and ours goes in.
	 */
	considerOurMoves(ctx, species, set, rng) {
		const ours = this.ourMoves(ctx, species).concat(this.cutMoves(ctx, species))
			.filter(move => !set.moves.includes(move.name));
		if (!ours.length) return;

		// An attack is only a gain over the one of its type already there.
		const covered = move => move.category !== 'Status' && set.moves.some(name => {
			const have = ctx.dex.moves.get(name);
			return have.category !== 'Status' && have.type === move.type && this.moveWorth(ctx, species, have, set) >= this.moveWorth(ctx, species, move, set);
		});
		const best = ours
			.filter(move => !covered(move))
			.map(move => ({ move, worth: this.moveWorth(ctx, species, move, set) }))
			.sort((a, b) => b.worth - a.worth)[0];
		if (!best) return;

		if (set.moves.length < 4) { set.moves.push(best.move.name); return; }

		// Two in three, so the same Pokemon is not always carrying it.
		if (rng() > 0.66) return;

		// What most people who play it run is the set, not a slot to fill (Ceaseless Edge, on 99.6% of them).
		const stats = this.usage.get(ctx.id);
		const common = ((stats && stats[species.name]) || {}).moves || {};
		const ranked = set.moves
			.filter(name => !(common[ctx.dex.moves.get(name).name] >= 0.6))
			.map(name => ({ name, worth: this.moveWorth(ctx, species, ctx.dex.moves.get(name), set) }))
			.sort((a, b) => a.worth - b.worth);
		const weakest = ranked[0];
		// Only if ours is properly better, not merely different: a coin-flip swap
		// is how a curated set quietly becomes a worse one.
		if (!weakest || best.worth <= weakest.worth * 1.15) return;
		set.moves = set.moves.map(name => name === weakest.name ? best.move.name : name);
	}

	synthesizeSet(ctx, species, rng) {
		/*
		 * The whole family's moves, not only the species' own list (24 Sep 2026):
		 * where this server rewrote a learnset, getMovePool() can come back with
		 * just the new moves - Pangoro's was Twilight Exit and Shuffle Jab, and
		 * that was the set. RS.learnable() walks prevolutions and base formes the
		 * way the validator does; the format's own learn check has the last word.
		 */
		const ids = new Set(ctx.dex.species.getMovePool(species.id));
		if (ids.size < 12) {
			try {
				for (const id of require('./role-sets').learnable(ctx.dex, species)) if (!ids.has(id) && this.canLearn(ctx, species, id)) ids.add(id);
			} catch (e) { /* the species' own list is still a set */ }
		}
		const pool = [...ids]
			.map(id => ctx.dex.moves.get(id)).filter(m => m.exists && !['Struggle', 'Sketch'].includes(m.name));
		if (!pool.length) return null;
		return { moves: this.chooseMoves(ctx, species, pool.map(m => m.name), rng), source: 'synth' };
	}

	/**
	 * The ability for a set that names none: what players run on it, as often as they do. It was any legal one, so a
	 * third of Ursaluna came with a Flame Orb and no Guts, Tyranitar without its sand and Dondozo without Unaware, in our
	 * own teams and in what the bots expect of a foe (2 Jan 2027).
	 */
	likelyAbility(ctx, species, abilities, rng, item) {
		if (!abilities.length) return undefined;
		const orb = { flameorb: ['Guts', 'Flare Boost', 'Magic Guard', 'Quick Feet', 'Marvel Scale'], toxicorb: ['Poison Heal', 'Toxic Boost', 'Guts', 'Magic Guard', 'Quick Feet', 'Marvel Scale'] }[toID(item)];
		const fits = orb && orb.find(a => abilities.includes(a));
		if (fits) return fits;
		const stats = this.usage.get(ctx.id);
		const entry = stats && (stats[species.name] || (this.sameAsBase(ctx, species) && stats[species.baseSpecies]));
		const run = Object.fromEntries(Object.entries((entry && entry.abilities) || {}).filter(([name, share]) => share >= 0.05 && abilities.includes(name)));
		return (Object.keys(run).length && pickWeighted(rng, run)) || pick(rng, abilities);
	}

	dressSet(ctx, species, raw, rng, constraints) {
		const gen = ctx.gen;
		const set = {
			name: species.name, species: species.name,
			moves: (raw.moves || []).filter(m => m).slice(0, 4),
			level: constraints.level || ctx.level,
		};
		if (!set.moves.length) return null;
		if (constraints.onlyMove) set.moves = [constraints.onlyMove];

		if (gen >= 2 && !constraints.noItems) {
			const abilities = Object.values(species.abilities || {}).filter(a => a);
			set.ability = raw.ability || this.likelyAbility(ctx, species, abilities, rng, raw.item);
			/*
			 * No item from the source (Random Battle sets, a set built from the
			 * learnset): one that suits the moves, given in sane() (24 Sep 2026).
			 * A random pick from the format's list is how Regigigas came out
			 * holding Choice Specs next to Protect and Substitute.
			 */
			set.item = raw.item !== undefined ? raw.item : '';
			if (set.item && this.weatherOnlyMega(ctx, set.item)) set.item = '';
		} else if (gen >= 2) {
			const abilities = Object.values(species.abilities || {}).filter(a => a);
			if (abilities.length) set.ability = raw.ability || this.likelyAbility(ctx, species, abilities, rng);
		}
		if (gen >= 3 && !constraints.noEVs) {
			const phys = set.moves.filter(m => ctx.dex.moves.get(m).category === 'Physical').length;
			const spec = set.moves.filter(m => ctx.dex.moves.get(m).category === 'Special').length;
			set.nature = raw.nature || (phys > spec ? pick(rng, NATURES_PHYS) : spec > phys ? pick(rng, NATURES_SPEC) : pick(rng, NATURES_BULK));
			set.evs = raw.evs || (spec > phys ? { hp: 4, spa: 252, spe: 252 } : { hp: 4, atk: 252, spe: 252 });
			if (raw.ivs) set.ivs = raw.ivs;
			// No IVs from the source: sane() gives the ones the final moves call for (RS.ivsFor).
			else this.ownIvs.add(set);
		}
		// The given Tera type is the preference; chooseTera keeps it where it fits (an attacker's
		// attack type) and replaces a wall's own type (Corviknight to Flying, Blissey to Normal).
		if (gen >= 9 && raw.teraType && !constraints.noTera) {
			try { set.teraType = require('./role-sets').chooseTera(ctx.dex, species, set, [raw.teraType]); } catch (e) { set.teraType = raw.teraType; }
		}
		/*
		 * A set with no Tera type (Smogon's National Dex sets have none: Tera is banned
		 * there) used to go out without one, and Showdown then Terastallizes into the
		 * Pokemon's own first type - Corviknight to Flying (the owner, 30 Sep 2026).
		 * Choose one that fits the set instead (role-sets chooseTera).
		 */
		else if (gen >= 9 && !constraints.noTera) {
			try { set.teraType = require('./role-sets').chooseTera(ctx.dex, species, set, []); } catch (e) { /* leave it to Showdown */ }
		}
		// After the set is otherwise decided, and before it is checked: anything
		// of ours it gets has to survive the same validation as the rest.
		if (!constraints.onlyMove) this.considerOurMoves(ctx, species, set, rng);
		if (set.ability) this.considerOurAbilities(ctx, species, set, rng);
		if (set.item !== undefined && !constraints.noItems) this.considerOurItems(ctx, species, set, rng);
		if (set.item !== undefined && !constraints.noItems) this.considerMegaStone(ctx, species, set, rng);
		this.sane(ctx, species, set, rng, constraints);
		// Once in a while a Choice set is Trick and a boost: more often when it has Trick already.
		if (!constraints.onlyMove && !constraints.noItems && ctx.gameType !== 'doubles') {
			const RS = require('./role-sets');
			const tricks = set.moves.some(m => ['trick', 'switcheroo'].includes(toID(m)));
			if (RS.CHOICE_ITEMS.includes(toID(set.item)) && rng() < (tricks ? 0.3 : 0.1)) {
				RS.trickBoost(ctx.dex, set, { rng, canLearn: name => this.canLearn(ctx, species, name) });
			}
		}
		// Cross Evolution: the set is validated as the target species, so the
		// ability has to be one the target can legally have.
		if (constraints.crossEvo) {
			const target = this.crossEvoTarget(ctx, species, rng);
			if (!target) return null;
			set.name = target.name;
			const targetAbilities = Object.values(target.abilities || {}).filter(a => a);
			if (targetAbilities.length) set.ability = pick(rng, targetAbilities);
			set.item = '';
		}
		return set;
	}

	// ------------------------------------------------------------ set repairing
	repair(ctx, set, problems, rng) {
		let changed = false;
		for (const problem of problems) {
			const p = problem.toLowerCase();

			// "Pokemon can only have one Metronome in their moveset" and friends:
			// the format allows exactly this move, so make that the whole set.
			const only = problem.match(/can only have one ([A-Z][\w' -]*) in their moveset/i);
			if (only) { set.moves = [only[1].trim()]; changed = true; continue; }

			if (/(is banned|is not obtainable|does not exist|is tagged|unreleased|is not usable|can't be used)/.test(p) &&
				!/move|item|ability|tera|nature/.test(p)) return false;

			/*
			 * An event-only Pokemon with fixed IVs (Raging Bolt: 20 in all but Attack).
			 * Smogon's sets leave IVs out, so every Raging Bolt failed validation and
			 * fell through to a set built from its learnset - Twister, Electro Ball and
			 * Charge. The validator says exactly which IVs it wants; give it them.
			 */
			const ivRule = /must have (\d+) (HP|Attack|Defense|Special Attack|Special Defense|Speed) IVs/i;
			if (/needs to match its event:?$/.test(p) && problems.some(x => ivRule.test(x))) continue;
			const iv = problem.match(ivRule);
			if (iv) {
				const stat = { hp: 'hp', attack: 'atk', defense: 'def', 'special attack': 'spa', 'special defense': 'spd', speed: 'spe' }[iv[2].toLowerCase()];
				set.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...(set.ivs || {}), [stat]: parseInt(iv[1], 10) };
				changed = true; continue;
			}

			const badMove = set.moves.find(m => p.includes(m.toLowerCase()));
			if (badMove && /move|learn|know|incompatible|event|transferred|illegal/.test(p)) {
				set.moves = set.moves.filter(m => m !== badMove);
				/*
				 * The replacement is one of its best attacks of a type the set lacks, not any
				 * move it learns: a random pick put Hidden Power (typed by IVs nothing here
				 * sets) on an Assault Vest Rillaboom.
				 */
				const species = ctx.dex.species.get(set.species);
				const RS = require('./role-sets');
				const all = [...ctx.dex.species.getMovePool(species.id)].map(id => ctx.dex.moves.get(id))
					.filter(m => m.exists && !m.id.startsWith('hiddenpower') && !set.moves.includes(m.name));
				const attacks = set.moves.map(n => ctx.dex.moves.get(n)).filter(m => m.category !== 'Status');
				const types = attacks.map(m => m.type);
				const physical = attacks.filter(m => m.category === 'Physical').length;
				const stat = physical * 2 === attacks.length ? (species.baseStats.atk >= species.baseStats.spa ? 'Physical' : 'Special')
					: physical * 2 > attacks.length ? 'Physical' : 'Special';
				const good = all.filter(m => m.category === stat && m.basePower >= 60 && !types.includes(m.type))
					.sort((a, b) => RS.attackValue(species, b, stat) - RS.attackValue(species, a, stat)).slice(0, 3);
				const pool = (good.length ? good : all).map(m => m.name);
				if (pool.length) set.moves.push(pick(rng, pool));
				changed = true; continue;
			}
			if (/illegal moves/.test(p)) { set.moves = set.moves.slice(0, 1); changed = true; continue; }
			if (/item/.test(p)) { if (set.item) { set.item = ''; changed = true; } else if (!changed) return false; continue; }
			if (/abilit/.test(p)) {
				const abilities = Object.values(ctx.dex.species.get(set.species).abilities || {}).filter(a => a && a !== set.ability);
				if (abilities.length) set.ability = pick(rng, abilities); else delete set.ability;
				changed = true; continue;
			}
			// A batch of problems often names the same fix repeatedly ("more than 32
			// Stat Points in HP", "... in Defense", ...). Once the fix is applied the
			// rest of the batch is already handled, so keep going rather than bailing.
			if (/tera/.test(p)) { if (set.teraType) { delete set.teraType; changed = true; continue; } if (changed) continue; return false; }
			// Some formats (the Champions family) replace EVs with "Stat Points":
			// a small per-stat cap plus a total cap, and investment is mandatory.
			// Learn both numbers from the complaint itself so a format with
			// different caps is handled without a code change.
			if (/stat points?/.test(p) || /ivs are not maxed out/.test(p)) {
				const per = problem.match(/more than (\d+) Stat Points? in/i);
				const total = problem.match(/limit of (\d+)/i);
				if (per) ctx.statPer = parseInt(per[1], 10);
				if (total) ctx.statTotal = parseInt(total[1], 10);
				delete set.ivs;
				this.applyStatPoints(ctx, set);
				changed = true; continue;
			}
			// EV systems differ wildly by format (510 caps, Stat Points, AVs, none).
			// Dropping EVs entirely is always legal; a tuned spread is not.
			if (/\bevs?\b|awakening|510|nature/.test(p)) {
				if (set.evs || set.ivs || set.nature) { delete set.evs; delete set.ivs; delete set.nature; changed = true; continue; }
				if (changed) continue;
				return false;
			}
			if (/level/.test(p)) {
				const m = p.match(/level (\d+)/);
				set.level = m ? Math.min(set.level || 100, parseInt(m[1], 10)) : ctx.level;
				changed = true; continue;
			}
			if (/cross evolve/.test(p)) {
				const target = this.crossEvoTarget(ctx, ctx.dex.species.get(set.species), rng, set.name);
				if (!target) return false;
				set.name = target.name;
				const abilities = Object.values(target.abilities || {}).filter(a => a);
				if (abilities.length) set.ability = pick(rng, abilities);
				changed = true; continue;
			}
			if (/happiness|shiny|gender|nickname/.test(p)) {
				delete set.happiness; delete set.shiny; delete set.gender; changed = true; continue;
			}
			return false;
		}
		return changed;
	}

	/**
	 * Cross Evolution encodes the target in the nickname. Showdown requires the
	 * base to be NFE and the two to be *consecutive* stages: a stage-1 base must
	 * name a stage-2 target, a stage-2 base a stage-3 target.
	 */
	crossEvoTarget(ctx, species, rng, avoid) {
		if (!species.nfe) return null;
		if (!ctx.evoTargets) {
			ctx.evoTargets = ctx.dex.species.all().filter(s =>
				s.prevo && !s.battleOnly && !s.isNonstandard && !ctx.ruleTable.isRestrictedSpecies(s));
		}
		const wantStage3 = !!species.prevo;
		const options = ctx.evoTargets.filter(s => {
			if (s.baseSpecies === species.baseSpecies || s.name === avoid) return false;
			/*
			 * It has to fit in a nickname, because it *is* the nickname.
			 *
			 * Cross Evolution names the target by nicknaming the Pokemon after
			 * it, and Showdown refuses a nickname over eighteen characters. So
			 * Basculin-White-Striped and friends are not targets here however
			 * legal the evolution is - the set comes back "20 characters long,
			 * but should be 18 or less", which is not a complaint the repair pass
			 * can do anything with.
			 *
			 * This was a third of team builds for this format failing outright,
			 * and it looked like flakiness because it depends entirely on which
			 * targets the draw happened to land on.
			 */
			if (s.name.length > MAX_NICKNAME) return false;
			const prevo = ctx.dex.species.get(s.prevo);
			return !!prevo.prevo === wantStage3;
		});
		return options.length ? pick(rng, options) : null;
	}

	/** Rebuild a spread under a learned per-stat / total "Stat Points" budget. */
	applyStatPoints(ctx, set) {
		const per = ctx.statPer || 32;
		const total = ctx.statTotal || per * 2;
		const phys = set.moves.filter(m => ctx.dex.moves.get(m).category === 'Physical').length;
		const spec = set.moves.filter(m => ctx.dex.moves.get(m).category === 'Special').length;
		const offense = spec > phys ? 'spa' : 'atk';
		const budget = Math.min(total, per * 2);
		const first = Math.min(per, budget);
		const second = Math.min(per, budget - first);
		set.evs = { [offense]: first };
		if (second > 0) set.evs.spe = second;
	}

	buildSet(ctx, species, teamHas, rng, constraints) {
		const cacheKey = `${ctx.id}|${species.id}|${constraints.tag || ''}`;
		if (this.speciesOk.get(cacheKey) === false) return null;

		for (let attempt = 0; attempt < 3; attempt++) {
			const raw = (attempt === 0 && this.curatedSet(ctx, species, rng, constraints.archetype)) || this.synthesizeSet(ctx, species, rng);
			if (!raw) break;
			const set = this.dressSet(ctx, species, raw, rng, constraints);
			if (!set) break;

			for (let fix = 0; fix < 8; fix++) {
				const scratch = { ...teamHas };
				let problems;
				try { problems = ctx.validator.validateSet(set, scratch); } catch (e) { problems = [String(e.message || e)]; }
				// Cross Evolution legalises its nicknames in a team-level hook, so the
				// base "nicknamed a different species" check cannot be the last word here.
				if (problems && constraints.crossEvo) {
					problems = problems.filter(x => !/must not be nicknamed a different/i.test(x));
				}
				if (!problems || !problems.length) {
					if (!set.moves.length) break;
					Object.assign(teamHas, scratch);
					this.speciesOk.set(cacheKey, true);
					return set;
				}
				// Moves the validator refused are not offered again by the sanity pass.
				const avoid = this.refused.get(set) || new Set();
				for (const p of problems) {
					for (const m of set.moves) if (p.toLowerCase().includes(m.toLowerCase()) && /learn|move|illegal|banned/i.test(p)) avoid.add(toID(m));
				}
				this.refused.set(set, avoid);
				/*
				 * An item the format refuses ("Life Orb does not exist in Gen 3", the
				 * Champions item list) is refused for every set: off the list sane()
				 * chooses from, or it would hand the same item straight back.
				 */
				if (set.item && problems.some(p => /item/i.test(p) && p.toLowerCase().includes(set.item.toLowerCase()))) {
					this.itemIds(ctx).delete(toID(set.item));
				}
				if (!this.repair(ctx, set, problems, rng)) break;
				if (!set.moves.length) break;
				this.sane(ctx, species, set, rng, constraints);   // repairs can reintroduce incoherence
			}
		}
		this.speciesOk.set(cacheKey, false);
		return null;
	}

	// ----------------------------------------------------------- team repairing
	/** Turn team-wide complaints into constraints for the next attempt. */
	learn(ctx, team, problems, constraints) {
		let learned = false;
		for (const problem of problems) {
			const p = problem.toLowerCase();

			if (/cross evolution works using nicknames|cannot cross evolve/.test(p)) {
				constraints.crossEvo = true; constraints.mustEvolve = true; constraints.tag = 'xevo'; learned = true; continue;
			}
			if (/doesn't evolve|does not evolve/.test(p)) { constraints.mustEvolve = true; constraints.tag = 'evo'; learned = true; continue; }
			if (/share a type/.test(p)) { constraints.shareType = true; learned = true; continue; }
			if (/share a color|share a colour/.test(p)) { constraints.shareColor = true; learned = true; continue; }
			// Same Letter Clause (National Dex Monoletter) and Statmons (one base stat over 100 on everybody).
			if (/starting with the same letter/.test(p)) { constraints.shareLetter = true; learned = true; continue; }
			if (/same base stat over 100/.test(p)) { constraints.shareStat = true; learned = true; continue; }
			if (/total level limit of (\d+)/.test(p)) {
				const cap = parseInt(p.match(/total level limit of (\d+)/)[1], 10);
				const counted = ctx.ruleTable.pickedTeamSize || team.length;
				constraints.level = Math.max(1, Math.floor(cap / counted));
				constraints.tag = `lvl${constraints.level}`;
				learned = true; continue;
			}
			if (/item clause|two of the same item|more than one .* item/.test(p)) { constraints.uniqueItems = true; learned = true; continue; }
			if (/\bevs?\b|stat point|510/.test(p)) { constraints.noEVs = true; constraints.tag = 'noev'; learned = true; continue; }
			if (/tera/.test(p)) { constraints.noTera = true; constraints.tag = 'notera'; learned = true; continue; }

			// A complaint that names species: ban exactly those and redraw.
			const named = team.filter(s => p.includes(s.species.toLowerCase()));
			if (named.length) {
				constraints.banned = constraints.banned || new Set();
				for (const s of named) constraints.banned.add(ctx.dex.species.get(s.species).id);
				learned = true; continue;
			}
		}
		return learned;
	}

	/** Species still allowed given what we have learned so far. */
	candidates(ctx, constraints, rng) {
		let pool = ctx.pool;
		if (constraints.banned) pool = pool.filter(s => !constraints.banned.has(s.id));
		if (constraints.mustEvolve) {
			const evolving = pool.filter(s => s.evos && s.evos.length);
			if (evolving.length >= ctx.size) pool = evolving;
		}
		if (constraints.shareType) {
			const types = {};
			for (const s of pool) for (const t of s.types) (types[t] = types[t] || []).push(s);
			const viable = Object.keys(types).filter(t => types[t].length >= ctx.size);
			if (viable.length) pool = types[pick(rng, viable)];
		}
		if (constraints.shareColor) {
			const colors = {};
			for (const s of pool) (colors[s.color] = colors[s.color] || []).push(s);
			const viable = Object.keys(colors).filter(c => colors[c].length >= ctx.size);
			if (viable.length) pool = colors[pick(rng, viable)];
		}
		if (constraints.shareLetter) {
			const letters = {};
			for (const s of pool) {
				const letter = (/^[A-Za-z]/.exec(s.name) || [''])[0].toUpperCase();
				if (letter) (letters[letter] = letters[letter] || []).push(s);
			}
			const viable = Object.keys(letters).filter(l => letters[l].length >= ctx.size);
			if (viable.length) pool = letters[pick(rng, viable)];
		}
		if (constraints.shareStat) {
			const stats = {};
			for (const s of pool) for (const [stat, value] of Object.entries(s.baseStats)) if (value > 100) (stats[stat] = stats[stat] || []).push(s);
			const viable = Object.keys(stats).filter(stat => stats[stat].length >= ctx.size);
			if (viable.length) pool = stats[pick(rng, viable)];
		}
		return this.rank(ctx, pool, rng);
	}

	/**
	 * Order the draw so real teams come out of real formats: Pokemon with a
	 * Smogon analysis first, then the rest of the metagame weighted by usage,
	 * then everything else that is merely legal - and within that last band, by
	 * what a Pokemon can actually do, because a format with no usage data at all
	 * is exactly where an even shuffle hands the bot a Combee.
	 */
	rank(ctx, pool, rng) {
		/*
		 * A fan game's own format (Fangames): nobody's usage and nothing of RP's says
		 * anything about these Pokemon; the game's own tiers do. Drawn one by one, an OU
		 * Pokemon four times as likely as an RU one, and the game's own twice as likely as an official one.
		 */
		if (ctx.format.fanGame) {
			const tiers = ctx.format.tierWeights || { OU: 4, UUBL: 3, UU: 2 };
			const weight = s => tiers[s.tier] || 1;
			return pool.map(s => [s, Math.pow(rng(), 1 / (weight(s) * (s.game ? 2 : 1)))]).sort((a, b) => b[1] - a[1]).map(([s]) => s);
		}
		const sets = this.smogon.get(ctx.id);
		const stats = this.usage.get(ctx.id);

		const has = (table, s) => table && (table[s.name] !== undefined || table[s.baseSpecies] !== undefined);
		/*
		 * Our own new Pokemon (Makuro, Raishin) have no usage anywhere and no Smogon
		 * analysis, so on the numbers alone they are never drawn. They are drafted
		 * like a staple instead, at the weight of a Pokemon a few per cent of teams
		 * bring - in the conversation, not on every team.
		 */
		const ours = this.newSpecies();
		const usageOf = s => {
			const e = stats && (stats[s.name] || stats[s.baseSpecies]);
			const u = e && e.usage ? (e.usage.weighted || e.usage.raw || 0) : 0;
			return ours.has(s.id) ? Math.max(u, NEW_SPECIES_USAGE) : u;
		};

		/*
		 * A buffed Pokemon is worth more than its usage says, because its usage
		 * was measured on a different Pokemon.
		 *
		 * Chandelure's numbers are the numbers of a Chandelure without Shadow Tag,
		 * and a Simisage's are from a world where it had no Verdant Surge and no
		 * Jungle Rush. Left alone the draw goes on treating them as the
		 * also-rans they used to be, and the one thing this server changed never
		 * turns up in a game.
		 *
		 * A promotion, not a guarantee: they join the band of Pokemon the format
		 * actually uses, and are drawn from it by the same weighted draw as
		 * everything else. It is the difference between being in the conversation
		 * and being ignored.
		 */
		const buffed = this.buffed();
		// Anything that has earned its place in this server's own games is drafted like a staple.
		const here = this.local(ctx.id);
		// Weighted by how many different people play it (scripts/rp-usage.js breadth): one
		// player's favourite team, played seventy times, is not the server's meta.
		const localOf = s => { const row = here && (here[s.name] || here[s.baseSpecies]); return row ? row.score * (row.breadth ?? 1) : 0; };
		/*
		 * Moved into this tier by our table (Meowscarada down to RP UU, Mega Lucario
		 * unbanned to RP OU): their usage was measured in the tier they left, so here
		 * they have none and sank to the leftovers. They join the used band at a new
		 * Pokemon's weight. Only where they now belong - a UU Pokemon is still legal in
		 * OU, and the anti-meta picks OU's own usage finds (Clefable) keep their place.
		 */
		const here9 = formatTierOf(ctx.id);
		const moved = movedByUs();
		const movedHere = s => !!here9 && (moved.has(s.id) || moved.has(toID(s.baseSpecies))) &&
			(PLAYED_IN[rpTierOf(s)] || rpTierOf(s)) === here9;
		// ...or a Mega of it was (Mega Kangaskhan, Mega Lucario unbanned to OU): the base is drafted to carry the stone.
		const megaMovedHere = s => !!here9 && [...moved].some(m => m.startsWith(s.id + 'mega') &&
			(PLAYED_IN[rpTierOf(ctx.dex.species.get(m))] || rpTierOf(ctx.dex.species.get(m))) === here9);
		const movedOrMega = s => movedHere(s) || megaMovedHere(s);
		// About an ordinary staple's usage: a new Pokemon's 3% left them at one team in sixty.
		const usageOrMoved = s => usageOf(s) || (movedOrMega(s) ? MOVED_USAGE : 0);
		const analysed = [], used = [], rest = [];
		for (const s of pool) {
			if (has(sets, s) || localOf(s) > 0 || ours.has(s.id) || movedOrMega(s)) analysed.push(s);
			else if (usageOrMoved(s) > 0 || buffed[s.id]) used.push(s);
			else rest.push(s);
		}
		// Within each band, draw without replacement proportional to usage so the
		// same six do not appear every game.
		const byUsage = list => {
			const remaining = list.slice();
			const out = [];
			const lw = localWeight(list, usageOrMoved, localOf);
			while (remaining.length) {
				const weights = remaining.map(s => usageOrMoved(s) + lw * localOf(s) + 0.001);
				const total = weights.reduce((a, b) => a + b, 0);
				let r = rng() * total, i = 0;
				for (; i < remaining.length; i++) { r -= weights[i]; if (r <= 0) break; }
				out.push(remaining.splice(Math.min(i, remaining.length - 1), 1)[0]);
			}
			return out;
		};
		/*
		 * The leftovers, by what the Pokemon is rather than by luck.
		 *
		 * Our own formats have no Smogon page and no usage statistics, so every
		 * legal species landed in this band and was drawn evenly - which is how
		 * a ladder team came out as Machoke, Combee, Deino and a Minun. Stat
		 * total cubed, halved for anything that still evolves: a heavy tilt, but
		 * still a draw, so the band is not just the six biggest numbers.
		 */
		const worth = s => {
			const bst = Object.values(s.baseStats).reduce((a, b) => a + b, 0);
			const evolves = s.evos && s.evos.length && !s.battleOnly;
			return Math.pow(bst / 600, 3) * (evolves ? 0.5 : 1);
		};
		// Weights computed once: this band can be a thousand species, and
		// rebuilding them on every pick made the draw the slowest thing in a build.
		const byWorth = list => {
			const remaining = list.slice();
			const weights = remaining.map(s => worth(s) + 0.001);
			let total = weights.reduce((a, b) => a + b, 0);
			const out = [];
			while (remaining.length) {
				let r = rng() * total, i = 0;
				for (; i < remaining.length - 1; i++) { r -= weights[i]; if (r <= 0) break; }
				total -= weights[i];
				weights.splice(i, 1);
				out.push(remaining.splice(i, 1)[0]);
			}
			return out;
		};
		return [...byUsage(analysed), ...byUsage(used), ...byWorth(rest)];
	}

	/**
	 * Which gimmick an item commits a Pokemon to, if any.
	 *
	 * A Mega Stone and a Z-crystal are both once-per-team things: one Pokemon
	 * Mega Evolves, one uses a Z-move, and every other stone or crystal on the
	 * team is a held item that does nothing at all. Six Pokemon carrying Mega
	 * Stones is five wasted item slots and a team that loses to the same team
	 * holding Leftovers.
	 *
	 * Terastallization is deliberately not in this list. It is not a held item,
	 * every Pokemon has a Tera type whether it uses it or not, and nothing is
	 * given up by having one - so there is nothing to ration.
	 */
	gimmickOf(ctx, itemName) {
		if (!itemName) return null;
		const item = ctx.dex.items.get(itemName);
		if (!item.exists) return null;
		if (item.megaStone) return 'mega';
		if (item.zMove) return 'z';
		if (item.isPrimalOrb) return 'mega';       // the same decision by another name
		return null;
	}

	/**
	 * Whether this format drafts a team rather than taking the first six sets.
	 *
	 * The checklist (src/team-logic.js) is written for six-Pokemon singles:
	 * doubles, little cups of three and the formats with their own team rules
	 * (same type, same colour, Cross Evolution, level sums) keep the plain draw.
	 */
	drafts(ctx, constraints) {
		return ctx.size === 6 && ctx.gameType === 'singles' && !constraints.shareType && !constraints.shareColor &&
			!constraints.shareLetter && !constraints.shareStat &&
			!constraints.crossEvo && !constraints.level;
	}

	/**
	 * Whether the assembler builds this format's teams instead of the draw.
	 *
	 * Only our own formats, and only where Smogon has nothing to say. The draw
	 * leans on real analyses; for [Gen 9] RP OU there are none, and the sets it
	 * would otherwise guess at were written for Pokemon this server has since
	 * rebuilt. The assembler (src/team-assembler.js) searches (Pokemon, role)
	 * pairs against the teambuilding checklist instead of drawing six sets and
	 * hoping they fit together. Measured against the owner's team it takes 40%
	 * of games where the draw takes 28%.
	 *
	 * A fan game's own format in the Partner section is the same case: none of its Pokemon
	 * has an analysis anywhere.
	 */
	assembles(ctx, constraints) {
		return (/^gen\d+rp/.test(ctx.id) || !!ctx.format.partnerGame || !!ctx.format.fanGame) && this.drafts(ctx, constraints) && !this.smogon.get(ctx.id) &&
			!constraints.noEVs && !constraints.mustEvolve;
	}

	/**
	 * A team from the assembler, or null when it cannot build one.
	 *
	 * The candidates are the same draw the drafting path uses - the format's
	 * pool, ordered by what turns up here - so the two build from the same
	 * Pokemon and differ only in how they put them together. Items come from
	 * this format's own list, one of each, which is also what keeps a second
	 * Mega Stone or Z-Crystal off the team.
	 */
	assembleTeam(ctx, constraints, rng) {
		const TeamAssembler = require('./team-assembler');
		const here = this.local(ctx.id);
		const candidates = [];
		const megaOf = new Map();   // base species name -> the Mega it is on this team as
		const strengthOf = given => {
			const species = megaOf.get(given.name) || given;
			const bst = Object.values(species.baseStats).reduce((a, b) => a + b, 0);
			const row = here && (here[species.name] || here[species.baseSpecies]);
			// What has won games here is worth a little more than its stat total says.
			return bst * (1 + Math.min(0.1, 0.1 * ((row && row.score) || 0) * ((row && row.breadth) ?? 1)));
		};
		/*
		 * A weather team (src/weather-plan.js): its setter and two of its users are on the
		 * team whatever else is, each with the ability that makes it one; nothing that would
		 * set another weather is considered; and the weather's own types count for a little
		 * more. The search then fills the rest as it always does - hazards, a pivot, checks.
		 */
		const weather = constraints.weather || null;
		const fixed = [];
		const forced = new Map();   // species name -> ability it must run
		if (weather) {
			const taken = new Set();
			const draw = (list, n) => {
				const left = list.filter(x => !taken.has(x.species.baseSpecies) && !(x.mega && megaOf.size));
				for (const x of left) if (x.mega) megaOf.set(x.species.name, x.mega);
				for (let i = 0; i < n && left.length; i++) {
					// Weighted by strength, so the best setter is likelier but not certain.
					// Strength to the eighth: the top few share nearly all of it, the weak almost none.
					// A user is there to hit: its attacking stat counts, not its total (Barraskewda over
					// Golduck). A setter is judged whole.
					const punch = x => (list === weather.users ? 0.6 + Math.max(x.species.baseStats.atk, x.species.baseStats.spa) / 250 : 1);
					const weigh = x => Math.pow(strengthOf(x.species) * (x.worth || 1) * punch(x), 8);
					const total = left.reduce((sum, x) => sum + weigh(x), 0);
					let r = rng() * total, k = 0;
					while (k < left.length - 1 && (r -= weigh(left[k])) > 0) k++;
					const [got] = left.splice(k, 1);
					taken.add(got.species.baseSpecies);
					forced.set(got.species.name, { ability: got.ability, move: got.move || null, item: got.item || null, megaSet: got.mega ? WeatherPlan.MEGA_SETS[got.mega.id] || null : null });
					// One Mega a team: once one is in, the other Megas stop being options (and stop
					// lending their stats to their base Pokemon).
					if (got.mega) { megaOf.clear(); megaOf.set(got.species.name, got.mega); megaOf.locked = true; }
					for (let j = left.length - 1; j >= 0; j--) if (megaOf.locked && left[j].mega) left.splice(j, 1);
					const c = { species: got.species.name, level: ctx.level, strength: strengthOf(got.species) };
					candidates.push(c);
					fixed.push(c);
					for (let j = left.length - 1; j >= 0; j--) if (taken.has(left[j].species.baseSpecies)) left.splice(j, 1);
				}
			};
			/*
			 * Sometimes two setters on a full weather team, as the owner's sun (Torkoal and Leafeon)
			 * and sand (Tyranitar and Hippowdon) run them: the weather comes back after the first
			 * is gone or its turns run out. More often for sand and sun, whose setters are bulky.
			 */
			const double = !weather.half && weather.setters.length > 1 && rng() < (['sand', 'sun'].includes(weather.name) ? 0.35 : 0.2);
			draw(weather.setters, double ? 2 : 1);
			const setterCount = fixed.length;
			// The first user is one by ability - a Swift Swim sweeper, a Sand Rush one: a rain team
			// of Thunder users and no Water sweeper is not a rain team. The second may be either.
			const byAbility = weather.users.filter(x => x.ability);
			draw(byAbility.length ? byAbility : weather.users, 1);
			if (!weather.half) draw(weather.users, 1);
			if (!setterCount || fixed.length - setterCount < (weather.half ? 1 : 2)) return null;
		}
		// In a format of Megas alone one or two come for their stone, the stronger the Mega the likelier.
		const holders = new Set();
		if (ctx.stones && !weather) {
			const left = ctx.pool.filter(s => ctx.stones[s.id]);
			for (let n = rng() < 0.5 ? 1 : 2; n > 0 && left.length; n--) {
				const weigh = s => Math.pow(this.megaWorth(ctx.dex, ctx.stones, s.name), 6);
				let r = rng() * left.reduce((sum, s) => sum + weigh(s), 0), k = 0;
				while (k < left.length - 1 && (r -= weigh(left[k])) > 0) k++;
				const [got] = left.splice(k, 1);
				for (let j = left.length - 1; j >= 0; j--) if (left[j].baseSpecies === got.baseSpecies) left.splice(j, 1);
				holders.add(got.name);
				const c = { species: got.name, level: ctx.level, strength: this.megaWorth(ctx.dex, ctx.stones, got.name) };
				candidates.push(c);
				fixed.push(c);
			}
		}
		const boosted = weather ? [...WeatherPlan.WEATHERS[weather.name].types, ...WeatherPlan.TEMPLATES[weather.name].partners] : [];
		for (const species of this.candidates(ctx, constraints, rng)) {
			if (candidates.length >= 18) break;
			if (candidates.some(c => ctx.dex.species.get(c.species).baseSpecies === species.baseSpecies)) continue;
			if (weather && WeatherPlan.clashes(ctx.dex, species, weather.name)) continue;
			// Only worth it with a set of its own (src/staples.js ONLY), which the assembler doesn't hand out.
			if (onlySets(ctx.id, species.name)) continue;
			/*
			 * Hyper offense has no room for a Pokemon that can only wall (Smogon: "no passive
			 * Pokemon"; Pinkacross: mixing archetypes is the first mistake). A Blissey has no
			 * role that suits it, so it is not a candidate - it made ten "hyper offense" teams in
			 * thirty come out as stall.
			 */
			if (!weather && constraints.archetype === 'hyper offense' && !constraints.plainPlan) {
				const RSx = require('./role-sets');
				if (!RSx.roleSets(ctx.dex, species.name).some(r => RSx.archetypeFit(r.role, 'hyper offense') >= 1)) continue;
			}
			// A third user is welcome, and so is the weather's own type.
			const part = weather ? WeatherPlan.rolesOf(ctx.dex, species)[weather.name] : null;
			if (part && part.user && !weather.half) forced.set(species.name, { ability: part.user, move: null });
			const lift = part && part.user && !weather.half ? 1.12 : species.types.some(t => boosted.includes(t)) ? 1.06 : 1;
			candidates.push({ species: species.name, level: ctx.level, strength: strengthOf(species) * lift });
		}
		if (candidates.length < ctx.size) return null;

		const bag = {};
		for (const name of ctx.items) bag[toID(name)] = 1;
		const built = TeamAssembler.assemble(ctx.dex, candidates, {
			size: ctx.size, stage: 'full', rng, items: { bag }, maxEvaluations: 2500, threats: this.threats(ctx), fixed,
			// A weather team attacks: its users take their attacking sets, not their support ones.
			// Otherwise the plan this build drew (hyper offense, bulky offense, balance): the
			// assembler used to be handed none, so a team asked to be hyper offense came out as
			// one 6 times in 30 (1 Oct 2026).
			...(weather ? { archetype: 'bulky offense' } : constraints.archetype && !constraints.plainPlan ? { archetype: constraints.archetype, planWeight: constraints.archetype === 'hyper offense' ? 30 : 12 } : {}),
		});
		if (built.length < ctx.size) return null;
		// A bag with one of each can run out before the last Pokemon; an empty
		// item slot is worse than a second Leftovers, so anything left holding
		// nothing takes whatever the format still has.
		if (weather) {
			const TeamAssembler = require('./team-assembler');
			const RS = require('./role-sets');
			const template = WeatherPlan.TEMPLATES[weather.name];
			const moveName = id => ctx.dex.moves.get(id).name;
			for (const set of built) {
				const want = forced.get(set.species);
				if (want && want.ability) set.ability = want.ability;
				if (want && want.item) set.item = want.item;
				// A weather Mega's own set (weather-plan MEGA_SETS), as far as it can learn it here.
				if (want && want.megaSet) {
					const pool = RS.learnable(ctx.dex, ctx.dex.species.get(set.species));
					const moves = want.megaSet.moves.filter(m => pool.has(toID(m)));
					if (moves.length >= 3) {
						for (const m of set.moves) if (moves.length < 4 && !moves.some(x => toID(x) === toID(m))) moves.push(m);
						set.moves = moves.slice(0, 4);
						set.nature = want.megaSet.nature;
						set.evs = { ...want.megaSet.evs };
					}
				}
				// One Mega a team: a second stone becomes an ordinary item.
				if (megaOf.locked && !(want && want.item) && ctx.dex.items.get(set.item).megaStone) set.item = 'Leftovers';
				// The better attack the weather allows, for anyone who has the lesser one - first, so
				// nobody ends up with Thunderbolt and Thunder.
				const can = RS.learnable(ctx.dex, ctx.dex.species.get(set.species));
				for (const [lesser, better] of Object.entries(template.upgrades)) {
					const at = set.moves.findIndex(m => toID(m) === lesser);
					if (at < 0 || !can.has(better)) continue;
					if (set.moves.some(m => toID(m) === better)) set.moves.splice(at, 1);
					else set.moves[at] = moveName(better);
				}
				// The move that makes it a user of this weather (Thunder, Blizzard, Hydro Steam).
				// Only onto a set that attacks from that side: no Thunder on a Choice Band Thundurus.
				if (want && want.move) {
					const mv = ctx.dex.moves.get(want.move);
					const side = TeamLogic.attackSide(ctx.dex, set);
					if (!side || (mv.category === 'Special') === (side === 'special')) TeamAssembler.teach(ctx.dex, set, [want.move]);
				}
				/*
				 * Sand and hail break a Focus Sash on anything they chip, so those members take
				 * another item (Smogon's sand teams run no sashes outside Rock, Ground and Steel).
				 */
				if (['sand', 'snow'].includes(weather.name) && toID(set.item) === 'focussash') {
					const sp = ctx.dex.species.get(set.species);
					const safe = weather.name === 'sand' ? sp.types.some(t => ['Rock', 'Ground', 'Steel'].includes(t)) : true;
					const guarded = ['magicguard', 'overcoat', 'sandveil', 'sandrush', 'sandforce'].includes(toID(set.ability));
					if (!safe && !guarded) set.item = ctx.items.find(n => toID(n) !== 'focussash' && !built.some(x => toID(x.item) === toID(n))) || 'Leftovers';
				}
			}
			/*
			 * The setter, as Smogon plays it: its template move (a pivot out of rain, Aurora
			 * Veil in hail, Stealth Rock in sand) and the item that stretches it - Light Clay
			 * with Aurora Veil, else the weather's rock - eight turns instead of five. These
			 * are not on the bots' short item list, so they are handed out here; a Choice set
			 * or a Mega keeps its own item.
			 */
			const setter = built.find(set => fixed[0] && set.species === fixed[0].species);
			if (setter) {
				// Not a second Stealth Rock when a teammate already lays it.
				const wanted = template.setterMoves.filter(id => id !== 'stealthrock' || !built.some(x => x !== setter && x.moves.some(m => toID(m) === 'stealthrock')));
				if (wanted.length) TeamAssembler.teach(ctx.dex, setter, wanted);
				const veil = setter.moves.some(m => toID(m) === 'auroraveil');
				const stretch = ctx.dex.items.get(template.clay && veil ? 'Light Clay' : WeatherPlan.WEATHERS[weather.name].rock);
				const held = ctx.dex.items.get(setter.item);
				if (stretch.exists && !held.megaStone && !held.zMove) {
					// A Choice item would lock it out of the very move it is here for.
					setter.item = stretch.name;
				}
			}
		}
		const spare = ctx.items.filter(name => !built.some(s => toID(s.item) === toID(name)));
		for (const set of built) if (!set.item && spare.length) set.item = spare.shift();
		for (const set of built) if (holders.has(set.species)) set.item = ctx.stones[toID(set.species)];
		return built.map(set => ({
			name: set.species, species: set.species,
			item: set.item || '', ability: set.ability, moves: set.moves.slice(),
			nature: set.nature, evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...set.evs },
			...(set.ivs ? { ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...set.ivs } } : {}),
			level: ctx.level, gender: '',
			...(constraints.noTera || ctx.gen < 9 ? {} : { teraType: set.teraType }),
		}));
	}

	/**
	 * The Pokemon a team in this format has to be ready for.
	 *
	 * The format's most used, and everything this server buffed - a buffed Pokemon
	 * is a threat its usage numbers know nothing about, and on this server they are
	 * what people actually bring. Cheap and cached: species and their STAB types.
	 */
	/**
	 * What this server's own battles say, for a format Smogon has never seen.
	 *
	 * Written by scripts/rp-usage.js out of the saved replays: how often each
	 * Pokemon turned up here and how many knockouts it scored. For [Gen 9] RP OU
	 * this is the only real usage data there is.
	 */
	local(formatId) {
		if (this._local === undefined) {
			try { this._local = require('pokemon-showdown/dist/data/velvet/rp-usage.json'); } catch (e) {
				try { this._local = require('../data/velvet/rp-usage.json'); } catch (e2) { this._local = null; }
			}
		}
		const table = (this._local && this._local.formats && this._local.formats[formatId]) || null;
		// A Pokemon played here as a Mega since banned (src/staples.js) is no staple without it.
		for (const name of (table && BANNED_AS[formatId]) || []) delete table[name];
		return table;
	}

	threats(ctx) {
		if (this.threatCache && this.threatCache.id === ctx.id) return this.threatCache.list;
		const stats = this.usage.get(ctx.id);
		const here = this.local(ctx.id);
		const usageOf = name => {
			const e = stats && stats[name];
			return e && e.usage ? (e.usage.weighted || e.usage.raw || 0) : 0;
		};
		// Smogon's ladder, and a share for what people actually bring here.
		const localOf = name => {
			const row = here && (here[name] || here[String(name).split('-')[0]]);
			return row ? row.score * (row.breadth ?? 1) : 0;
		};
		const lw = localWeight(ctx.pool, s => usageOf(s.name), s => localOf(s.name));
		const scored = ctx.pool.map(s => ({ s, use: usageOf(s.name) + lw * localOf(s.name) }))
			.filter(x => x.use > 0)
			.sort((a, b) => b.use - a.use)
			.slice(0, 16);
		/*
		 * `weight` is how common it is (any scale: role-sets.js only compares them)
		 * and `ability` its most used one, so a coverage move is not credited for
		 * hitting a Rotom-Wash with Earthquake (src/role-sets.js threatGain).
		 */
		const abilityOf = name => {
			const e = stats && stats[name];
			if (!e || !e.abilities) return '';
			const top = Object.entries(e.abilities).sort((a, b) => b[1] - a[1])[0];
			return top ? top[0] : '';
		};
		const list = scored.map(({ s, use }) => ({
			name: s.name,
			types: s.types.slice(),
			speed: s.baseStats.spe,
			physical: s.baseStats.atk >= s.baseStats.spa,
			weight: use,
			ability: abilityOf(s.name) || (Object.keys(s.abilities).length === 1 ? s.abilities[0] : ''),
		}));
		this.threatCache = { id: ctx.id, list };
		return list;
	}

	/**
	 * How much of the threat list a team has an answer to.
	 *
	 * An answer is a member that resists (or is immune to) one of the threat's own
	 * types and is not weak to the other, or one that outruns it and hits it super
	 * effectively. Type-level and rough on purpose: it is a draft filter, not a
	 * damage calculation. The ladder bot's teams passed every structural rule and
	 * still had nothing that could stand in front of a snow sweeper.
	 */
	threatCover(ctx, team) {
		const dex = ctx.dex;
		const mult = (type, types) => {
			if (!dex.getImmunity(type, types)) return 0;
			return Math.pow(2, dex.getEffectiveness(type, types));
		};
		const list = this.threats(ctx);
		if (!list.length) return 1;
		let answered = 0;
		for (const threat of list) {
			const ok = team.some(set => {
				const species = dex.species.get(set.species);
				if (!species.exists) return false;
				const resists = threat.types.some(t => mult(t, species.types) <= 0.5);
				const frail = threat.types.some(t => mult(t, species.types) >= 2);
				if (resists && !frail) return true;
				const faster = species.baseStats.spe > threat.speed;
				const hits = species.types.some(t => mult(t, threat.types) >= 2);
				return faster && hits;
			});
			if (ok) answered++;
		}
		return answered / list.length;
	}

	/**
	 * What a team pays for the attacking types nobody on it resists ("brought 0 fire resist", the owner, 2 Jan 2027:
	 * Iron Treads and Mega Meganium weak to it, and nothing to send in). Worse when two or more are weak to it as well.
	 * Abilities that take the type count, and a Mega Stone's holder counts as its Mega.
	 */
	resistGaps(ctx, team) {
		const dex = ctx.dex;
		const members = team.map(set => {
			const stone = dex.items.get(set.item).megaStone;
			const species = dex.species.get(set.species);
			const mega = stone && (typeof stone === 'string' ? stone : stone[species.name] || stone[species.baseSpecies]);
			const now = mega ? dex.species.get(mega) : species;
			return { types: now.types, ability: toID(mega ? now.abilities[0] : set.ability) };
		});
		let cost = 0;
		for (const type of dex.types.names()) {
			if (type === 'Stellar') continue;
			let resists = 0, weak = 0;
			for (const m of members) {
				const mod = dex.getEffectiveness(type, m.types);
				if ((TAKES[m.ability] || []).includes(type) || !dex.getImmunity(type, m.types) || mod < 0) resists++;
				else if (mod > 0) weak++;
			}
			if (!resists) cost += weak > 1 ? 12 : weak ? 7 : 3;
		}
		return cost;
	}

	/**
	 * Six sets that make a team, out of the draft.
	 *
	 * Sets come in usage order, so earlier ones are what the format actually
	 * plays; a local search swaps members for the team that scores best on the
	 * teambuilding checklist - one Stealth Rock, hazard removal, no pile of
	 * shared weaknesses, both attacking sides, answers to setup - with usage
	 * still counting, so a team is not built out of fringe picks to tick boxes.
	 */
	chooseTeam(ctx, drafted, rng, archetype = null, keep = []) {
		if (drafted.length <= ctx.size) return drafted;
		const stage = ctx.gen >= 4 ? 'full' : 'basics';
		const rankOf = new Map(drafted.map((set, i) => [set, 1 - i / drafted.length]));
		const value = team => {
			let logic = 0;
			// With the format's threats: rule 5 (each one hit neutrally by two members) is scored too.
			try { logic = TeamLogic.score(ctx.dex, team, { stage, threats: this.threats(ctx) }).score; } catch (e) { logic = 0; }
			const usage = team.reduce((n, set) => n + rankOf.get(set), 0) / team.length;
			let cover = 1;
			try { cover = this.threatCover(ctx, team); } catch (e) { cover = 1; }
			// Answering the format's threats is worth about as much as the checklist itself.
			// A team that came out as the archetype it aimed at earns a soft rule's worth (see pickArchetype).
			let plan = 0;
			if (archetype) { try { plan = TeamLogic.analyze(ctx.dex, team).style === archetype ? 3 : 0; } catch (e) { plan = 0; } }
			let gaps = 0;
			if (ctx.gen >= 4 && !ctx.ruleTable.has('sametypeclause')) { try { gaps = this.resistGaps(ctx, team); } catch (e) { gaps = 0; } }
			return logic + 20 * usage + 30 * cover + plan - gaps + rng() * 0.01;
		};
		let team = drafted.slice(0, ctx.size);
		let best = value(team);
		for (let pass = 0, improved = true; improved && pass < 4; pass++) {
			improved = false;
			for (let slot = 0; slot < team.length; slot++) {
				for (const incoming of drafted) {
					if (keep.includes(team[slot])) break;
					if (team.includes(incoming)) continue;
					const trial = team.slice();
					trial[slot] = incoming;
					const v = value(trial);
					if (v > best + 0.5) { best = v; team = trial; improved = true; }
				}
			}
		}
		return team;
	}

	/*
	 * A dedicated stall team (24 Sep 2026), or null when this format cannot
	 * make one. The owner wants the bots to "build dedicated stall sometimes...
	 * since it goes against usage": stall is rare on the ladder, which is what
	 * makes it a test for players. The six are picked for stall's jobs by
	 * src/stall-builder.js from the whole legal pool - usage, this server's own
	 * results and its buffs only tip a choice between similar walls - and each
	 * try is validated; a species the validator refuses is left out of the next.
	 *
	 * [Gen 9] National Dex has three real Smogon stall teams in
	 * data/teams/natdex/stall-*.txt; half the time two or three members of one
	 * of them are the core and the builder fills the rest, the way a player
	 * starts from a sample team and makes it their own.
	 */
	stallTeam(ctx, constraints, rng) {
		const SB = require('./stall-builder');
		/*
		 * Our own formats take nothing from Smogon here: their "usage" is National Dex's
		 * (remoteAliases), a metagame without this server's Pokemon, buffs, Megas
		 * or bans (the owner: "a lot is different in RP, and that matters"). What
		 * tips a choice there is what wins here (data/velvet/rp-usage.json) and
		 * what the Balance Patch buffed.
		 */
		const stats = /^gen\d+rp/.test(ctx.id) ? null : this.usage.get(ctx.id);
		const here = this.local(ctx.id);
		const buffed = this.buffed();
		const prior = s => {
			const e = stats && (stats[s.name] || stats[s.baseSpecies]);
			const usage = e && e.usage ? (e.usage.weighted || e.usage.raw || 0) : 0;
			const row = here && (here[s.name] || here[s.baseSpecies]);
			return Math.min(1, usage / 0.08 + (row && row.score > 0 ? 0.6 : 0) + (buffed[s.id] ? 0.4 : 0));
		};
		if (!ctx.stallProfiles) ctx.stallProfiles = new Map();
		const banned = new Set(constraints.banned || []);
		for (let attempt = 0; attempt < 4; attempt++) {
			// Read each try: a refusal below may teach Item Clause or no Tera (learn()).
			const tera = ctx.gen >= 9 && !constraints.noTera && !ctx.ruleTable.has('terastalclause');
			const items = constraints.noItems || ctx.gen < 2 ? false : this.itemIds(ctx);
			const pool = ctx.pool.filter(s => !banned.has(s.id) && this.stallSpeciesOk(ctx, s)).map(s => ({ species: s, prior: prior(s) }));
			const fixed = ctx.id === 'gen9nationaldex' && rng() < 0.5 ? this.stallSeed(ctx, rng, banned) : [];
			let team = null;
			try {
				team = SB.build(ctx.dex, pool, {
					rng, level: ctx.level, items, uniqueItems: !!constraints.uniqueItems, tera, fixed,
					learn: (species, id) => this.canLearn(ctx, species, id),
					megas: mega => !ctx.ruleTable.isBannedSpecies(mega) && !ctx.ruleTable.isBanned(`item:${toID(mega.requiredItem)}`),
					profiles: ctx.stallProfiles,
				});
			} catch (e) { team = null; }
			if (!team || team.length < ctx.size || !SB.stallReport(ctx.dex, team).ok) continue;
			let problems;
			try { problems = ctx.validator.validateTeam(team); } catch (e) { problems = [String(e.message || e)]; }
			if (!problems || !problems.length) return team;
			// The same lessons as the draft (Item Clause, no Tera, a species this format refuses); nothing learned, give up.
			if (!this.learn(ctx, team, problems, constraints)) return null;
			for (const id of constraints.banned || []) banned.add(id);
		}
		return null;
	}

	/*
	 * Whether the format allows the species at all, by the validator (cached per
	 * format). The pool's own filter misses tier bans and Past Pokemon: a
	 * National Dex UU stall team came out with Toxapex ("tagged ND OU, which is
	 * banned") and Floette-Eternal ("does not exist in the National Dex"), and
	 * the draft only learns that one refusal at a time. Only bulky Pokemon that
	 * heal reach the stall search, so this runs a few hundred times per format.
	 */
	stallSpeciesOk(ctx, species) {
		if (!ctx.stallSpecies) ctx.stallSpecies = new Map();
		if (ctx.stallSpecies.has(species.id)) return ctx.stallSpecies.get(species.id);
		const b = species.baseStats;
		// Too frail to be a wall anyway (see stallWorthy in src/stall-builder.js): no need to ask.
		if (Math.max(b.hp * b.def, b.hp * b.spd) * (species.nfe ? 1.5 : 1) < 6000) { ctx.stallSpecies.set(species.id, false); return false; }
		let problems;
		try {
			problems = ctx.validator.validateSet({ species: species.name, ability: Object.values(species.abilities)[0], moves: [], item: '', level: ctx.level, evs: { hp: 4 } }, {}) || [];
		} catch (e) { problems = ['error']; }
		// "which is above RP NU": the RP low tiers' own rule (config/custom-formats.js lowTierRule).
		const ok = !problems.some(p => /exist|banned|obtainable|tagged|not allowed|illegal|above|error/i.test(p) && !/learn|move|ability/i.test(p));
		ctx.stallSpecies.set(species.id, ok);
		return ok;
	}

	/*
	 * Whether this build is a dedicated stall team: see build(). Not before Gen 4
	 * (no Roost and no Stealth Rock: Skarmory and Forretress cannot both set
	 * hazards and heal, and the search found no stall team in gen3ou or gen2ou),
	 * not in Monotype (one type is not a stall core) and not in Little Cup
	 * (level 5 Pokemon learn next to no recovery); those keep the usual draft.
	 */
	/**
	 * The weather this build is planned around, or null: about one team in seven where the
	 * assembler builds (RP formats) and the pool has a setter and two users for some weather.
	 * `options.weather` names one ('sun', 'rain', 'sand', 'snow'), or 'any' for whichever
	 * the pool allows; a named archetype rules it out.
	 */
	pickWeather(ctx, constraints, rng, options = {}) {
		if (!this.assembles(ctx, constraints)) return null;
		if (ctx.ruleTable.has('sametypeclause') || ctx.ruleTable.has('littlecup')) return null;
		const asked = options.weather || null;
		if (!asked && (options.archetype !== undefined || rng() >= WEATHER_SHARE)) return null;
		if (!ctx.weathers) {
			// Whether this format takes a Mega: asked of its own validator, on a bare set.
			const legalMega = (species, mega) => {
				try {
					const move = [...require('./role-sets').learnable(ctx.dex, species)].map(id => ctx.dex.moves.get(id)).find(m => m.exists && !m.isNonstandard && m.category !== 'Status');
					const problems = ctx.validator.validateSet({
						name: species.name, species: species.name, item: mega.requiredItem, ability: Object.values(species.abilities)[0],
						moves: [move ? move.name : 'Tackle'], nature: 'Hardy', evs: { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 }, level: ctx.level, gender: '',
					}, {});
					return !problems || !problems.length;
				} catch (e) { return false; }
			};
			ctx.weathers = WeatherPlan.available(ctx.dex, ctx.pool, species => require('./role-sets').learnable(ctx.dex, species), legalMega);
		}
		const names = Object.keys(ctx.weathers).filter(n => !asked || asked === 'any' || asked === n);
		if (!names.length) return null;
		const name = names[Math.floor(rng() * names.length)];
		// Half weather: the setter and one user on an otherwise ordinary team.
		const half = options.half === undefined ? rng() < WeatherPlan.HALF_SHARE : !!options.half;
		return { name, half, ...ctx.weathers[name] };
	}

	wantsStall(ctx, constraints, rng, options = {}) {
		const share = options.archetype === undefined ? stallShare(ctx.id) : options.archetype === 'stall' ? 1 : 0;
		if (share <= 0 || !this.drafts(ctx, constraints) || ctx.gen < 4) return false;
		if (ctx.ruleTable.has('sametypeclause') || ctx.ruleTable.has('littlecup')) return false;
		return rng() < share;
	}

	/** Two or three members of one of the Smogon National Dex stall teams, as fixed sets for the stall builder. */
	stallSeed(ctx, rng, banned) {
		const dir = path.join(__dirname, '..', 'data', 'teams', 'natdex');
		let files = [];
		try { files = fs.readdirSync(dir).filter(f => /^stall-.*\.txt$/.test(f)); } catch (e) { return []; }
		if (!files.length) return [];
		let sets = null;
		try { sets = Teams.import(fs.readFileSync(path.join(dir, pick(rng, files)), 'utf8')); } catch (e) { sets = null; }
		if (!sets) return [];
		const RS = require('./role-sets');
		const out = [];
		for (const set of shuffled(rng, sets)) {
			if (out.length >= 2 + Math.floor(rng() * 2)) break;
			const species = ctx.dex.species.get(set.species);
			if (!species.exists || banned.has(species.id)) continue;
			// Payapa Berry Toxapex: a one-use item, which a stall team here does not carry (see stallReport).
			const item = TeamLogic.ONE_USE_ITEMS.includes(toID(set.item)) || RS.CHOICE_ITEMS.includes(toID(set.item)) ? 'Leftovers' : set.item;
			const copy = { ...set, name: species.name, item, level: ctx.level };
			if (ctx.ruleTable.has('terastalclause')) delete copy.teraType;
			let problems;
			try { problems = ctx.validator.validateSet({ ...copy }, {}); } catch (e) { problems = ['error']; }
			if (!problems || !problems.length) out.push(copy);
		}
		return out;
	}

	/** An archetype to aim a draft at, by ARCHETYPE_ODDS. */
	pickArchetype(rng) {
		let r = rng();
		for (const [name, p] of ARCHETYPE_ODDS) { r -= p; if (r <= 0) return name; }
		return ARCHETYPE_ODDS[0][0];
	}

	/*
	 * The checklist's fixed slots, after the six are chosen (24 Sep 2026).
	 *
	 * The draft only chooses among whole sets, so when none of the twelve drew a
	 * Stealth Rock set the team went without: "no Stealth Rock" was the hard
	 * failure on over half of the drafted gen9ou teams. The assembler already
	 * teaches the missing piece to whoever loses least by it
	 * (src/team-assembler.js); this does the same for the draft - Stealth Rock
	 * ("on almost every team", Pinkacross B9; checklist rule 1), then a second
	 * answer to setup (rule 11) - and keeps a change only when the set still
	 * validates in this format and the checklist score does not drop.
	 */
	polish(ctx, team, rng, constraints = {}) {
		if (team.length < 3) return team;
		const A = require('./team-assembler');
		const stage = ctx.gen >= 4 ? 'full' : 'basics';
		if (stage !== 'full') return team;
		const threats = this.threats(ctx);
		const scoreOf = () => { try { return TeamLogic.score(ctx.dex, team, { stage, threats }).score; } catch (e) { return -Infinity; } };
		const legalFor = set => {
			const species = ctx.dex.species.get(set.species);
			return new Set([...require('./role-sets').learnable(ctx.dex, species)].filter(id => this.canLearn(ctx, species, id)));
		};
		const tryTeach = (set, ids) => {
			const before = { moves: set.moves.slice(), item: set.item };
			const was = scoreOf();
			const withRole = { ...set, role: set.role || require('./role-sets').inferRole(ctx.dex, set) };
			if (!A.teach(ctx.dex, withRole, ids, legalFor(set))) return false;
			set.moves = withRole.moves;
			this.sane(ctx, ctx.dex.species.get(set.species), set, rng, constraints);
			let problems;
			try { problems = ctx.validator.validateSet({ ...set }, {}); } catch (e) { problems = ['error']; }
			if ((problems && problems.length) || scoreOf() < was || !set.moves.some(m => ids.includes(toID(m)))) {
				set.moves = before.moves; set.item = before.item;
				return false;
			}
			return true;
		};
		const RS = require('./role-sets');
		const supportive = set => {
			const role = set.role || RS.inferRole(ctx.dex, set);
			return RS.SUPPORT_ROLES.includes(role) ? 3 : RS.BULKY_ROLES.includes(role) ? 2 : role === 'Fast Attacker' ? 1 : 0;
		};
		let report = TeamLogic.analyze(ctx.dex, team);
		if (!report.stealthRock.length) {
			for (const set of team.slice().sort((a, b) => supportive(b) - supportive(a))) if (tryTeach(set, TeamLogic.MOVES.stealthRock)) break;
		}
		report = TeamLogic.analyze(ctx.dex, team);
		if (report.setupMechanisms.length < 2 || !report.specialSetupAnswer) {
			const answers = [['haze', 'clearsmog'], ['whirlwind', 'roar', 'dragontail'], ['encore'], ['thunderwave', 'glare', 'nuzzle']];
			outer: for (const ids of answers) {
				for (const set of team.filter(s => supportive(s) >= 2 && toID(s.item) !== 'assaultvest' && !RS.CHOICE_ITEMS.includes(toID(s.item)))) {
					if (tryTeach(set, ids)) break outer;
				}
			}
		}
		return team;
	}

	/**
	 * Air Balloon where it does something (the owner, 1 Jan 2027: "can be neat but it has logic", after a team with three).
	 * Each holder was sensible alone - every set comes from statistics that don't see the team. One balloon a team, on
	 * somebody Ground really hurts: 4x before 2x, then the one that turns the free turn into a boost, then the Ghost that
	 * blocks a spin. Not on a wall, whose balloon is gone at the first hit it was brought to take.
	 */
	balloons(ctx, team, constraints = {}) {
		const RS = require('./role-sets');
		const worth = set => {
			const species = ctx.dex.species.get(set.species);
			const ids = set.moves.map(toID);
			if (!ctx.dex.getImmunity('Ground', species.types) || ['levitate', 'eartheater'].includes(toID(set.ability))) return 0;
			const weak = ctx.dex.getEffectiveness('Ground', species.types);
			const boosts = ids.some(id => RS.SETUP.includes(id));
			if (weak < 1 || (!boosts && ids.some(id => RS.RECOVERY.includes(id)) && RS.BULKY_ROLES.includes(set.role || RS.inferRole(ctx.dex, set)))) return 0;
			return weak * 4 + (boosts ? 2 : 0) + (species.types.includes('Ghost') ? 1 : 0);
		};
		const holders = team.filter(set => toID(set.item) === 'airballoon').sort((a, b) => worth(b) - worth(a));
		for (const [i, set] of holders.entries()) {
			if (i === 0 && worth(set)) continue;
			const allowed = new Set([...this.itemIds(ctx)].filter(id => id !== 'airballoon'));
			set.item = RS.itemFor(ctx.dex, ctx.dex.species.get(set.species), { role: RS.inferRole(ctx.dex, { ...set, item: '' }), ability: set.ability }, set.moves, RS.sideOf(ctx.dex, set),
				allowed, { oneUse: !['balance', 'stall'].includes(constraints.archetype), threats: this.threats(ctx) }) || (allowed.has('leftovers') ? 'Leftovers' : '');
		}
		return team;
	}

	/**
	 * @param {string} formatId
	 * @returns {string|null} packed team, or null when the server generates it
	 */
	build(formatId, seed, options = {}) {
		const packed = this.buildAny(formatId, seed, options);
		if (!packed) return packed;
		const id = Dex.formats.get(formatId).id;
		if (/rpcollab$/.test(id)) return this.withGuest(formatId, packed, seed, 'collab.js');
		if (/rptouhou$/.test(id)) return this.withGuest(formatId, packed, seed, 'touhou.js');
		const { stones } = this.context(formatId);
		if (stones) {
			// Its Megas are what the format is for: a weather team, or a drafted one, may have come without.
			const team = Teams.unpack(packed);
			const { dex, validator } = this.context(formatId);
			if (!team.some(set => dex.items.get(set.item).megaStone) && team.some(set => stones[toID(set.species)])) {
				const trial = team.map(set => ({ ...set }));
				trial.sort((a, b) => this.megaWorth(dex, stones, b.species) - this.megaWorth(dex, stones, a.species))[0].item = stones[toID(trial[0].species)];
				const given = team.map(set => trial.find(other => other.species === set.species));
				if (!validator.validateTeam(given.map(set => ({ ...set })))) return Teams.pack(given);
			}
		}
		return packed;
	}

	/** The stat total of the Mega a Pokemon is with its stone in a format of Megas alone. */
	megaWorth(dex, stones, name) {
		const stone = stones[toID(name)];
		return stone ? dex.species.get(Object.values(dex.items.get(stone).megaStone)[0]).bst : 0;
	}

	/**
	 * RP Collab exists for its collab Pokemon, and a 570-stat Funerfly drawn by strength
	 * against the AG pool almost never made the six: a team there brings one, in place
	 * of another member, whenever the team stays legal with it. RP Touhou the same, with
	 * one of its Touhou Pokemon.
	 */
	withGuest(formatId, packed, seed, file) {
		const ctx = this.context(formatId);
		const guests = new Set(require(`pokemon-showdown/dist/data/velvet/${file}`).SPECIES);
		const team = Teams.unpack(packed);
		if (team.some(set => guests.has(toID(ctx.dex.species.get(set.species).baseSpecies)))) return packed;
		const choices = ctx.pool.filter(s => guests.has(s.id));
		if (!choices.length) return packed;
		let s = ((seed ?? Date.now()) ^ 0x5bd1e995) >>> 0;
		const rng = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 0x100000000; };
		// The first draws of neighbouring seeds (1, 2, 3... or two clock readings) land together:
		// without these the bot brought the same guest to every RP Collab team.
		for (let i = 0; i < 3; i++) rng();
		const set = this.buildSet(ctx, choices[Math.floor(rng() * choices.length)], {}, rng, {});
		if (!set) return packed;
		// Never the lead; the others from the back, keeping the first swap that validates.
		for (let i = team.length - 1; i > 0; i--) {
			const trial = team.slice();
			trial[i] = { ...set, item: team.some((t, j) => j !== i && t.item && t.item === set.item) ? team[i].item : set.item };
			let problems;
			try { problems = ctx.validator.validateTeam(trial); } catch (e) { problems = [String(e.message || e)]; }
			if (!problems || !problems.length) return Teams.pack(trial);
		}
		return packed;
	}

	buildAny(formatId, seed, options = {}) {
		if (!this.needsTeam(formatId)) return null;
		const ctx = this.context(formatId);
		let s = (seed === undefined || seed === null ? (Date.now() ^ (Math.random() * 0xffffffff)) : seed) >>> 0;
		const rng = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 0x100000000; };

		const constraints = {};
		let last = null;
		/*
		 * Dedicated stall, some of the time (24 Sep 2026): `options.archetype`
		 * 'stall' asks for it, anything else rules it out, and with neither the
		 * format's share decides (stallShare in src/ladder-defaults.js, about one
		 * team in eight). Drawn once per build, not per pass: a pass that fails
		 * falls back to the usual draft rather than drawing again. Only where the
		 * checklist applies (six-Pokemon singles, see drafts()).
		 */
		if (!options.weather && this.wantsStall(ctx, constraints, rng, options)) {
			const team = this.stallTeam(ctx, constraints, rng);
			if (team) return Teams.pack(team);
		}
		// One of the owner's own teams, once in a while (src/staples.js).
		const whole = options.archetype || options.weather || options.plain ? null : wholeTeam(ctx.id, rng);
		if (whole) {
			const team = Teams.import(whole);
			let problems;
			try { problems = team && ctx.validator.validateTeam(team); } catch (e) { problems = [String(e.message || e)]; }
			if (team && (!problems || !problems.length)) return Teams.pack(team);
		}
		// A weather team, some of the time (src/weather-plan.js). Drawn once per build.
		constraints.weather = this.pickWeather(ctx, constraints, rng, options);
		// `options.plain`: build as before the plan reached the assembler (for comparing the two).
		constraints.plainPlan = !!options.plain;
		for (let pass = 0; pass < 8; pass++) {
			// A weather core that will not validate after three tries gives way to an ordinary team.
			if (pass >= 3) constraints.weather = null;
			// The plan, before the assembler as well as the draft.
			{
				const wanted = ARCHETYPE_ODDS.some(([name]) => name === options.archetype) ? options.archetype : null;
				constraints.archetype = this.drafts(ctx, constraints) ? wanted || this.pickArchetype(rng) : null;
			}
			// The assembler first where it applies; anything it cannot make legal
			// falls through to the draw below rather than failing the build.
			if (this.assembles(ctx, constraints)) {
				let assembled = null;
				try { assembled = this.assembleTeam(ctx, constraints, rng); } catch (e) { assembled = null; }
				if (assembled) {
					let problems;
					try { problems = ctx.validator.validateTeam(assembled); } catch (e) { problems = [String(e.message || e)]; }
					if (!problems || !problems.length) return Teams.pack(assembled);
					last = problems;
					this.learn(ctx, assembled, problems, constraints);
				}
			}

			/*
			 * The plan first (24 Sep 2026): a drafted team aims at one archetype, and
			 * each species' set is drawn to suit it (pickByArchetype) - "pick a
			 * playstyle that suits the core" is step 2 of Pinkacross's 8 steps (B18)
			 * and step 1 of the checklist's build procedure. Drawn per pass, so the
			 * ladder sees every kind of team.
			 */
			// `options.archetype` may name one (a study pitting stall against offense); else the draw decides.
			const asked = ARCHETYPE_ODDS.some(([name]) => name === options.archetype) ? options.archetype : null;
			constraints.archetype = this.drafts(ctx, constraints) ? asked || this.pickArchetype(rng) : null;
			const team = [];
			const teamHas = {};
			const usedItems = new Set();
			// 'mega' and 'z', at most once each - see gimmickOf.
			const gimmicksUsed = new Set();
			// A draft of more sets than fit, when the format is one the teambuilding
			// checklist applies to; the best six of them are the team.
			const draft = this.drafts(ctx, constraints) ? ctx.size * 2 : ctx.size;
			const drafted = [];
			// The owner's top picks of this format (src/staples.js); after three refused teams, without.
			const staples = [];
			for (const { species, set: own, nudge } of pass < 3 && this.drafts(ctx, constraints) ? drawStaples(ctx.id, rng) : []) {
				const found = ctx.pool.find(s => s.name === species);
				const set = found && this.buildSet(ctx, found, teamHas, rng, constraints);
				if (!set) continue;
				drafted.push(wear(set, own || ownSet(ctx.id, set, rng)));
				if (!nudge) staples.push(set);
			}
			for (const species of this.candidates(ctx, constraints, rng)) {
				if (drafted.length >= draft) break;
				if (drafted.some(t => ctx.dex.species.get(t.species).baseSpecies === species.baseSpecies)) continue;
				if (tooOften(ctx.id, species.name, rng)) continue;
				// One that is only worth it as a Mega (src/staples.js ONLY) stays home when the team has its Mega.
				const only = onlySets(ctx.id, species.name);
				if (only && this.gimmickOf(ctx, only[0].item) && drafted.some(t => this.gimmickOf(ctx, t.item) === this.gimmickOf(ctx, only[0].item))) continue;
				const set = this.buildSet(ctx, species, teamHas, rng, constraints);
				if (set) drafted.push(wear(set, ownSet(ctx.id, set, rng)));
				if (!set || staples.length > 1 || !this.drafts(ctx, constraints) || !setsRoom(ctx.id, species.name, rng)) continue;
				// A Trick Room setter, with two to use it.
				const users = drafted.filter(s => s !== set && slowAttacker(s, ctx.dex)).slice(0, 2);
				for (const other of this.candidates(ctx, constraints, rng)) {
					if (users.length >= 2) break;
					if (other.baseStats.spe > 60 || Math.max(other.baseStats.atk, other.baseStats.spa) < 100) continue;
					if (drafted.some(t => ctx.dex.species.get(t.species).baseSpecies === other.baseSpecies)) continue;
					const slow = this.buildSet(ctx, other, teamHas, rng, constraints);
					if (!slow) continue;
					wear(slow, ownSet(ctx.id, slow, rng));
					if (slowAttacker(slow, ctx.dex)) { drafted.push(slow); users.push(slow); }
				}
				if (users.length === 2) staples.push(set, ...users.filter(s => !staples.includes(s)));
			}
			const chosen = this.chooseTeam(ctx, drafted, rng, constraints.archetype, staples);
			if (this.drafts(ctx, constraints)) this.polish(ctx, chosen, rng, constraints);
			if (this.drafts(ctx, constraints)) fitTeam(ctx.id, chosen, ctx.dex, rng);
			if (this.drafts(ctx, constraints)) this.balloons(ctx, chosen, constraints);
			// It also keeps its stone over a Mega drafted after it.
			const claims = new Map(chosen.filter(s => onlySets(ctx.id, s.species) && this.gimmickOf(ctx, s.item)).map(s => [this.gimmickOf(ctx, s.item), s]));
			for (const set of chosen) {
				if (constraints.uniqueItems && set.item) {
					/*
					 * Item Clause: a second Leftovers becomes the next item that suits
					 * this set among those not taken (24 Sep 2026), not the next name on
					 * a fixed list - which handed a wall a Choice Band.
					 */
					if (usedItems.has(set.item)) set.item = this.fitItem(ctx, set, usedItems) || ctx.items.find(i => !usedItems.has(i)) || '';
					if (set.item) usedItems.add(set.item);
				}

				/*
				 * One Mega and one Z-move per team, because the game allows one of
				 * each and the second is a dead item slot.
				 *
				 * The Pokemon is kept - it was drawn for a reason - and only the
				 * item is replaced, with something ordinary from the format's own
				 * list. That is the difference between "this team has two Mega
				 * Stones" and "this team is now five Pokemon".
				 */
				const gimmick = this.gimmickOf(ctx, set.item);
				if (gimmick) {
					if (gimmicksUsed.has(gimmick) || (claims.has(gimmick) && claims.get(gimmick) !== set)) {
						// An item that suits the set (24 Sep 2026): a random one from the list put an Assault Vest on a Stealth Rock Glimmora.
						const plain = ctx.items.filter(name => !this.gimmickOf(ctx, name) && !usedItems.has(name));
						set.item = this.fitItem(ctx, set, usedItems) || (plain.length ? pick(rng, plain) : '');
					} else {
						gimmicksUsed.add(gimmick);
					}
				}
				team.push(set);
			}
			if (team.length < ctx.size) { last = [`only built ${team.length}/${ctx.size} sets`]; continue; }

			let problems;
			try { problems = ctx.validator.validateTeam(team); } catch (e) { problems = [String(e.message || e)]; }
			if (!problems || !problems.length) return Teams.pack(team);
			last = problems;
			// A species rejected under the old constraints may well be buildable
			// under the new ones, so the "cannot build this" cache must not
			// outlive the constraints it was recorded against.
			if (this.learn(ctx, team, problems, constraints)) {
				for (const key of [...this.speciesOk.keys()]) {
					if (key.startsWith(`${ctx.id}|`) && this.speciesOk.get(key) === false) this.speciesOk.delete(key);
				}
			}
		}
		throw new Error(`Could not build a legal team for ${formatId}: ${(last || []).slice(0, 2).join(' | ')}`);
	}
}

module.exports = { TeamBuilder };
