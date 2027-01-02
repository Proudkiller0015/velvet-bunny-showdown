'use strict';
/**
 * V2: v.2's own format (#v2-format, 2 Jan 2027; added for the owner the same day). National Dex OU with a part of what
 * RP has: ten of its shared moves for who learns them there, its move buffs, the Pokemon named below as they are in RP,
 * and v.2's own changes. Nothing else of RP is in it, and nothing here is in RP.
 *
 * It is a ruleset (ruleset.js): a mod of its own over the ninth generation. What it shares with RP is taken from the RP
 * mod when this one is made, so a later fix there counts here too. A new idea for the format: change a list below, then
 * `npm run setup && node scripts/build-partner.js && node test/partner-v2.test.js`.
 */

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const words = text => text.split(' ').filter(Boolean);
const sim = () => require('../../sim/dex').Dex;

/** "Moves I'd like to keep distributed": for everybody who learns them in RP. */
const SHARED = words('voltaiclance craghammer hivefrenzy silkslice chillingmist sparkscamper velvetpress venomslip oxidize tremorshot');
/** "Keep all the move buffs except for hyper beam-like moves and explosion moves": those stay as they are in the games. */
const AS_IN_THE_GAMES = words('hyperbeam gigaimpact blastburn frenzyplant hydrocannon rockwrecker roaroftime prismaticlaser eternabeam meteorassault explosion selfdestruct mistyexplosion');
/** "Buffs/New stuff to keep": stats, abilities and moves as in RP. Those of `ABILITY` only their ability. */
const KEPT = words('ampharos flygon gengar sylveon swampert jolteon seviper meloetta meloettapirouette flareon dodrio snorlax leavanny');
/** The other moves of RP's own that they have. */
const OF_THE_KEPT = words('hustleup fierysting anvildrop velvetguard wavecharge twilightexit carrionfeast viperstrike auraresonance chrysalisveil penance');
const ABILITY = words('ampharosmega meowsticmmega meowsticfmega gallademega skarmorymega goodra goodrahisui walrein avalugg avalugghisui florges');
const EEVEELUTIONS = words('vaporeon jolteon flareon espeon umbreon leafeon glaceon sylveon');
/** Its own Megas: from whom, and what is different from RP. */
const MEGAS = {
	flygonmegax: ['flygon', { baseStats: { hp: 80, atk: 160, def: 110, spa: 80, spd: 80, spe: 110 }, abilities: { 0: 'Sand Rush' } }],
	flygonmegay: ['flygon', {}],
	miniormega: ['minior', {}],
};
/** v.2's own changes. */
const ABILITIES_OF = {
	vaporeon: { 0: 'Water Absorb', H: 'Regenerator' },
	umbreon: { 0: 'Synchronize', 1: 'Poison Heal', H: 'Inner Focus' },
	leafeon: { 0: 'Leaf Guard', 1: 'Drought', H: 'Chlorophyll' },
	glaceon: { 0: 'Snow Cloak', 1: 'Snow Warning', H: 'Ice Body' },
	espeon: { 0: 'Synchronize', 1: 'Prescience', H: 'Magic Bounce' },
	linoone: { 0: 'Guts', 1: 'Gluttony', H: 'Quick Feet' },
};
const TEACH = {
	...Object.fromEntries(EEVEELUTIONS.map(mon => [mon, 'recover knockoff'])),
	aerodactyl: 'headsmash bravebird',
	banette: 'twilightexit', sableye: 'twilightexit',
};
/** Leavanny "is getting a mega and therefore should lose its stat buffs". The Mega isn't decided yet. */
const OWN_STATS = ['leavanny'];

const rp = () => sim().mod('gen9rp').data;
const base = () => sim().mod('gen9').data;

/** What RP teaches somebody that the games do not. */
const taught = mon => {
	const [ours, theirs] = [rp(), base()].map(data => (data.Learnsets[mon] || {}).learnset || {});
	return Object.keys(ours).filter(move => !theirs[move]);
};

let made = null;
/** In the shape of a ruleset's json. */
function data() {
	if (made) return made;
	const { Pokedex, FormatsData, Learnsets } = rp();
	const plain = base();
	const species = {}, learnsets = {}, own = {}, tiers = {};
	const look = (mon, ...keys) => { for (const key of keys) species[mon] = { ...species[mon], [key]: Pokedex[mon][key] }; };
	for (const mon of KEPT) {
		for (const key of ['baseStats', 'abilities', 'requiredItem', 'changesFrom', 'otherFormes', 'formeOrder']) {
			if (Pokedex[mon][key] !== undefined && Pokedex[mon][key] !== plain.Pokedex[mon][key] && !(key === 'baseStats' && OWN_STATS.includes(mon))) look(mon, key);
		}
	}
	for (const mon of ABILITY) look(mon, 'abilities');
	look('minior', 'otherFormes', 'formeOrder');
	for (const mon in ABILITIES_OF) species[mon] = { ...species[mon], abilities: ABILITIES_OF[mon] };
	for (const mon in MEGAS) own[mon] = [MEGAS[mon][0], { ...Pokedex[mon], ...MEGAS[mon][1] }];

	for (const mon of Object.keys(Learnsets)) {
		if (!plain.Learnsets[mon]) continue;
		const moves = taught(mon).filter(move => SHARED.includes(move) || (KEPT.includes(mon) && move !== 'twilightexit'));
		for (const move of words(TEACH[mon] || '')) if (!moves.includes(move) && !((plain.Learnsets[mon].learnset || {})[move])) moves.push(move);
		if (moves.length) learnsets[mon] = [moves.join(' ')];
	}

	// The games' Pokemon have National Dex's own tiers; who is as in RP, and the Megas National Dex hasn't got yet, RP's.
	const put = (mon, tier) => { (tiers[tier] = tiers[tier] || []).push(mon); };
	for (const mon of Object.keys(plain.Pokedex)) {
		const s = plain.Pokedex[mon];
		if (s.num <= 0 || s.isCosmeticForme || !Pokedex[mon]) continue;
		const there = plain.FormatsData[mon] || {};
		let tier = String(there.natDexTier || there.tier || '').replace(/[()]/g, '');
		const ours = String((FormatsData[mon] || {}).natDexTier || '').replace(/[()]/g, '').replace('UUber', 'Uber');
		const kept = KEPT.includes(mon) && !OWN_STATS.includes(mon);
		if (!tier || tier === 'Illegal' || kept) tier = s.forme === undefined || /Mega/.test(s.forme) || kept ? ours : '';
		if (!tier || /Illegal|Unreleased|CAP|Collab|Touhou/.test(tier)) continue;
		put(mon, tier);
	}
	for (const mon in MEGAS) put(mon, 'OU');
	// From the top down: the builder's list goes by this order.
	const order = require('./ruleset.js').TIERS.filter(tier => tiers[tier]);
	if (order.length !== Object.keys(tiers).length) throw new Error(`V2: a tier it does not know: ${Object.keys(tiers)}`);
	made = { tiers: Object.fromEntries(order.map(tier => [tier, tiers[tier].join(' ')])), own, species, learnsets, moves: {} };
	return made;
}

