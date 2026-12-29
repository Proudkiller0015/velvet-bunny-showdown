'use strict';
/**
 * The partner Pokemon for the client: writes client/partner/ (one file for each fan game, and one for its
 * learnsets) and client/js/velvet-partner-data.js, which names them.
 *
 *   npm run setup && node scripts/build-partner.js
 *
 * Run it after every change to data/velvet/partner*.js or .json. Read by
 * client/js/velvet-partner.js. Everything comes from the gen9partner mod's own dex (so setup first),
 * and foreign.json from the rules: what the builder's National Dex list holds because RP put it there, and
 * the Partner section refuses.
 */

const fs = require('fs');
const path = require('path');
const { Dex, TeamValidator } = require('pokemon-showdown');

const ROOT = path.join(__dirname, '..');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const dex = Dex.mod(partner.MOD.id);
const rp = Dex.mod('gen9rp');

/** Where each character of an id sits in the display name (see offsetsFor in velvet-data.js). */
function offsetsFor(name) {
	let offset = 0;
	let out = '';
	for (const c of name) if (/[a-z0-9]/i.test(c)) out += Math.min(offset, 9); else offset++;
	return out;
}
const pick = (from, keys) => Object.fromEntries(keys.filter(k => from[k] !== undefined && from[k] !== '' && from[k] !== null).map(k => [k, from[k]]));

const species = {};
const learnsets = {};
const ownMoves = new Set(partner.MOVE_IDS);
for (const id of [...partner.SPECIES, ...partner.FORMES]) {
	const s = dex.species.get(id);
	species[id] = {
		...pick(s, ['num', 'name', 'baseSpecies', 'forme', 'types', 'gender', 'baseStats', 'abilities', 'heightm', 'weightkg', 'color', 'eggGroups',
			'prevo', 'evoType', 'evoCondition', 'evoItem', 'evoMove', 'evoLevel', 'requiredItem', 'battleOnly', 'changesFrom']),
		game: s.game, tier: s.tier, gen: 9,
	};
	if (s.evos.length) species[id].evos = s.evos;
	if (!s.battleOnly && s.changesFrom === s.baseSpecies) delete species[id].changesFrom;
	const own = !s.battleOnly && dex.species.getLearnsetData(id).learnset;
	if (!own) continue; // it learns what the official Pokemon does
	// The builder's letters: '9' is what National Dex asks for, 'a' the region-born mark, 'e' an egg move.
	const learnset = own;
	const order = Object.keys(learnset).sort((a, b) => ownMoves.has(b) - ownMoves.has(a) || (a < b ? -1 : 1));
	learnsets[id] = Object.fromEntries(order.map(m => [m, learnset[m].some(from => from.startsWith('9E')) ? '9ae' : '9a']));
}
const moves = Object.fromEntries(partner.MOVE_IDS.map(id => [id, pick(dex.moves.get(id), ['num', 'accuracy', 'basePower', 'category', 'name', 'pp', 'priority', 'flags',
	'secondary', 'drain', 'recoil', 'multihit', 'critRatio', 'target', 'type', 'desc', 'shortDesc', 'zMove', 'gen'])]));
const abilities = Object.fromEntries(partner.ABILITY_IDS.map(id => [id, pick(dex.abilities.get(id), ['num', 'name', 'desc', 'shortDesc', 'rating', 'flags', 'gen'])]));
const items = Object.fromEntries(partner.ITEM_IDS.map(id => [id, pick(dex.items.get(id), ['num', 'name', 'spritenum', 'megaStone', 'itemUser', 'desc', 'shortDesc', 'gen'])]));

// Each game's format, and what is only another game's there: its moves and abilities are those its Pokemon have.
const games = {};
const formats = { [partner.formatId()]: '', [partner.FIELDS_FORMAT]: '' };
for (const game of Object.keys(partner.GAMES)) {
	const members = Object.keys(species).filter(id => species[id].game === game);
	const learned = new Set(members.flatMap(id => Object.keys(learnsets[id] || {})));
	const had = new Set(members.flatMap(id => Object.values(species[id].abilities).map(Dex.toID)));
	formats[partner.formatId(game)] = game;
	games[game] = {
		...partner.GAMES[game],
		// (One that only an item brings says which game's it is.)
		move: partner.MOVE_IDS.filter(id => learned.has(id) || dex.moves.get(id).game === game),
		ability: partner.ABILITY_IDS.filter(id => had.has(id)),
		item: partner.ITEM_IDS.filter(id => partner.has(game, dex.items.get(id))),
	};
	const types = new Set([...members.flatMap(id => species[id].types), ...games[game].move.map(id => moves[id].type)]);
	// The official Pokemon a game of Megas alone takes: those its list shows, and all of them with their other formes.
	if (partner.GAMES[game].megasOnly) {
		games[game].bases = Object.keys(partner.stonesOf(game));
		games[game].takes = dex.species.all().filter(s => s.num > 0 && !s.isMega && partner.playsIn(game, s, dex)).map(s => s.id);
	}
	const own = Object.keys(partner.TYPES).filter(name => types.has(name)).map(Dex.toID);
	if (own.length) games[game].type = own;
}

