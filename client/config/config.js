/** @type {import('../play.pokemonshowdown.com/src/client-main').PSConfig} */
var Config = Config || {};

/* version */ Config.version = "0";

Config.bannedHosts = ['cool.jit.su', 'pokeball-nixonserver.rhcloud.com'];

Config.whitelist = [
	'wikipedia.org'

	// The full list is maintained outside of this repository so changes to it
	// don't clutter the commit log. Feel free to copy our list for your own
	// purposes; it's here: https://play.pokemonshowdown.com/config/config.js

	// If you would like to change our list, simply message Zarel on Smogon or
	// Discord.
];

// `defaultserver` specifies the server to use when the domain name in the
// address bar is `Config.routes.client`.
Config.defaultserver = {
	id: 'showdown',
	host: 'sim3.psim.us',
	port: 443,
	httpport: 8000,
	altport: 80,
	registered: true
};

Config.roomsFirstOpenScript = function () {
};

Config.customcolors = {
	'zarel': 'aeo'
};
/*** Begin automatically generated configuration ***/
Config.version = "0.11.2 (e47b8be4)";
Config.translationCachebuster = "";

Config.routes = {
	root: 'pokemonshowdown.com',
	client: 'play.pokemonshowdown.com',
	dex: 'dex.pokemonshowdown.com',
	replays: 'replay.pokemonshowdown.com',
	users: 'pokemonshowdown.com/users',
	teams: 'teams.pokemonshowdown.com',
};
/*** End automatically generated configuration ***/
/*** Velvet Bunny ***/
// Setting Config.server (not just defaultserver) pins the client to our server
// no matter what hostname it is served from - client-connection only falls back
// to defaultserver when Config.server is unset, so this wins.
Config.defaultserver = {
	id: 'velvetbunny',
	host: 'velvet-bunny-showdown.onrender.com',
	port: 443,
	httpport: 443,
	altport: 80,
	registered: false,
};
// This server, not Showdown's.
//
// `defaultserver` is the official one - it is what the bundled config ships
// with and what play.pokemonshowdown.com itself uses. Pointing Config.server at
// it sent this client to sim3.psim.us, so the copy served from our own domain
// was playing on Smogon's server and none of our formats or Pokemon existed.
//
// It has to be set explicitly because testclient skips the crossdomain handshake
// that would normally work the address out, and that handshake could not tell us
// anyway: it asks Smogon which server a hostname belongs to, and for a host they
// have never heard of the answer is theirs.
Config.server = {
	id: 'velvetbunny',
	host: window.location.hostname,
	port: window.location.protocol === 'https:' ? 443 : Number(window.location.port) || 80,
	httpport: window.location.protocol === 'https:' ? 443 : Number(window.location.port) || 80,
	altport: 80,
	https: window.location.protocol === 'https:',
	// Not registered with Smogon, which is what decides whether the client tries
	// to authenticate a name against their login server.
	registered: false,
};

// The client is the classic one, served from our own domain.
//
// `testclient` must stay off here. It is meant for a client opened from a file
// on disk, and it sends the login request to play.pokemonshowdown.com instead
// of to the server the client is talking to - which, from our origin, a browser
// refuses to read the answer of. With it off the request goes to our own
// /~~velvetbunny/action.php, which src/http-hooks.js forwards to the real login
// server. Its other effect - looking for prefs and teams on Showdown's domain -
// is handled by js/velvet-storage.js.

// English unless the viewer chooses otherwise in Options. Without this the
// client follows the browser's Accept-Language list, so a French browser gets a
// French interface with no obvious cause.
Config.defaultLanguage = 'en';

// routes.client deliberately stays on the official host, so sprites, audio and
// dex data load from their CDN and this bundle stays small and never stale.

// The bot's own panel lives in the lobby now, posted by the server as the room
// introduction: it picks who the ladder matches you against, which is what the
// Battle! button then acts on. A second copy on the main menu could only send a
// direct challenge, which is not how anyone plays the bot any more.
// Where the fan games' battle music is: a site of its own (github.com/Proudkiller0015/velvet-bunny-music),
// with its index.json. The one place that says so.
Config.velvetMusic = 'https://proudkiller0015.github.io/velvet-bunny-music/';
/*** end Velvet Bunny ***/
