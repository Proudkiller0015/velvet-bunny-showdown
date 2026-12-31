'use strict';
/**
 * Let this server's own rules into Showdex.
 *
 *   node scripts/patch-showdex.js
 *
 * Showdex is one sealed file with its calculator inside. There is no way in from outside, so the file is
 * edited, which is fine: we serve it ourselves and rebuild it deliberately (see client/showdex/README.md).
 *
 * Three places let us in. Where it calculates a matchup it asks window.VelvetShowdex instead
 * (client/js/velvet-showdex.js), which hands an official format's straight back to it. Where it asks for the
 * Pokemon of a format it gets those of a game's own OU. And the hook its
 * panels are drawn by takes part in being drawn again, for when our files arrive after the first numbers.
 * A fourth mends what today's Showdown data broke in this version: the sets of generations with Megas.
 *
 * Until December 2026 this put RP's tables into the calculator's own. They are taken out here: they knew no
 * effects, and they gave the official formats RP's stats.
 *
 * Safe to run twice, and every place is asserted: if a new Showdex has another shape, this fails here rather
 * than leaving a calculator that has quietly stopped knowing our server.
 */

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'client', 'showdex', 'main.js');
const MARK = '/*velvet*/';

let source = fs.readFileSync(FILE, 'utf8');

const before = source.length;
source = source.replace(/\/\*velvet-calc\*\/try\{var D=window\.__VELVET_CALC_DATA;[\s\S]*?\}catch\(_e\)\{\}/g, '');
// (And a type of RP's that was put into its type chart by hand.)
source = source.replace(/\(function\(c\)\{for\(var x=0;x<c\.length;x\+\+\)\{.{0,200}?b\.Bird=1;try\{t\.Bird=b\}catch\(q\)\{\}\}\}\)\(e\.TYPE_CHART\);/, '');
if (source.length !== before) console.log(`  took the old tables out (${before - source.length} characters)`);

