'use strict';
/**
 * Partner: Espionage, 32 Megas (partner.js lays them into the section's dex): the Gigantamax forms as Megas, and
 * Muk's and Weezing's. It has no Pokemon of its own (`megasOnly` in
 * partner.js): in its format the 32 official ones play, with their stone, another item or none.
 *
 * Credit: stats, abilities and the pictures of the Gigantamax forms from what the Dawn / Chromatic server has
 * public, with its owner's OK. The code is ours.
 *
 *   Raging Boxer   Dawn names it on Machamp and does not say what it does. It is Elite Redux's ability: punching
 *                  moves hit twice, the second time with half the damage (its Showdown text; a later version of
 *                  the game has 40%).
 *   The stones     whose names another fan game has already are called after this one ("Machampite Espionage").
 * Left out: Arbok and Eevee, whose Megas are Uranium's and Insurgence's here, and Duraludon, for nothing public
 * says what its ability, Standfast, does. Muk and Weezing have no picture anywhere: theirs are the official ones.
 */

const ABILITIES = {
	ragingboxer: {
		num: -1601,
		name: 'Raging Boxer',
		rating: 4,
		flags: {},
		desc: "This Pokemon's punching moves hit twice. The second hit has its damage halved. Does not affect moves that hit more than once, have more than one target or need a turn to charge.",
		shortDesc: "This Pokemon's punching moves hit twice. The second hit has its damage halved.",
		onPrepareHit(source, target, move) {
			if (!move.flags['punch'] || move.category === 'Status' || move.multihit || move.flags['noparentalbond'] || move.flags['charge'] || move.flags['futuremove'] || move.spreadHit || move.isZ || move.isMax) return;
			move.multihit = 2;
			move.multihitType = 'ragingboxer';
		},
		onModifyDamage(damage, source, target, move) {
			if (move.multihitType === 'ragingboxer' && move.hit > 1) return this.chainModify(0.5);
		},
	},
};

const STONES = {
	alcremite: { num: 4637, name: 'Alcremite', of: 'Alcremie', icon: 'audinite' },
	appletuniteespionage: { num: 4638, name: 'Appletunite Espionage', of: 'Appletun', icon: 'sceptilite' },
	blastoisinitey: { num: 4639, name: 'Blastoisinite Y', of: 'Blastoise', into: 'Blastoise-Mega-Y', icon: 'blastoisinite' },
	butterfrenite: { num: 4640, name: 'Butterfrenite', of: 'Butterfree', icon: 'beedrillite' },
	centiskorchiteespionage: { num: 4641, name: 'Centiskorchite Espionage', of: 'Centiskorch', icon: 'blazikenite' },
	charizarditez: { num: 4642, name: 'Charizardite Z', of: 'Charizard', into: 'Charizard-Mega-Z', icon: 'charizarditex' },
	cinderacite: { num: 4643, name: 'Cinderacite', of: 'Cinderace', icon: 'blazikenite' },
	coalossaliteespionage: { num: 4644, name: 'Coalossalite Espionage', of: 'Coalossal', icon: 'cameruptite' },
	copperajite: { num: 4645, name: 'Copperajite', of: 'Copperajah', icon: 'steelixite' },
	corviknightiteespionage: { num: 4646, name: 'Corviknightite Espionage', of: 'Corviknight', icon: 'pidgeotite' },
	drednawiteespionage: { num: 4647, name: 'Drednawite Espionage', of: 'Drednaw', icon: 'swampertite' },
	flapplite: { num: 4648, name: 'Flapplite', of: 'Flapple', icon: 'sceptilite' },
	garbodoriteespionage: { num: 4649, name: 'Garbodorite Espionage', of: 'Garbodor', icon: 'venusaurite' },
	gengaritey: { num: 4650, name: 'Gengarite Y', of: 'Gengar', into: 'Gengar-Mega-Y', icon: 'gengarite' },
	grimmsnarliteespionage: { num: 4651, name: 'Grimmsnarlite Espionage', of: 'Grimmsnarl', icon: 'houndoominite' },
	hatterenite: { num: 4652, name: 'Hatterenite', of: 'Hatterene', icon: 'medichamite' },
	inteleoniteespionage: { num: 4653, name: 'Inteleonite Espionage', of: 'Inteleon', icon: 'swampertite' },
	kingleriteespionage: { num: 4654, name: 'Kinglerite Espionage', of: 'Kingler', icon: 'charizarditey' },
	laprasiteespionage: { num: 4655, name: 'Laprasite Espionage', of: 'Lapras', icon: 'blastoisinite' },
	machampiteespionage: { num: 4656, name: 'Machampite Espionage', of: 'Machamp', icon: 'galladite' },
	melmetite: { num: 4657, name: 'Melmetite', of: 'Melmetal', icon: 'aggronite' },
	meowthiteespionage: { num: 4658, name: 'Meowthite Espionage', of: 'Meowth', icon: 'lopunnite' },
	mukite: { num: 4659, name: 'Mukite', of: 'Muk', icon: 'banettite' },
	orbeetlite: { num: 4660, name: 'Orbeetlite', of: 'Orbeetle', icon: 'medichamite' },
	pikachite: { num: 4661, name: 'Pikachite', of: 'Pikachu', icon: 'manectite' },
	rillaboomiteespionage: { num: 4662, name: 'Rillaboomite Espionage', of: 'Rillaboom', icon: 'sceptilite' },
	sandacondite: { num: 4663, name: 'Sandacondite', of: 'Sandaconda', icon: 'tyranitarite' },
	toxtricitite: { num: 4664, name: 'Toxtricitite', of: 'Toxtricity', icon: 'manectite' },
	urshifites: { num: 4665, name: 'Urshifite S', of: 'Urshifu', icon: 'galladite' },
	urshifiter: { num: 4666, name: 'Urshifite R', of: 'Urshifu-Rapid-Strike', icon: 'galladite' },
	venusauritey: { num: 4667, name: 'Venusaurite Y', of: 'Venusaur', into: 'Venusaur-Mega-Y', icon: 'venusaurite' },
	weezingite: { num: 4668, name: 'Weezingite', of: 'Weezing', icon: 'banettite' },
};

module.exports = { ABILITIES, STONES };