// Typing finds them: a row for every name, and one for every later word of it ("aevian", "veil").
const search = [];
const aliases = [];
const shown = new Set([...partner.SPECIES, ...partner.MEGAS]);
for (const [type, table] of [['pokemon', species], ['move', moves], ['ability', abilities], ['item', items]]) {
	for (const [id, row] of Object.entries(table)) {
		if (type === 'pokemon' && !shown.has(id)) continue;
		search.push([id, type, offsetsFor(row.name)]);
		// "MetalGreymon" is found by "greymon" too.
		const words = row.name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
		let at = 0;
		words.forEach((word, i) => {
			if (i) aliases.push([id.slice(at), type, id, at]);
			at += word.length;
		});
	}
}

// The pictures: 96x96, or bigger, drawn at 96 across and smoothed.
const pictures = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'partner', 'pictures.json'), 'utf8'));
const picture = (file, [w, h]) => {
	if (w === 96 && h === 96) return [file, 96, 96];
	const scale = Math.max(96 / w, 96 / h);
	return [file, Math.round(w * scale), Math.round(h * scale), 1];
};
const art = Object.fromEntries(Object.entries(pictures).map(([key, [front, back, more]]) => [key, [picture(`${key}.png`, front), picture(`${key}-back.png`, back), ...(more ? [more] : [])]]));
for (const id of Object.keys(species)) if (!art[id]) throw new Error(`no pictures for ${id}`);

// What the builder's lists hold that this format refuses.
const validator = TeamValidator.get(partner.formatId());
const foreign = { pokemon: [], item: [], move: [], ability: [] };
for (const s of rp.species.all()) {
	const mine = dex.species.get(s.id);
	if (!mine.exists || mine.natDexTier === 'Illegal' || mine.natDexTier === 'Unreleased') foreign.pokemon.push(s.id);
}
for (const item of rp.items.all()) {
	const problems = validator.validateSet({ name: '', species: 'Pikachu', ability: 'Static', item: item.name, moves: ['protect'], nature: 'Hardy', level: 100, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }, {});
	if ((problems || []).some(p => /does not exist|is banned/.test(p) && p.includes(item.name))) foreign.item.push(item.id);
}
for (const [key, table] of [['move', 'moves'], ['ability', 'abilities']]) for (const x of rp[table].all()) if (!dex[table].get(x.id).exists) foreign[key].push(x.id);


