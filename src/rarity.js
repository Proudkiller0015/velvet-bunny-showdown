'use strict';
/**
 * The rarity ladder: one ranking of every Pokemon, used by wild encounters,
 * the encounter tables and the RP bot's gacha.
 *
 * Two keys, in this order:
 *
 *   1. CLASS - what kind of Pokemon it is.
 *        boxart > mythical > legendary > paradox > ub > pseudo > starter > rare > medium > common
 *      "boxart" is a restricted legendary (the ones on a game's box). Rare,
 *      medium and common are ordinary lines sorted by what they grow into.
 *   2. USAGE - the Smogon tier of the strongest thing the line becomes, so a
 *      Garchomp line outranks a Goodra line inside the pseudo class.
 *
 * Not all of a class is equal, which is what the second key is for.
 *
 * Kagura is open world, so a PLACE never decides how rare something is - it
 * only decides which Pokemon live there. Odds come from the ladder and from how
 * many badges the trainer has: each headliner class has a badge count it is
 * "at home" at, and below that it thins out rather than vanishing.
 *
 * rp-bot/src/pokemon/rarity.js is a copy of this file; its test checks the two
 * agree.
 */

const Dex = require('./rp-dex')();
// Every Pokemon's RP ladder tier (scripts/build-rp-tiers.js writes it here and into the RP bot).
let RP_TIERS = {};
try { RP_TIERS = require('./rp-tiers.json'); } catch (e) { /* no file: Smogon's tiers only */ }

const STARTERS = new Set(['bulbasaur', 'charmander', 'squirtle', 'chikorita', 'cyndaquil', 'totodile', 'treecko',
	'torchic', 'mudkip', 'turtwig', 'chimchar', 'piplup', 'snivy', 'tepig', 'oshawott', 'chespin', 'fennekin',
	'froakie', 'rowlet', 'litten', 'popplio', 'grookey', 'scorbunny', 'sobble', 'sprigatito', 'fuecoco', 'quaxly',
	'pikachu', 'pichu', 'eevee']);
/** The real pseudo-legendaries. Anything that calls itself one in words uses this. */
const PSEUDO_LINES = new Set(['dratini', 'larvitar', 'bagon', 'beldum', 'gible', 'deino', 'goomy', 'jangmoo', 'dreepy', 'frigibax']);
/*
 * Who is PRICED like one, which is a different question.
 *
 * Spiritomb is not a pseudo-legendary and is never called one - it is a
 * 108-spirit oddity with a 485 stat total. It is here because of how hard it is
 * to get: in its own games it appears at all only after thirty-two people trade
 * through the same Odd Keystone. So it is rated, priced, weighted in the grass
 * and sorted on the boards at that rung, while the Pseudo Vault and every line
 * of text that says "pseudo-legendary" goes on reading PSEUDO_LINES.
 */
const PSEUDOS = new Set([...PSEUDO_LINES, 'spiritomb']);
/*
 * Every Paradox form by name, because the Dex's tags miss the later DLC ones -
 * Raging Bolt, Gouging Fire, Iron Crown and Iron Boulder carry no tag at all
 * and would otherwise pass for ordinary lines.
 */
const PARADOXES = new Set(['greattusk', 'screamtail', 'brutebonnet', 'fluttermane', 'slitherwing', 'sandyshocks',
	'roaringmoon', 'walkingwake', 'gougingfire', 'ragingbolt', 'irontreads', 'ironbundle', 'ironhands', 'ironjugulis',
	'ironmoth', 'ironthorns', 'ironvaliant', 'ironleaves', 'ironboulder', 'ironcrown']);

/** Lowest first. The index is the class's rank. */
/*
 * Prized: each generation's unofficial "identity" Pokemon - the special find of its gen
 * (owner, 1 Oct 2026: "zorua should be rarer... lucario and friends", "star system should
 * also agree"). Between rare and starter: three stars, a standard-priced board, and in
 * the wild a headliner - met only where a place lists it, from its rare finds. By the
 * line's first stage. Starters and pseudos are already above it.
 */
const PRIZED = new Set([
	'eevee', 'lapras', 'munchlax',   // Gen 1 (Snorlax's line starts at Munchlax)
	'togepi',                        // Gen 2
	'absol', 'feebas',               // Gen 3
	'riolu', 'rotom',                // Gen 4
	'zorua', 'zoruahisui',           // Gen 5
	'honedge',                       // Gen 6
	'mimikyu',                       // Gen 7
	'toxel',                         // Gen 8
	'gimmighoul',                    // Gen 9
]);
/*
 * Touhou: the Boneka, the Touhou Pokemon met in Gensokyo (21 Oct 2026). Each is a
 * one-in-a-hundred find wherever it lives and carries a near-legendary stat total, so
 * it sits just above the pseudo-legendaries. The legendary ones (TOUHOU_LEGENDS) are
 * legendary like any other.
 */