/** One entry of RP's, by its id, as it is there. */
const from = (table, ids) => Object.fromEntries(ids.map(id => {
	if (!rp()[table][id]) throw new Error(`V2: RP has no ${id}`);
	return [id, rp()[table][id]];
}));

/** Every move of RP's own that somebody here learns (test/partner-v2.test.js says when the list below is out of date). */
function moves() {
	const out = from('Moves', [...SHARED, ...OF_THE_KEPT]);
	out.velvetpress = {
		...out.velvetpress, type: 'Psychic',
		flavor: "The user presses the target with a weight that isn't there. The steadier its mind, the heavier it is.",
	};
	out.twilightexit = {
		...out.twilightexit, priority: -7,
		shortDesc: 'Usually goes last. Sets Trick Room (or ends it), then the user switches out.',
		desc: `${out.twilightexit.desc} Priority -7, like Trick Room.`,
	};
	return out;
}

/** Meteor Storm: five turns of Gravity, as the move has, and Gravity itself takes Meteor Beam's charge turn away (patch). */
const METEOR_STORM = {
	name: 'Meteor Storm', num: -321, rating: 4, flags: {},
	onStart(source) {
		if (this.field.pseudoWeather.gravity) return;
		this.add('-ability', source, 'Meteor Storm');
		this.field.addPseudoWeather('gravity', source);
	},
	shortDesc: 'On switch-in or Mega Evolution, this Pokemon sets Gravity for 5 turns.',
	desc: 'On switch-in or Mega Evolution, this Pokemon sets Gravity for 5 turns, if it is not in effect. In this format Meteor Beam needs no charge turn while Gravity is in effect, whoever uses it.',
};
function abilities() {
	const out = from('Abilities', words('reinvigoratedfleece desertsong ribbonhymn staticneedles deadlyvenom kindledfury prescience'));
	const { onSwitchOut, ...prescience } = out.prescience;
	out.prescience = {
		...prescience, shortDesc: 'Magic Guard + Magic Bounce.',
		desc: "This Pokemon can only be damaged by direct attacks, and it bounces back certain status moves instead of being affected by them.",
	};
	out.meteorstorm = METEOR_STORM;
	return out;
}
const items = () => from('Items', words('flygonitex flygonitey miniorite revealglass'));

/** Laid over the mod's tables once the rest is in them. */
function patch({ Moves, Items, Conditions }) {
	const [ours, theirs] = [rp(), base()];
	for (const move of Object.keys(theirs.Moves)) {
		if (ours.Moves[move] === theirs.Moves[move] || AS_IN_THE_GAMES.includes(move) || move === 'shadowstrike') continue;
		Moves[move] = ours.Moves[move];
	}
	// Frostbite, for Chilling Mist, and Wrap's hold.
	for (const id of ['frb', 'wraphold', 'wraplock']) Conditions[id] = ours.Conditions[id];
	Items.aspearberry = ours.Items.aspearberry;
	Moves.gravity = {
		...Moves.gravity,
		condition: {
			...Moves.gravity.condition,
			// Before a Power Herb is asked, so it is kept.
			onChargeMovePriority: 10,
			onChargeMove(pokemon, target, move) {
				if (move.id !== 'meteorbeam') return;
				this.attrLastMove('[still]');
				this.addMove('-anim', pokemon, move.name, target);
				return false;
			},
		},
		shortDesc: 'For 5 turns, negates all Ground immunities. Meteor Beam needs no charge turn.',
		desc: "For 5 turns, the evasiveness of all active Pokemon is multiplied by 0.6, all of them can be hit by Ground moves and hazards, and moves like Fly can't be used. In this format Meteor Beam needs no charge turn while it is in effect, whoever uses it.",
	};
}

module.exports = {
	SHARED, OF_THE_KEPT, AS_IN_THE_GAMES, KEPT, ABILITY, MEGAS, data, patch, ITEMS: items,
	get ABILITIES() { return abilities(); },
	get MOVES() { return moves(); },
};