// What the client says and shows beyond names and descriptions.
const TEXT = {
	arenitewall: { start: '  A wall of sand rose around {TEAM}!', end: "  {TEAM}'s wall of sand crumbled!" },
	fallout: {
		weatherName: 'Fallout', start: '  Nuclear fallout came down!', end: '  The nuclear fallout cleared.',
		upkeep: '  (The nuclear fallout goes on.)', damage: '  {POKEMON} is hurt by the nuclear fallout!',
	},
	thunderstorm: {
		weatherName: 'Thunderstorm', start: '  A thunderstorm broke out!', end: '  The thunderstorm passed.',
		upkeep: '  (The thunderstorm is raging.)', damage: '  {POKEMON} is struck by lightning!',
	},
	stickyterrain: {
		start: '  The battlefield got sticky!', end: '  The stickiness disappeared from the battlefield!',
		activate: '  {POKEMON} is protected by the Sticky Terrain!',
	},
	premonition: { activate: '  {POKEMON} was hit again by an attack foreseen!' },
	trickster: { activate: '  {POKEMON} extends {MOVE} by 2 turns!' },
	slipperypeel: { activate: '  {POKEMON} left its peel underfoot!' },
	zealousdance: { start: '  {POKEMON} is fired up by its dance!' },
	overwrite: { typeChange: "  {POKEMON} overwrote its type: it is now the {TYPE} type!" },
	acidrain: {
		weatherName: 'Acid Rain', start: '  Acid rain began to fall!', end: '  The acid rain stopped.',
		upkeep: '  (The acid rain keeps falling.)', damage: '  {POKEMON} is hurt by the acid rain!',
	},
	dragonendurance: { start: '  A dragon shield protects {TEAM}!', end: "  {TEAM}'s Dragon Endurance wore off!" },
	magicwall: { start: '  A magic wall protects {TEAM}!', end: "  {TEAM}'s Magic Wall wore off!" },
	soundbarrier: { start: '  A sound barrier protects {TEAM}!', end: "  {TEAM}'s Sound Barrier wore off!" },
	hawthorns: { start: '  Hawthorns grew around {TEAM}!', heal: '  {POKEMON} was refreshed by the hawthorns!' },
	velvetscales: {
		start: '  Velvet scales were scattered around {TEAM}!', end: '  The velvet scales disappeared from around {TEAM}!',
		activate: '  {POKEMON} was weakened by the velvet scales!',
	},
	scorchedashes: {
		start: '  Scorched ashes covered the ground around {TEAM}!', end: '  The scorched ashes disappeared from around {TEAM}!',
		activate: '  {POKEMON} was weakened by the scorched ashes!',
	},
	benevolence: { start: "  {POKEMON}'s healing moves are strengthened!", end: "  {POKEMON}'s Benevolence wore off!" },
	cheering: { activate: '  {SOURCE} is cheering for {POKEMON}!' },
	...Object.fromEntries(['junglespirit', 'voicetuning', 'dragonarmor'].map(id => [id, { activate: '  {POKEMON} reached its Astro Form!' }])),
	eclipse: {
		weatherName: 'Eclipse', start: '  An eclipse darkened the sky!', end: '  The eclipse passed.',
		upkeep: '  (The eclipse blackens the sky.)', damage: '  {POKEMON} is locked in a nightmare!',
	},
	toxifume: { prepare: '  {POKEMON} is thickening its fumes!' },
	wickedlash: { prepare: '  {POKEMON} drew back its lash!' },
	resuscitation: { activate: '  {POKEMON} came back in its Zombie Form!' },
	newmoon: {
		weatherName: 'New Moon', start: '  The sky darkened: there is a new moon!', end: '  The new moon passed!',
		upkeep: '  (The sky is pitch-black.)', longer: true, // with a Dark Rock
	},
	jetstream: { start: '  A stream of air carries {TEAM}!', end: "  {TEAM}'s Jet Stream died down!" },
	permafrost: { start: '  Frost covers the ground around {TEAM}!', end: '  The Permafrost around {TEAM} melted away!' },
	livewire: { start: '  A live wire lies around {TEAM}!', end: '  The Livewire around {TEAM} is gone!' },
	spiritaway: { prepare: '  {POKEMON} spirited {TARGET} away!', end: '  {POKEMON} was brought back!' },
	regurgitation: { activate: '  The Pok\u00e9mon in its mouth attacks too!' },
	proteanmaxima: { activate: '  {POKEMON} changes form for its move!' },
	volcanicterrain: {
		start: '  A nearby volcano erupted!', end: '  The lava on the battlefield cooled off.', damage: '  {POKEMON} is hurt by the volcanic ground!',
	},
	saharashroud: { start: '  A shroud of sand rose around {TEAM}!', end: "  {TEAM}'s Sahara Shroud blew away!", activate: '  The shroud of sand protects {POKEMON}!' },
	gumspray: { start: '  {POKEMON} is stuck in gum!' },
	crimsonsap: { start: '  The crimson sap slows {POKEMON} down!' },
	magnetpulse: { start: "  {POKEMON} can't use Electric-type moves!", end: '  The Magnet Pulse on {POKEMON} wore off.' },
	fortify: { start: '  {POKEMON} can no longer escape because it used Fortify!' },
	swarmblind: { start: '  {POKEMON} draws the Bug types!' },
	cureall: { activate: "  {POKEMON} leaves its party its healing!" },
	elastic: { activate: "  {POKEMON} got its PP back!" },
	relentless: { activate: "  {POKEMON} does not have to rest!" },
	deepbreath: { activate: '  {POKEMON} takes a deep breath!' },
	frontloadassault: { activate: '  {POKEMON} goes all in!' },
	lightprojection: { activate: "  {POKEMON}'s projection was broken!" },
	bagofcaltrops: { activate: '  Caltrops fell out of its bag!' },
	...Object.fromEntries(partner.ITEM_IDS.filter(id => id.endsWith('crest')).map(id => [id, { activate: "  {POKEMON}'s Crest lit up!" }])),
};
// The official move each of theirs is animated as.
const LIKE = {
	irritation: 'bugbuzz', poisonsweep: 'poisonjab', slashandburn: 'leafblade', stackingshot: 'machpunch', magmadrift: 'lavaplume',
	arenitewall: 'shoreup', quicksilverspear: 'smartstrike', deluge: 'liquidation', wakeupshock: 'thunderpunch',
	mudbarrage: 'mudshot', hexingslash: 'shadowclaw', mirrorbeam: 'flashcannon', etherealtempest: 'hurricane',
	vileassault: 'gunkshot', injection: 'gigadrain', radiantclaw: 'playrough', solarflare: 'flareblitz',
	hoarfrostmoon: 'moonblast', cauterize: 'mysticalfire',
	// Infinity's.
	thornwhip: 'powerwhip', dryneedles: 'pinmissile', barbedtackle: 'poisonjab', cactussmash: 'woodhammer',
	nostrilflare: 'ember', nailflick: 'slash', dracoblitz: 'dragonrush', cinderbreath: 'incinerate', foggystrike: 'aquajet',
	nimbusfist: 'machpunch', typhoon: 'hurricane', flashflood: 'watergun', focusedram: 'zenheadbutt', thunderslash: 'spark',
	searingslashinfinity: 'blazekick', venomswipe: 'poisontail', faengrush: 'crunch', ambush: 'suckerpunch',
	groomguard: 'cottonguard', tartantrum: 'stoneedge', vanish: 'doubleteam', eevoboost: 'extremeevoboost',
	bonesweep: 'bonemerang', brainfreezeinfinity: 'psychic', pressurize: 'irondefense', decapattack: 'headsmash',
	kablow: 'explosion', cosmicray: 'photongeyser', dejavu: 'futuresight', brainstorm: 'psyshock', astralshot: 'swift',
	cometshower: 'dracometeor', bigbang: 'explosion', hm04: 'gigaimpact', hm05: 'hyperbeam', tm53: 'triattack',
	pepperbreath: 'ember', boombubble: 'bubble', airslam: 'aerialace', heavensknuckle: 'dazzlinggleam', poisonbubbles: 'acid',
	fincutter: 'aquacutter', evilwing: 'wingattack', devilsdeed: 'swordsdance', pagefault: 'outrage', cablecrusher: 'wrap',
	bugblaster: 'sludgebomb', virusskater: 'poisonjab', webwrecker: 'darkpulse', blueblaster: 'icywind', concertcrush: 'snarl',
	darknetwork: 'sludgewave', novablast: 'fireblast', iceslash: 'icepunch', lionsword: 'sacredsword', deathnail: 'shadowclaw',
	darkshot: 'shadowball', mugencannon: 'flashcannon', beamshield: 'spikyshield', excalibur: 'sacredsword',
	hornbuster: 'megahorn', iceblast: 'iciclespear', nuclearpunch: 'meteormash', icewolfclaw: 'iceshard', garurukick: 'uturn',
	gigadestroyer: 'pyroball', hyperstinkshot: 'gunkshot', yuckytongue: 'lick', doublescissorclaw: 'xscissor',
	omniblast: 'thunder', terraforce: 'eruption', supremecannon: 'blizzard', transcendentsword: 'sunsteelstrike',
	infinityarrow: 'thunderbolt', nailcrusher: 'metalclaw', dinokick: 'highjumpkick', compostbomber: 'sludgebomb',
	necromagic: 'drainingkiss', anvilsmash: 'earthquake', vulcanshammer: 'gigatonhammer',
	// Uranium.
	atomicpunch: 'plasmafists', expunge: 'gunkshot', fallout: 'poisongas', fissionburst: 'explosion', gammaray: 'signalbeam', halflife: 'naturesmadness',
	nuclearslash: 'nightslash', nuclearwaste: 'toxic', nuclearwind: 'hurricane', protonbeam: 'hyperbeam', quantumleap: 'phantomforce', radioacid: 'acidspray',
	causticbreath: 'dragonpulse', coralbreak: 'muddywater', drainlife: 'leechlife', flameimpact: 'firepunch', gemstoneglimmer: 'powergem', getlucky: 'psyshock',
	goldenfist: 'forcepalm', infernalblade: 'bitterblade', instantcrush: 'extrasensory', laserpulse: 'triattack', metalcruncher: 'behemothbash', metalwhip: 'irontail',
	skyfall: 'aeroblast', stickyterrain: 'psychicterrain', subduction: 'earthquake', suddenstrike: 'suckerpunch', thunderstorm: 'raindance',
	// Insurgence.
	achillesheel: 'lowkick', newmoon: 'darkvoid', darkmatter: 'hyperspacefury', lunarcannon: 'darkpulse', dracojet: 'dragonrush', dragonify: 'dragondance',
	medusaray: 'powergem', jetstream: 'tailwind', drakonvoice: 'clangingscales', ancientroar: 'hypervoice', wildfire: 'willowisp', corrode: 'sludgebomb',
	permafrost: 'haze', livewire: 'electricterrain', crystalrush: 'smartstrike', wormhole: 'psychocut', nanorepair: 'recover', spiritaway: 'skydrop',
	morph: 'transform', retrograde: 'psychup',
	// Project Untamed's.
	slimeshot: 'mudbomb', excite: 'workup', zealousdance: 'fierydance', scouringwinds: 'hurricane', psysonic: 'psychicnoise',
	psycrush: 'psyshock', sweettooth: 'bite', scatterdust: 'powdersnow', bitingcold: 'icywind', joltkick: 'thunderouskick',
	forcewave: 'vacuumwave', haunt: 'spiritshackle', chillingwail: 'hypervoice', venomstrike: 'poisonfang', mysticblade: 'sacredsword',
	forgebreath: 'flashcannon', geodeburst: 'powergem', frostkick: 'tripleaxel', pepperspray: 'incinerate', impactevent: 'explosion',
	subzerochill: 'haze', crimsonsurge: 'muddywater', titanswrath: 'hyperbeam', sirensong: 'sparklingaria', rebalancing: 'powersplit',
	frigidmaw: 'icefang', manadrain: 'dragonpulse', steamburst: 'steameruption', quesoblast: 'pinmissile',
	// Vega's.
	angryswarm: 'bugbuzz', aquabolt: 'waterpulse', bugnoise: 'bugbuzz', burrow: 'dig', corner: 'throatchop', crashimpact: 'gigaimpact',
	cursedwrath: 'hex', darkcutter: 'aircutter', darkhand: 'honeclaws', darkresolve: 'darkpulse', darkroar: 'snarl',
	dazzlepowder: 'sleeppowder', deepyawn: 'yawn', delugevega: 'hydropump', devastate: 'throatchop', diamondblast: 'powergem',
	dizzywhirl: 'teeterdance', doubleshot: 'doublekick', doublespin: 'rapidspin', dragonbeat: 'dragonpulse', energize: 'charge',
	frostbitevega: 'freezedry', geoimpact: 'flashcannon', gigaspark: 'wildcharge', glidevega: 'aerialace', grandboulder: 'rockslide',
	gravitywave: 'psychic', guardianleaf: 'leafblade', hypnopulse: 'psybeam', iceboltwave: 'dragonpulse', iciclepunch: 'icepunch',
	icykiss: 'icepunch', latentpower: 'psychic', lifedrain: 'gigadrain', machbolt: 'thundershock', magmaring: 'firespin',
	magnetforce: 'flashcannon', magnumpunch: 'focuspunch', megashock: 'discharge', metalblast: 'heavyslam', metalpincer: 'metalclaw',
	novainferno: 'dracometeor', paleobreath: 'ancientpower', poisonleaf: 'poisonjab', possess: 'shadowball', psyburn: 'psychic',
	psychopunch: 'zenheadbutt', psygatling: 'psyshock', ragingflame: 'flareblitz', raid: 'megahorn', rapidgrowth: 'energyball',
	razeearth: 'earthpower', rocktumble: 'rollout', sandblastvega: 'mudshot', shadowclamp: 'shadowclaw', sharpshoot: 'nightslash',
	shinebomb: 'electroball', smogscreen: 'smog', sonicsand: 'mudshot', soulbreak: 'nightshade', spintail: 'tailslap',
	stardust: 'swift', starfreeze: 'iciclecrash', tonedeaf: 'hypervoice', toxinspray: 'sludgewave', vengeance: 'payback',
	wavesplash: 'liquidation', wildgrowth: 'powerwhip',
	// Misc.
	curseoftheovergrownshrine: 'frenzyplant', greendonstrike: 'uturn', shuttleloop: 'behemothblade', yellogreblast: 'thunderbolt',
	// Xenoverse.
	acidrain: 'raindance', astrallance: 'flashcannon', babble: 'echoedvoice', benevolence: 'healpulse', bluenote: 'sing', boomburstx: 'boomburst',
	cheering: 'helpinghand', creamwhip: 'icepunch', darkeningbolt: 'darkpulse', discofever: 'supersonic', dragonendurance: 'reflect', dragonpledge: 'dragonpulse',
	electroswing: 'thunderwave', fairypledge: 'dazzlinggleam', feralclutch: 'playrough', firekunai: 'flamecharge', flavortest: 'drainingkiss', hawthorns: 'aromatherapy',
	hiss: 'screech', hotchilipepper: 'bulletseed', hypervoicex: 'hypervoice', jetstrike: 'machpunch', magicwall: 'lightscreen', noiseburst: 'boomburst',
	papercut: 'cut', perfectglare: 'glare', primalscream: 'snarl', revup: 'spark', scorchedashes: 'willowisp', soundbarrier: 'safeguard', soundpledge: 'hypervoice',
	starburst: 'photongeyser', stingfreeze: 'icefang', subwoofer: 'bodypress', sugarrush: 'playrough', thunderstruck: 'volttackle', tidaldragoon: 'dragonpulse',
	velvetscales: 'spikes', voidstar: 'gigadrain', wilddance: 'thrash', xtransform: 'transform',
	// Radical Red.
	darkhole: 'darkvoid', dracobarrage: 'dracometeor',
	// Blazing Emerald.
	abyssallure: 'hex', blackout: 'shadowforce', boltblitz: 'wildcharge', bramblebash: 'hammerarm', carbonize: 'flashcannon', cataclysm: 'darkpulse', cheapshot: 'suckerpunch',
	cloudburst: 'hurricane', cookiecut: 'playrough', crystalize: 'icebeam', darkbargain: 'nastyplot', dazzledust: 'dazzlinggleam', devildarts: 'dragondarts', electroburst: 'discharge',
	fangbarrage: 'poisonfang', frostbitebe: 'icefang', geosplinter: 'kingsshield', grimstinger: 'poisonsting', heavypunch: 'megapunch', hivemind: 'bugbuzz', kindleseed: 'seedflare',
	knightsvow: 'irondefense', knucklefins: 'crabhammer', miresurge: 'mudbomb', moonrazer: 'moonblast', overcharge: 'volttackle', psylight: 'psybeam', ragingwaves: 'liquidation',
	ripen: 'growth', rubblerush: 'headsmash', shadetrance: 'darkvoid', shimmershot: 'swift', siphon: 'gigadrain', sizzlebeak: 'firefang', snapguard: 'harden', spectralsap: 'spectralthief',
	stonesurge: 'rockslide', swindle: 'payday', thunderclapbe: 'thunderpunch', toxifume: 'sludgewave', veiledsky: 'darkvoid', virugait: 'poisonjab', vol: 'metronome', weepywail: 'sparklingaria',
	wickedlash: 'nightslash', wildroar: 'hypervoice',
	// Daybreak.
	taserstrike: 'wildcharge', fairyrush: 'playrough', frostrush: 'iciclecrash', blazingshuriken: 'watershuriken', bulletswing: 'gyroball',
	freezingwater: 'chillingwater', turbodrive: 'spark',
	// Sanctified.
	cauterizesanctified: 'firepunch', cleansingblast: 'waterpulse', manastrike: 'playrough', volcanicterrain: 'sunnyday', contract: 'agility',
	frictionbomb: 'electroball', igneousburst: 'lavaplume', oscillate: 'recover', stretchout: 'calmmind', twisttakedown: 'takedown',
	electrotail: 'irontail', glacier: 'iciclecrash', horncharge: 'wildcharge', clearlight: 'flash', elasticwhip: 'powerwhip',
	mysticforce: 'dragonpulse', psychocrash: 'zenheadbutt', flashfreeze: 'freezedry', snowslide: 'iceshard', adhesivewave: 'sludgewave',
	anticyclone: 'hurricane', darkmelody: 'snarl', elasticburst: 'bodyslam', kistorm: 'focusblast', purge: 'aurasphere', reboundlaser: 'signalbeam',
	retinabeam: 'hyperbeam', spincycle: 'aquatail', thinkfast: 'vacuumwave', tsunami: 'muddywater', ultrapurge: 'steameruption', windblast: 'airslash',
	bristleblast: 'bugbuzz', fierycrash: 'flamecharge', precisionwhap: 'vinewhip', espunch: 'psychocut', landslide: 'circlethrow', mysticfang: 'psychicfangs',
	plasticfang: 'crunch', twintrunkwallop: 'woodhammer', bellyflop: 'heavyslam', boltbreaker: 'volttackle', jab: 'machpunch', astralfist: 'dragonclaw',
	blindingshadow: 'moonblast', brightstrike: 'dazzlinggleam', mischiefmagic: 'nastyplot', countershock: 'spark', diffractingbeam: 'chargebeam',
	sandyclaw: 'crushclaw', diamonddust: 'powergem', jadeblade: 'stoneedge', scare: 'astonish', windscythe: 'aerialace', bonesplinter: 'bonerush',
	bleachshower: 'hydropump', chemicalsplash: 'acid', fatalsyringe: 'poisonjab', puritypulse: 'waterpulse', quarantine: 'whirlwind',
	rubberknuckle: 'forcepalm', burningrubber: 'flamewheel', doubledribble: 'electroball', elastackle: 'uturn', plasticpoke: 'pound',
	rubberbullet: 'sludgebomb', piercingeyes: 'ancientpower', peelout: 'quickattack', polymerization: 'armthrust', ricochetshot: 'triattack',
	ashestoashes: 'eruption', exfoliate: 'aromatherapy', wipe: 'defog', flamingdesire: 'mysticalfire', blotout: 'liquidation', toxinwithdrawal: 'poisonfang',
	soapyslide: 'aquajet', featherdust: 'wingattack', holytear: 'sparklingaria', gatlinggum: 'bulletseed', gumspray: 'stringshot', ignitionsand: 'mudshot',
	rubbertongue: 'lick', saharashroud: 'sandstorm', lancesessence: 'darkpulse', searingslash: 'bitterblade', aquaimpact: 'aquajet', kunaibarrage: 'poisonjab',
	fractureblitz: 'headsmash', tailsweep: 'tailslap', bathbomb: 'octazooka', firejet: 'flamecharge', eraserswipe: 'forcepalm', shieldbeam: 'flashcannon',
	suddenshock: 'nuzzle', blossomingblast: 'petaldance', sanctifyingblade: 'sacredsword', collisionburst: 'flareblitz', confettirain: 'swift',
	liquifyingburst: 'flashcannon', brainfreeze: 'icepunch', dryingcurse: 'shadowball', syrupshield: 'protect', syrupslash: 'bitterblade', mercurybullet: 'gyroball',
	blastfield: 'thunder', magnetpulse: 'discharge', motherswarmth: 'protect', mythicarrows: 'spiritshackle', interstellarrays: 'photongeyser',
	regrowth: 'synthesis', tribaltoxins: 'poisonpowder', danceoff: 'playrough', beaconbarrage: 'psybeam', chemicalfreeze: 'sludgewave', lethargicwhap: 'slam',
	volcanicslide: 'rockslide', stormcloudsmash: 'thunderpunch', debrisburst: 'gunkshot', jetstreamblast: 'aeroblast', tectonicshock: 'earthquake',
	burstingsalve: 'pinmissile', automatonmight: 'hammerarm', sobashot: 'mudshot', airpurify: 'tailwind', heartbreak: 'drainingkiss',
	blimpinggumption: 'bodyslam', crimsonsap: 'gigadrain', spinysalvo: 'pinmissile', ancienthunt: 'crunch', crystalclaws: 'crushclaw', fortify: 'irondefense',
	dirtdrift: 'mudbomb', lusterbreak: 'nightslash', mistjet: 'darkestlariat', burningweb: 'firespin', voltstinger: 'thunderfang', swarmblind: 'bugbuzz',
	ultraviolet: 'signalbeam', riftbreaker: 'hyperspacehole', cleansingtorque: 'aquastep', rapturenova: 'fleurcannon',
	luminarflare: 'photongeyser', alltostone: 'stoneedge', churningchainsaw: 'smartstrike', silverbullet: 'flashcannon',
};
// How a weather or terrain of theirs looks: an official one's picture (or none) in another colour, and the colour of its name.
const FIELDS = {
	fallout: ['weather-sandstorm.png', '#8FE36B', '#1E4A12'],
	thunderstorm: ['weather-raindance.jpg', '#8F8FB8', '#2A2A55'],
	stickyterrain: ['weather-mistyterrain.png', '#B98AD6', '#3F1257'],
	newmoon: ['', '#1b1830', '#b9aee0'],
	acidrain: ['weather-raindance.jpg', '#A6CF5A', '#33470F'],
	eclipse: ['weather-sandstorm.png', '#5A4A78', '#E6DCFF'],
	volcanicterrain: ['weather-mistyterrain.png', '#E2683C', '#5A1A08'],
};
// The weathers that no move of theirs has the name of.
const WEATHERS = { blazingemerald: ['eclipse'] };
for (const id of partner.MOVE_IDS) if (!LIKE[id] || !Dex.moves.get(LIKE[id]).exists) throw new Error(`no animation for ${id}`);