const CLASSES = ['common', 'medium', 'rare', 'prized', 'starter', 'pseudo', 'touhou', 'ub', 'paradox', 'legendary', 'mythical', 'boxart'];
const RANK = Object.fromEntries(CLASSES.map((c, i) => [c, i]));
/** Classes that are never met in the wild: story events and the Legendary Signal only. */
const NEVER_WILD = new Set(['legendary', 'mythical', 'boxart']);
/** Classes that only appear at a place that lists them. */
const HEADLINERS = new Set(['prized', 'starter', 'pseudo', 'touhou', 'ub', 'paradox', 'legendary', 'mythical', 'boxart']);

/*
 * The legendary Touhou Pokemon, by base species id. The server's dex tags them
 * Sub-Legendary (data/velvet/touhou.js LEGENDS); the RP bot's dex has never heard of
 * any Touhou Pokemon, so it reads this list and the RP tier table instead.
 * test/gensokyo-encounters.test.js keeps the two lists equal.
 */
const TOUHOU_LEGENDS = new Set(['yukariyakumo', 'okinamatara', 'kanakoyasaka', 'suwakomoriya', 'eikishiki', 'hecatia',
	'junko', 'sagumekishin', 'watatsukinotoyohime', 'watatsukinoyorihime', 'keikihaniyasushin', 'chimatatenkyuu',
	'zanmunippaku', 'ariyaiwanaga']);
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Ordinary lines, by the base stat total of what they become. */
const RARE_FROM = 540;
const MEDIUM_FROM = 430;

/** Smogon tiers as numbers. */
const TIER_VALUE = {
	LC: 0, NFE: 0, ZU: 0, ZUBL: 0.5, PU: 1, PUBL: 1.5, NU: 2, NUBL: 2.5, RU: 3, RUBL: 3.5,
	UU: 4, UUBL: 4.5, OU: 5, UUBER: 5.5, UBER: 6, AG: 6,
	// The Touhou tier tops the RP ladder (Touhou > Collab > AG > Uber); usage among Boneka is flat.
	TOUHOU: 6,
};
function tierValue(tier) {
	const t = String(tier || '').toUpperCase().replace(/[()]/g, '').trim();
	return t in TIER_VALUE ? TIER_VALUE[t] : null;
}

/**
 * The badge count each class is at home at. Below it, every missing badge
 * quarters the odds - still possible on day one, as it should be in an open
 * world, just not likely.
 */
const BADGE_HOME = { common: 0, medium: 0, rare: 0, prized: 0, starter: 0, pseudo: 2, touhou: 0, ub: 4, paradox: 5 };

const species = s => (typeof s === 'string' ? Dex.species.get(s) : s);
const bst = s => Object.values(s.baseStats).reduce((a, b) => a + b, 0);
function rootOf(s) {
	let x = species(s);
	for (let i = 0; i < 4 && x.prevo; i++) x = Dex.species.get(x.prevo);
	return x;
}
/** The line from the root down, every branch. */
function lineOf(s) {
	const out = [];
	const walk = (x, depth) => {
		if (!x.exists || depth > 4 || out.includes(x)) return;
		out.push(x);
		for (const e of x.evos || []) walk(Dex.species.get(e), depth + 1);
	};
	walk(rootOf(s), 0);
	return out;
}

/**
 * 'legendary' or 'touhou' for a Touhou Pokemon, null for anything else. Works without
 * the server's dex (the RP bot's has no Touhou Pokemon): the RP tier table names every
 * one a player can pick, and a forme reads as its base ("hecatiaearth" is Hecatia's).
 */
function touhouClass(s, name) {
	const known = !!(s && s.exists);
	const id = toID(known ? s.name : (typeof name === 'string' ? name : name && name.name));
	const base = known ? toID(s.baseSpecies) : '';
	const touhou = (known && s.tier === 'Touhou') || RP_TIERS[id] === 'Touhou' || (!!base && RP_TIERS[base] === 'Touhou');
	const legend = [...TOUHOU_LEGENDS].some(l => (base || id) === l || (base || id).startsWith(l));
	if (legend && (touhou || !known)) return 'legendary';
	return touhou ? 'touhou' : null;
}

const classCache = new Map();
/** A Pokemon's class. Forms take their base species' class. */
function classOf(name) {
	let s = species(name);
	const guest = touhouClass(s, name);
	if (guest) return guest;
	/*
	 * The Collab Pokemon (crossover guests: King Boo, the Lobotomy Corporation ones) are
	 * unknown to this dex too. Each is one of a kind with a strong stat total, so rare,
	 * the class a 540+ line would get.
	 */
	if ((!s || !s.exists) && RP_TIERS[toID(typeof name === 'string' ? name : name && name.name)] === 'Collab') return 'rare';
	if (!s || !s.exists) return 'common';
	if (classCache.has(s.id)) return classCache.get(s.id);
	const base = Dex.species.get(s.baseSpecies);
	const tags = new Set([...(s.tags || []), ...(base.tags || [])]);
	const root = rootOf(base);
	let c;
	if (tags.has('Restricted Legendary')) c = 'boxart';
	else if (tags.has('Mythical')) c = 'mythical';
	else if (tags.has('Sub-Legendary')) c = 'legendary';
	else if (tags.has('Paradox') || PARADOXES.has(base.id)) c = 'paradox';
	else if (tags.has('Ultra Beast')) c = 'ub';
	else if (PSEUDOS.has(root.id)) c = 'pseudo';
	else if (STARTERS.has(root.id)) c = 'starter';
	else if (PRIZED.has(root.id)) c = 'prized';
	else {
		const power = Math.max(...lineOf(s).map(bst));
		c = power >= RARE_FROM ? 'rare' : power >= MEDIUM_FROM ? 'medium' : 'common';
		/*
		 * The RP tier lifts an ordinary line (the owner, 30 Sep 2026: "tier shifts
		 * should help rarity for Pokemon that aren't overwritten"): UU and above is
		 * at least rare, NUBL and above at least medium. Never lowers a class, and
		 * never touches the classes set by hand above (pseudos, Spiritomb, starters,
		 * UBs, Paradoxes, legendaries).
		 */
		const usage = usageOf(s);
		if (usage >= TIER_VALUE.UU) c = 'rare';
		else if (usage >= TIER_VALUE.NUBL && c === 'common') c = 'medium';
	}
	classCache.set(s.id, c);
	return c;
}