// A format's generation, from the "gen9" its id starts with: "[Digimon] Digimon Showdown Singles" has none.
if (!source.includes('VelvetShowdex.genOf')) {
	const found = [...source.matchAll(/(if\(!\w+\.test\((\w)\)\)return )(\w)(;var \w=parseInt\(\2\.match\()/g)];
	if (found.length !== 1) throw new Error(`the generation of a format: expected one place, found ${found.length}`);
	const [all, start, format, none, end] = found[0];
	source = source.replace(all, () => `${start}window.VelvetShowdex&&window.VelvetShowdex.genOf(${format})||${none}${end}`);
	console.log('  the generation of a format: done');
}

// Its key shortcuts belong to its panel. While anything else had the focus it cancelled every key of the whole
// page - Ctrl+C, Ctrl+F, F5, Page Down - instead of leaving them alone (owner, 31 Dec 2026).
{
	const eaten = 'return void N7(r)}r.target?.isContentEditable';
	const left = 'return}r.target?.isContentEditable';
	if (!source.includes(left)) {
		if (source.split(eaten).length !== 2) throw new Error('the keys outside the panel: not found, or more than once');
		source = source.replace(eaten, () => left);
		console.log('  the keys outside the panel: done');
	}
}
// And its number fields (EVs, HP) took Up and Down whether or not one was being edited.
if (!source.includes('{enabled:!v&&E,enableOnFormTags:E?')) {
	const place = '{enabled:!v,enableOnFormTags:E?["INPUT"]:void 0}';
	if (source.split(place).length !== 2) throw new Error('the keys of a number field: not found, or more than once');
	source = source.replace(place, () => place.replace('!v,', '!v&&E,'));
	console.log('  the keys of a number field: done');
}

// The PP a move may have lost where nobody says who has Pressure (to the third generation: from 1 to 2). Showdex keeps
// the battle's own list of the two and freezes it, and the battle stops at the next use of the move.
if (!source.includes('Array.isArray(i)?i.slice():i||0')) {
	const place = 't.replace("*","")),i||0]';
	if (source.split(place).length !== 2) throw new Error('the PP of a move: not found, or more than once');
	source = source.replace(place, () => place.replace('i||0', 'Array.isArray(i)?i.slice():i||0'));
	console.log('  the PP of a move: done');
}

// Digimon Showdown Singles draws its teams as a Random Battle does, and is not called one: 85 EVs and no nature are guessed.
if (!source.includes('VelvetShowdex.drawn')) {
	const DRAWN = 'window.VelvetShowdex&&window.VelvetShowdex.drawn(';
	for (const [what, place, instead] of [
		['the EVs of a drawn team', '"string"==typeof e&&e.includes("random")?"-randoms":""', `"string"==typeof e&&(e.includes("random")||${DRAWN}e))?"-randoms":""`],
		['its nature', 'nature=e.legacy?"Hardy":"Adamant"', `nature=e.legacy||${DRAWN}e.format)?"Hardy":"Adamant"`],
	]) {
		if (source.split(place).length !== 2) throw new Error(`${what}: not found, or more than once`);
		source = source.replace(place, () => instead);
		console.log(`  ${what}: done`);
	}
}

// The sets it guesses with: in RP, those of the Pokemon RP changed come before Smogon's, and it waits for them.
if (!source.includes('VelvetShowdex.setsFor')) {
	for (const [what, place, instead] of [
		['the sets of a format', '$=Mv(),y="number"==typeof h&&h>0?{days:h}:null,', '$=Mv(),y="number"==typeof h&&h>0?{days:h}:null,VS=n.useState(0),VL=window.VelvetShowdex&&window.VelvetShowdex.setsFor?window.VelvetShowdex.setsFor(t,VS[1]):[],'],
		['their place', 'var n=z$((w||[]).filter(function(n){return nf(x,n)}))', 'var n=z$(VL||[]).concat(z$((w||[]).filter(function(n){return nf(x,n)})))'],
		['when they change', '},[F,I,_,x,f,s,v,H,S,P,w]),X=', '},[F,I,_,x,f,s,v,H,S,P,w,VL]),X='],
		['waiting for them', 'on=S&&C&&P&&O&&E||!rn&&!tn;', 'on=!!VL&&(S&&C&&P&&O&&E||!rn&&!tn);'],
	]) {
		if (source.split(place).length !== 2) throw new Error(`${what}: not found, or more than once`);
		source = source.replace(place, () => instead);
		console.log(`  ${what}: done`);
	}
}

if (source.includes(MARK)) {
	console.log('already patched; nothing else to do');
} else {
	const once = (what, pattern, instead) => {
		const found = [...source.matchAll(new RegExp(pattern, 'g'))];
		if (found.length !== 1) throw new Error(`${what}: expected one place, found ${found.length} - Showdex has changed shape and this patch needs a new look`);
		source = source.replace(pattern, instead);
		console.log(`  ${what}: done`);
	};

	// calcSmogonMatchup(state, playerMove, options): its variables, by what they are read from.
	const at = source.indexOf('"@showdex/utils/calc/calcSmogonMatchup()"');
	if (at < 0) throw new Error('there is no calcSmogonMatchup() any more');
	const body = source.slice(at, source.indexOf('.calculate)(', at) + 200);
	const name = (what, pattern) => {
		const found = pattern.exec(body);
		if (!found) throw new Error(`calcSmogonMatchup(): cannot tell which variable is ${what}`);
		return found[1];
	};
	const matchup = name('the function', /\},(\w+)=function\(\w,\w,\w\)\{var \w,\w,\w,\w,\w,\w,\w=\w\|\|\{\},\w=\w\.playerKey/);
	const [, state, move] = new RegExp(`,${matchup}=function\\((\\w),(\\w),\\w\\)`).exec(body);
	const pokemon = name('the Pokemon', /,(\w)=null==\w\|\|null===\(\w=\w\.pokemon\)\|\|void 0===\w\?void 0:\w\[\w\],\w=null==\w\?void 0:\w\[\w\|\|/);
	const player = name('its player', new RegExp(`,${pokemon}=null==(\\w)\\|\\|`));
	const [, foe, opponent] = /,(\w)=null==(\w)\|\|null===\(\w=\w\.pokemon\)\|\|void 0===\w\?void 0:\w\[\w\],\w=\(Array\.isArray/.exec(body) || [];
	if (!foe) throw new Error('calcSmogonMatchup(): cannot tell who the opponent is');

	once('the calculation', /\(0,(\w+)\.calculate\)\((\w,\w\.attacker,\w\.defender,\w\.move,\w,\w)\)/, (all, calc, args) =>
		`${MARK}(window.VelvetShowdex?window.VelvetShowdex.calculate(${calc},[${args}],{state:${state},move:${move},player:${player},opponent:${opponent},pokemon:${pokemon},foe:${foe}}):${all})`);

	// getDexForFormat(format): a game's own OU has a dex of its own.
	once('the dex of a format', /if\("number"==typeof (\w)\)return \1>0\?Dex\.forGen\(\1\):Dex;var (\w)=(\w+)\(\1\);(?=if\(\2\.includes\("letsgo"\)\))/, (all, format, id) =>
		`${all}var V=window.VelvetShowdex&&window.VelvetShowdex.dexOf(${id});if(V)return V;`);

	// A set with a Mega Stone is the Mega's. The stone was one name once and is { Charizard: "Charizard-Mega-X" }
	// now, which stopped every set of a generation with Megas from arriving.
	once('the stone of a set', /(,(\w)=null===\((\w)=\w\.items\.get\((\w)\.item\)\)\|\|void 0===\3\?void 0:\3\.megaStone;)(?=\2&&\4\.speciesForme!==\2&&)/, (all, start, stone, item, set) =>
		`${start}${stone}=${stone}&&"object"==typeof ${stone}?${stone}[${set}.speciesForme]||(Object.values(${stone}).includes(${set}.speciesForme)?${set}.speciesForme:""):${stone};`);

	// useSmogonMatchup(): `var wd=function(e,r){var t=vv();return n.useCallback(function(n){return ld(e,n,...)},[r,t,e])}`
	once('drawing again', new RegExp(`(=function\\(\\w,\\w\\)\\{var \\w=\\w+\\(\\))(;return (\\w)\\.useCallback\\(function\\(\\w\\)\\{return ${matchup}\\(.{0,900}?\\)\\},\\[\\w,\\w,\\w)\\]\\)\\}`), (all, start, middle, react) =>
		`${start},V=${react}.useState(0);window.VelvetShowdex&&window.VelvetShowdex.watch(V[1],${matchup})${middle},V[0]])}`);
}

fs.writeFileSync(FILE, source);
console.log(`wrote ${FILE}`);