// One file for each game, and one for its learnsets: client/partner/.
const only = (table, ids) => Object.fromEntries(ids.filter(id => table[id]).map(id => [id, table[id]]));
const OUT = path.join(ROOT, 'client', 'partner');
fs.mkdirSync(OUT, { recursive: true });
const written = {};
const write = (name, data) => {
	const text = `{\n${Object.entries(data).map(([key, value]) => `\t${JSON.stringify(key)}: ${value && !Array.isArray(value) && typeof value === 'object' ?
		`{\n${Object.entries(value).map(([id, row]) => `\t\t${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n')}\n\t}` : JSON.stringify(value)}`).join(',\n')}\n}\n`;
	fs.writeFileSync(path.join(OUT, `${name}.json`), text);
	written[name] = text;
};
for (const name of Object.keys(partner.TYPES)) if (!fs.existsSync(path.join(ROOT, 'client', 'sprites', 'partner', 'types', `${name}.png`))) throw new Error(`no icon for the type ${name}`);
write('foreign', { ...foreign, types: partner.TYPES });
for (const [game, { move, ability, item }] of Object.entries(games)) {
	const members = Object.keys(species).filter(id => species[id].game === game);
	const mine = new Set([...members.map(id => `pokemon:${id}`), ...move.map(id => `move:${id}`), ...ability.map(id => `ability:${id}`), ...item.map(id => `item:${id}`)]);
	write(game, {
		species: only(species, members), moves: only(moves, move), abilities: only(abilities, ability), items: only(items, item),
		art: Object.fromEntries(Object.entries(art).filter(([key]) => members.includes(key.replace(/-f$/, '')))),
		anims: only(LIKE, move), fields: only(FIELDS, [...move, ...(WEATHERS[game] || [])]), text: only(TEXT, [...move, ...ability, ...item, ...(WEATHERS[game] || [])]),
		search: search.filter(row => mine.has(`${row[1]}:${row[0]}`)), aliases: aliases.filter(row => mine.has(`${row[1]}:${row[2]}`)),
	});
	const letters = id => {
		const learnset = Object.entries(learnsets[id]);
		const egg = learnset.filter(([, how]) => how.includes('e')).map(([m]) => m);
		return [learnset.filter(([, how]) => !how.includes('e')).map(([m]) => m).join(' '), ...(egg.length ? [egg.join(' ')] : [])].join('|');
	};
	write(`${game}-learnsets`, Object.fromEntries(members.filter(id => learnsets[id]).map(id => [id, letters(id)])));
}
// Partner: Fields: where each is fought: an official backdrop (Showdown's sprites/gen6bgs/ and fx/), a CSS
// filter, and what lies over it. No two may look alike.
const PLACES = require('pokemon-showdown/dist/data/velvet/partner-fields.js').FIELDS;
const SCENES = {
	junglefield: ['forest.jpg'],
	eclipsefield: ['darkmeadow.jpg', 'brightness(.5) saturate(.55)'],
	dragonsden: ['elite4drake.jpg'],
	thunderingplateau: ['thunderplains.png'],
	starlightarena: ['darkbeach.jpg', 'hue-rotate(60deg) saturate(1.3)'],
	ringarena: ['aquacordetown.jpg', '', 'radial-gradient(ellipse at 50% 70%, rgba(255,240,200,.5) 0, rgba(140,0,0,.55) 45%, rgba(40,0,0,.9) 90%)'],
	volcanictop: ['volcanocave.png'],
	skyfield: ['skypillar.jpg'],
	hauntedgraveyard: ['darkcity.jpg', '', 'radial-gradient(circle at 78% 22%, rgba(235,240,210,.95) 0 26px, rgba(190,255,190,.25) 30px, transparent 120px), linear-gradient(180deg, rgba(8,6,28,.85), rgba(14,22,40,.6) 60%, rgba(70,190,120,.5))'],
	flowergarden: ['meadow.jpg', '', 'radial-gradient(circle, #ff9ad5 0 5px, transparent 6px) 0 0 / 47px 39px, radial-gradient(circle, #fff27a 0 4px, transparent 5px) 21px 17px / 61px 43px'],
	desertfield: ['orasdesert.jpg'],
	snowypeaks: ['icecave.jpg'],
	blessedsanctum: ['leaderwallace.jpg', '', 'radial-gradient(ellipse at 50% 0, rgba(255,250,205,.95), rgba(255,215,90,.6) 45%, rgba(225,160,40,.55))'],
	acidicwasteland: ['earthycave.jpg', 'hue-rotate(75deg) saturate(1.4)'],
	ancientruins: ['desert.jpg', 'hue-rotate(215deg) saturate(1.2) brightness(.8)'],
	cave: ['dampcave.jpg'],
	factoryfield: ['city.jpg', '', 'repeating-linear-gradient(135deg, #e8b400 0 18px, #1c1c1c 18px 36px) 0 100% / 100% 22px no-repeat, repeating-linear-gradient(135deg, #e8b400 0 18px, #1c1c1c 18px 36px) 0 0 / 100% 22px no-repeat, linear-gradient(rgba(70,84,104,.8), rgba(96,106,120,.72))'],
	waterssurface: ['orassea.jpg'],
	underwater: ['deepsea.jpg'],
	rainbowfield: ['beach.png', '', 'linear-gradient(180deg, rgba(255,60,60,.5), rgba(255,170,40,.5) 18%, rgba(255,240,70,.5) 34%, rgba(80,220,90,.5) 50%, rgba(70,150,255,.5) 68%, rgba(180,80,255,.5) 86%)'],
	inversefield: ['route.png', 'invert(1)'],
	bewitchedwoods: ['forest.jpg', 'hue-rotate(150deg) saturate(1.5)'],
	undercolony: ['earthycave.jpg'],
	ashenbeach: ['beachshore.png', 'grayscale(.85) contrast(1.1) brightness(.8)'],
	corrosivemist: ['river.png', 'sepia(.6) hue-rotate(45deg) saturate(1.6)', 'linear-gradient(180deg, rgba(150,220,40,.25), rgba(170,230,60,.75))'],
	tempestfield: ['orassea.jpg', 'grayscale(.8) brightness(.45) contrast(1.3)', 'repeating-linear-gradient(105deg, rgba(200,225,255,.35) 0 1px, transparent 1px 13px)'],
	forgottenbattlefield: ['mountain.png', '', 'linear-gradient(180deg, rgba(120,10,10,.8), rgba(60,48,46,.72) 45%, rgba(44,40,42,.7))'],
	fable: ['library.jpg'],
	glitchfield: ['darkcity.jpg', '', 'repeating-linear-gradient(0deg, rgba(255,0,200,.45) 0 7px, transparent 7px 31px, rgba(0,255,240,.45) 31px 35px, transparent 35px 64px)'],
};
write('fields', Object.fromEntries(Object.entries(PLACES).map(([id, { name, lasts, counts = lasts }]) => {
	const [picture, filter, over] = SCENES[id];
	return [id, { name, scene: `${picture.endsWith('.jpg') ? 'sprites/gen6bgs/' : 'fx/'}bg-${picture}`, ...(filter ? { filter } : {}), ...(over ? { over } : {}), ...(counts ? { lasts: counts } : {}) }];
})));
// The fan games' own formats.
const fan = require('./build-fangame').build((name, data) => {
	written[name] = JSON.stringify(data);
	fs.writeFileSync(path.join(OUT, `${name}.json`), written[name]);
});
for (const file of fs.readdirSync(OUT)) if (!written[file.replace(/\.json$/, '')]) fs.unlinkSync(path.join(OUT, file));

const version = require('crypto').createHash('sha1').update(Object.values(written).join('')).digest('hex').slice(0, 8);
fs.writeFileSync(path.join(ROOT, 'client', 'js', 'velvet-partner-data.js'), `/**
 * The Partner section's formats and fan games, for the client. Generated by scripts/build-partner.js from
 * data/velvet/partner.js: do not edit by hand. The Pokemon are in partner/<game>.json, which
 * velvet-partner.js fetches when they are wanted.
 */
window.VelvetPartner = ${JSON.stringify({ version, formats, was: partner.OLD_IDS, fields: partner.FIELDS_FORMAT, games, fan }, null, '\t')};
`);
console.log(`${Object.keys(species).length} species, ${Object.keys(moves).length} moves, ${Object.keys(abilities).length} abilities, ${Object.keys(items).length} items; foreign: ` +
	Object.entries(foreign).map(([k, v]) => `${v.length} ${k}`).join(', '));
const zlib = require('zlib');
for (const [name, text] of Object.entries(written)) console.log(`  partner/${name}.json ${(text.length / 1024).toFixed(0)} KB, ${(zlib.gzipSync(text).length / 1024).toFixed(1)} KB gzipped`);