/** Whether this Pokemon really is a pseudo-legendary, rather than merely priced as one. */
function isPseudoLine(name) {
	const s = Dex.species.get(String(name || ''));
	if (!s || !s.exists) return false;
	return PSEUDO_LINES.has(rootOf(Dex.species.get(s.baseSpecies)).id);
}

const usageCache = new Map();
/**
 * How good the line is in battle, 0 (ZU and below) to 6 (Uber), judged on its
 * best final stage. A line with no tier anywhere falls back to its stats.
 */
function usageOf(name) {
	const s = species(name);
	// A Pokemon this dex does not know (a Touhou one, in the RP bot): its RP tier, if it has one.
	if (!s || !s.exists) return tierValue(RP_TIERS[toID(typeof name === 'string' ? name : name && name.name)]) || 0;
	if (usageCache.has(s.id)) return usageCache.get(s.id);
	let best = null;
	// The RP tier first: our own tier list (scripts/build-rp-tiers.js), so a tier
	// shift reaches rarity (the owner, 30 Sep 2026). Smogon's columns are the fallback.
	for (const x of lineOf(s)) {
		const v = tierValue(RP_TIERS[x.id]);
		if (v !== null && (best === null || v > best)) best = v;
	}
	if (best !== null) { usageCache.set(s.id, best); return best; }
	for (const x of lineOf(s)) {
		// The ninth-generation tier first, natDexTier for lines Scarlet and Violet
		// left out. The tier review (data/velvet/tiering.js) stamps "RU" into
		// natDexTier for anything below RU, so on an Illegal line that value is
		// the stamp, not a verdict - Butterfree is not an RU Pokemon.
		const dex = x.natDexTier === 'RU' && x.tier === 'Illegal' ? null : tierValue(x.natDexTier);
		const v = tierValue(x.tier) ?? dex;
		// LC and NFE say nothing about the line; only a final stage's tier counts.
		if (v !== null && !['LC', 'NFE'].includes(x.tier) && (best === null || v > best)) best = v;
	}
	if (best === null) {
		const power = Math.max(...lineOf(s).map(bst));
		best = power >= 600 ? 5 : power >= 580 ? 4 : power >= 535 ? 3 : power >= 500 ? 2 : power >= 450 ? 1 : 0;
	}
	usageCache.set(s.id, best);
	return best;
}

/** Sort key: higher is rarer. Class first, usage inside it. */
const score = name => RANK[classOf(name)] * 10 + usageOf(name);
/** Rarest first. */
const compare = (a, b) => score(b) - score(a);

/*
 * How often a class turns up in the wild, relative to an ordinary line. Within
 * a class, every usage step above ZU takes a little more off, so a Garchomp line
 * is rarer than a Goodra line and a Flutter Mane rarer than a Sandy Shocks.
 */
// Touhou: never weighed here - a Boneka is met only where a Gensokyo table names it, at a flat 1% (encounters.js).
const WILD_WEIGHT = { common: 1, medium: 1, rare: 1, prized: 1, starter: 0.03, pseudo: 0.02, touhou: 0, ub: 0.012, paradox: 0.01 };
function wildWeight(name, badges = 8) {
	const c = classOf(name);
	if (NEVER_WILD.has(c)) return 0;
	// Ordinary lines are already weighed by power against badges; the usage
	// step is for the classes the RP made rare on purpose.
	const usage = HEADLINERS.has(c) ? usageOf(name) : 0;
	const short = Math.max(0, BADGE_HOME[c] - (Number(badges) || 0));
	return WILD_WEIGHT[c] * Math.pow(0.85, usage) * Math.pow(0.25, short);
}

module.exports = {
	STARTERS, PSEUDOS, PSEUDO_LINES, PRIZED, isPseudoLine, PARADOXES, TOUHOU_LEGENDS, touhouClass, CLASSES, RANK, NEVER_WILD, HEADLINERS, BADGE_HOME, WILD_WEIGHT, RARE_FROM, MEDIUM_FROM,
	tierValue, classOf, usageOf, score, compare, wildWeight,
};
