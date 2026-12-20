/*
 * Avatar test station (owner, 20 Dec 2026): try a picture as your avatar before asking for it.
 *
 * Everything happens in this browser. The picture is shrunk to Showdown's 80x80 here, kept in
 * localStorage, and swapped in only where THIS client draws your own avatar: the battle sidebar,
 * your user card and the Options menu. The server never sees it, so nobody else does.
 *
 * "See in-game" sends /avatartestbattle: the server opens a Random Battle against the house bot,
 * which forfeits as soon as it starts (config/showdown-config.js), so the avatar can be seen in a
 * real battle screen.
 *
 * Open it with /avatartest, from Options ("Test a custom avatar") or from the avatar picker.
 */
(function () {
	'use strict';

	var KEY = 'velvetAvatarTest';
	var LOCAL = 'velvet-local-avatar'; // what our own side's avatar becomes in a battle while the test is on
	var SIZE = 80;

	function load() {
		try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; }
	}
	function save(state) {
		try {
			if (state && state.src) localStorage.setItem(KEY, JSON.stringify(state));
			else localStorage.removeItem(KEY);
		} catch (e) { /* storage full or blocked: the test still works until reload */ }
		applyEverywhere();
	}
	function active() {
		var s = load();
		return s.on && s.src ? s.src : '';
	}
	function ownId() {
		return window.app && app.user ? String(app.user.get('userid') || '') : '';
	}

	// ---- Shrinking a picture to 80x80, full body (the server's rule for avatars) ----

	function contentBox(data, w, h) {
		var minX = w, minY = h, maxX = -1, maxY = -1;
		for (var y = 0; y < h; y++) {
			for (var x = 0; x < w; x++) {
				if (data[(y * w + x) * 4 + 3] > 8) {
					if (x < minX) minX = x;
					if (x > maxX) maxX = x;
					if (y < minY) minY = y;
					if (y > maxY) maxY = y;
				}
			}
		}
		if (maxX < 0) return { x: 0, y: 0, w: w, h: h };
		return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
	}

	// Pixel art blown up by a whole number: the size of one art pixel, from the gcd of colour runs.
	function blockSize(data, w, h) {
		function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
		var g = 0;
		var rows = Math.min(h, 64);
		for (var r = 0; r < rows; r++) {
			var y = Math.floor(r * h / rows);
			var run = 1;
			for (var x = 1; x <= w; x++) {
				var same = x < w;
				if (same) {
					var a = (y * w + x) * 4, b = a - 4;
					same = data[a] === data[b] && data[a + 1] === data[b + 1] && data[a + 2] === data[b + 2] && data[a + 3] === data[b + 3];
				}
				if (same) { run++; continue; }
				g = gcd(g, run);
				if (g === 1) return 1;
				run = 1;
			}
		}
		return g || 1;
	}

	function canvas(w, h) {
		var c = document.createElement('canvas');
		c.width = Math.max(1, Math.round(w));
		c.height = Math.max(1, Math.round(h));
		return c;
	}

	// A light unsharp mask, colour only, where there is something to sharpen.
	function sharpen(c, amount) {
		var ctx = c.getContext('2d');
		var img = ctx.getImageData(0, 0, c.width, c.height);
		var d = img.data, w = c.width, h = c.height;
		var src = new Uint8ClampedArray(d);
		for (var y = 1; y < h - 1; y++) {
			for (var x = 1; x < w - 1; x++) {
				var i = (y * w + x) * 4;
				if (src[i + 3] < 200) continue;
				for (var k = 0; k < 3; k++) {
					var blur = (src[i + k - 4] + src[i + k + 4] + src[i + k - w * 4] + src[i + k + w * 4] + src[i + k] * 4) / 8;
					d[i + k] = src[i + k] + (src[i + k] - blur) * amount;
				}
			}
		}
		ctx.putImageData(img, 0, 0);
	}

	/** Returns { src (80x80 PNG data URL), from: [w, h], to: [w, h], pixelArt } */
	function makeAvatar(image, mode) {
		var w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
		var c0 = canvas(w0, h0);
		var ctx0 = c0.getContext('2d');
		ctx0.drawImage(image, 0, 0);
		var data = ctx0.getImageData(0, 0, w0, h0).data;
		var box = contentBox(data, w0, h0);

		var cur = canvas(box.w, box.h);
		cur.getContext('2d').drawImage(c0, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);

		var block = blockSize(cur.getContext('2d').getImageData(0, 0, box.w, box.h).data, box.w, box.h);
		var pixelArt = mode === 'pixel' || (mode !== 'smooth' && block > 1);
		if (block > 1) {
			// Undo the blow-up first, exactly: every art pixel becomes one pixel again.
			var un = canvas(box.w / block, box.h / block);
			var uctx = un.getContext('2d');
			uctx.imageSmoothingEnabled = false;
			uctx.drawImage(cur, 0, 0, un.width, un.height);
			cur = un;
		}

		var scale = Math.min(SIZE / cur.width, SIZE / cur.height);
		var tw = cur.width, th = cur.height;
		if (scale < 1) {
			tw = Math.max(1, Math.round(cur.width * scale));
			th = Math.max(1, Math.round(cur.height * scale));
			if (pixelArt && mode === 'pixel') {
				var nn = canvas(tw, th);
				var nctx = nn.getContext('2d');
				nctx.imageSmoothingEnabled = false;
				nctx.drawImage(cur, 0, 0, tw, th);
				cur = nn;
			} else {
				// Halve while we can (each step averages 2x2), then one last step to size.
				while (cur.width / 2 >= tw && cur.height / 2 >= th) {
					var half = canvas(cur.width / 2, cur.height / 2);
					var hctx = half.getContext('2d');
					hctx.imageSmoothingEnabled = true;
					hctx.imageSmoothingQuality = 'high';
					hctx.drawImage(cur, 0, 0, half.width, half.height);
					cur = half;
				}
				if (cur.width !== tw || cur.height !== th) {
					var fin = canvas(tw, th);
					var fctx = fin.getContext('2d');
					fctx.imageSmoothingEnabled = true;
					fctx.imageSmoothingQuality = 'high';
					fctx.drawImage(cur, 0, 0, tw, th);
					cur = fin;
				}
				sharpen(cur, 0.35);
			}
		}

		// Centred, standing on the bottom edge, like Showdown's own trainer sprites.
		var out = canvas(SIZE, SIZE);
		var octx = out.getContext('2d');
		octx.imageSmoothingEnabled = false;
		octx.drawImage(cur, Math.floor((SIZE - cur.width) / 2), SIZE - cur.height);
		return { src: out.toDataURL('image/png'), from: [w0, h0], to: [cur.width, cur.height], pixelArt: pixelArt, opaque: box.w === w0 && box.h === h0 && data[3] > 8 };
	}

	// ---- Showing it, on this screen only ----

	function installResolve() {
		if (!window.Dex || !Dex.resolveAvatar) return false;
		if (Dex.__velvetAvatarTest) return true;
		Dex.__velvetAvatarTest = true;
		var original = Dex.resolveAvatar;
		Dex.resolveAvatar = function (avatar) {
			if (avatar === LOCAL) return active() || original.call(this, 'unknown');
			return original.apply(this, arguments);
		};
		return true;
	}

	// The battle sidebar draws side.avatar; for our own side, draw the test picture instead.
	function installBattle() {
		var S = window.BattleScene;
		if (!S || !S.prototype || !S.prototype.getSidebarHTML) return false;
		if (S.prototype.__velvetAvatarTest) return true;
		S.prototype.__velvetAvatarTest = true;
		var original = S.prototype.getSidebarHTML;
		S.prototype.getSidebarHTML = function (side) {
			var mine = side && active() && side.id && side.id === ownId();
			if (!mine) return original.apply(this, arguments);
			var real = side.avatar;
			side.avatar = LOCAL;
			try {
				return original.apply(this, arguments);
			} finally {
				side.avatar = real;
			}
		};
		return true;
	}

	// The Options menu's little avatar is ours too: mark it like the user card marks ours ("yours").
	function installOptions() {
		var P = window.OptionsPopup;
		if (!P || !P.prototype || !P.prototype.update) return false;
		if (P.prototype.__velvetAvatarTest) return true;
		P.prototype.__velvetAvatarTest = true;
		var update = P.prototype.update;
		P.prototype.update = function () {
			var out = update.apply(this, arguments);
			try {
				this.$el.find('img.trainersprite').first().addClass('yours');
				if (!this.$el.find('button[name=velvetAvatarTest]').length) {
					var $btn = $('<p><button class="button" name="velvetAvatarTest">Test a custom avatar</button></p>');
					var $av = this.$el.find('button[name=avatars]').closest('p');
					if ($av.length) $btn.insertAfter($av); else this.$el.prepend($btn);
				}
				swapImages(this.el);
			} catch (e) { /* Options still works */ }
			return out;
		};
		P.prototype.velvetAvatarTest = function () {
			this.close();
			openStation();
		};
		return true;
	}

	function installAvatarsPopup() {
		var P = window.AvatarsPopup;
		if (!P || !P.prototype || !P.prototype.initialize) return false;
		if (P.prototype.__velvetAvatarTest) return true;
		P.prototype.__velvetAvatarTest = true;
		var initialize = P.prototype.initialize;
		P.prototype.initialize = function () {
			var out = initialize.apply(this, arguments);
			try {
				this.$el.prepend('<p><button class="button" name="velvetAvatarTest">Test a custom avatar</button> <small>try your own picture, seen only by you</small></p>');
			} catch (e) { /* the picker still works */ }
			return out;
		};
		P.prototype.velvetAvatarTest = function () {
			this.close();
			openStation();
		};
		return true;
	}

	// /avatartest opens the station here; the server only answers it on the official client.
	function installCommand() {
		var R = window.ConsoleRoom;
		if (!R || !R.prototype || !R.prototype.parseCommand) return false;
		if (R.prototype.__velvetAvatarTest) return true;
		R.prototype.__velvetAvatarTest = true;
		var parse = R.prototype.parseCommand;
		R.prototype.parseCommand = function (text) {
			if (/^\/avatartest\s*$/i.test(String(text))) {
				openStation();
				return false;
			}
			return parse.apply(this, arguments);
		};
		return true;
	}

	// Images of our own avatar outside a battle: the user card and Options both carry class "yours".
	function swapImages(root) {
		var src = active();
		var imgs = (root || document).querySelectorAll('img.trainersprite.yours');
		for (var i = 0; i < imgs.length; i++) {
			var img = imgs[i];
			if (src) {
				if (!img.getAttribute('data-velvet-real')) img.setAttribute('data-velvet-real', img.getAttribute('src') || '');
				if (img.getAttribute('src') !== src) img.setAttribute('src', src);
			} else if (img.getAttribute('data-velvet-real') !== null) {
				img.setAttribute('src', img.getAttribute('data-velvet-real'));
				img.removeAttribute('data-velvet-real');
			}
		}
	}

	var observer = null;
	function installObserver() {
		if (observer || !window.MutationObserver || !document.body) return !!observer;
		var pending = false;
		observer = new MutationObserver(function () {
			if (pending) return;
			pending = true;
			setTimeout(function () { pending = false; swapImages(); }, 0);
		});
		observer.observe(document.body, { childList: true, subtree: true });
		return true;
	}

	// Turning the test on or off redraws what is already on screen.
	function applyEverywhere() {
		swapImages();
		if (!window.app || !app.rooms) return;
		for (var id in app.rooms) {
			var room = app.rooms[id];
			var battle = room && room.battle;
			if (!battle || !battle.scene || !battle.sides || !battle.scene.updateSidebar) continue;
			for (var i = 0; i < battle.sides.length; i++) {
				try { battle.scene.updateSidebar(battle.sides[i]); } catch (e) { /* not drawn yet */ }
			}
		}
	}

	// ---- The station ----

	var StationPopup = null;
	function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

	function previewHTML(src) {
		var cell = function (label, inner, bg) {
			return '<div style="display:inline-block;vertical-align:top;margin:0 10px 8px 0;text-align:center">' +
				'<div style="background:' + bg + ';border:1px solid #888;border-radius:4px;padding:4px;display:inline-block">' + inner + '</div>' +
				'<div><small>' + label + '</small></div></div>';
		};
		var sprite = function (flip) {
			return '<div style="width:80px;height:80px;background:url(' + src + ') no-repeat;' + (flip ? 'transform:scaleX(-1);' : '') + '"></div>';
		};
		return cell('Battle, your side<br />(mirrored)', sprite(true), '#d6e5f5') +
			cell('Battle, other side', sprite(false), '#f5dede') +
			cell('User card, dark', '<img src="' + src + '" width="80" height="80" />', '#222') +
			cell('Options menu', '<img src="' + src + '" width="40" height="40" style="margin:20px" />', '#fff') +
			cell('Zoom x3', '<img src="' + src + '" width="240" height="240" style="image-rendering:pixelated" />', 'repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0 0/16px 16px');
	}

	function makeStation() {
		if (StationPopup || !window.Popup) return StationPopup;
		StationPopup = window.Popup.extend({
			type: 'semimodal',
			initialize: function () {
				this.mode = 'auto';
				this.result = null;
				this.render();
				var self = this;
				this.onPaste = function (e) {
					var items = (e.clipboardData && e.clipboardData.items) || [];
					for (var i = 0; i < items.length; i++) {
						if (items[i].type && items[i].type.indexOf('image/') === 0) {
							self.readFile(items[i].getAsFile());
							e.preventDefault();
							return;
						}
					}
				};
				document.addEventListener('paste', this.onPaste);
			},
			events: {
				'change input[type=file]': 'pickFile',
				'change select[name=mode]': 'pickMode',
				'dragover': 'dragOver',
				'drop': 'dropFile',
			},
			remove: function () {
				document.removeEventListener('paste', this.onPaste);
				return window.Popup.prototype.remove.apply(this, arguments);
			},
			render: function () {
				var state = load();
				var src = (this.result && this.result.src) || state.src || '';
				var on = !!(state.on && state.src);
				var buf = '<h3 style="margin-top:0">Avatar test station</h3>' +
					'<p><small>Try a picture as your avatar. <b>Only you see it</b>: it stays in this browser and is never sent to the server.</small></p>' +
					'<p><label class="button" style="cursor:pointer">Choose a picture&hellip;<input type="file" accept="image/png,image/gif,image/jpeg,image/webp" style="display:none" /></label> ' +
					'<small>or drop / paste one here</small> &nbsp; ' +
					'<label><small>Style:</small> <select name="mode" class="button">' +
					'<option value="auto"' + (this.mode === 'auto' ? ' selected' : '') + '>Auto</option>' +
					'<option value="smooth"' + (this.mode === 'smooth' ? ' selected' : '') + '>Drawing (smooth)</option>' +
					'<option value="pixel"' + (this.mode === 'pixel' ? ' selected' : '') + '>Pixel art (sharp)</option>' +
					'</select></label></p>';
				if (src) {
					buf += '<div class="velvet-avatar-previews">' + previewHTML(src) + '</div>';
					if (this.result) {
						var r = this.result;
						buf += '<p><small>' + esc(r.from[0] + 'x' + r.from[1]) + ' &rarr; ' + esc(r.to[0] + 'x' + r.to[1]) + ' inside 80x80' +
							(r.pixelArt ? ', kept as pixel art' : '') + '.' +
							(r.opaque ? ' <b>The picture has no transparent background</b>, so the box around the figure shows: a cut-out PNG looks much better.' : '') +
							'</small></p>';
					}
					buf += '<p>' +
						'<button class="button" name="toggle">' + (on && !this.result ? '<i class="fa fa-eye-slash"></i> Stop showing it' : '<i class="fa fa-eye"></i> Show it as my avatar (only me)') + '</button> ' +
						'<button class="button" name="seeInGame"><i class="fa fa-gamepad"></i> See in-game</button> ' +
						'<button class="button" name="download"><i class="fa fa-download"></i> Download PNG</button> ' +
						'<button class="button" name="clear">Clear</button></p>' +
						'<p><small>See in-game opens a quick battle against the bot, which forfeits right away, so you can look at your avatar in a real battle. ' +
						'Nothing is recorded. To get it for real, download the PNG and send it to the server owner.</small></p>';
				} else {
					buf += '<p style="padding:30px;text-align:center;border:2px dashed #999;border-radius:6px"><small>Pick a picture to start. ' +
						'Avatars are the whole body, 80x80. A PNG with a transparent background works best.</small></p>';
				}
				buf += '<p style="text-align:right"><button class="button" name="close">Close</button></p>';
				this.$el.html(buf).css({ 'max-width': 640 });
			},
			pickMode: function (e) {
				this.mode = e.currentTarget.value;
				if (this.image) this.process();
			},
			pickFile: function (e) {
				var file = e.currentTarget.files && e.currentTarget.files[0];
				if (file) this.readFile(file);
			},
			dragOver: function (e) {
				e.preventDefault();
			},
			dropFile: function (e) {
				e.preventDefault();
				var dt = e.originalEvent && e.originalEvent.dataTransfer;
				var file = dt && dt.files && dt.files[0];
				if (file) this.readFile(file);
			},
			readFile: function (file) {
				if (!file || !/^image\//.test(file.type)) return;
				if (file.size > 20 * 1024 * 1024) { app.addPopupMessage('That picture is over 20 MB. Try a smaller one.'); return; }
				var self = this;
				var url = URL.createObjectURL(file);
				var image = new Image();
				image.onload = function () {
					self.image = image;
					self.process();
					URL.revokeObjectURL(url);
				};
				image.onerror = function () {
					URL.revokeObjectURL(url);
					app.addPopupMessage("That file couldn't be read as a picture.");
				};
				image.src = url;
			},
			process: function () {
				try {
					this.result = makeAvatar(this.image, this.mode);
				} catch (e) {
					this.result = null;
					app.addPopupMessage("That picture couldn't be converted: " + e.message);
				}
				this.render();
			},
			// Shows the picture being looked at (a new one replaces the old).
			toggle: function () {
				var state = load();
				if (this.result) {
					save({ src: this.result.src, on: true });
					this.result = null;
				} else {
					save({ src: state.src, on: !(state.on && state.src) });
				}
				this.render();
			},
			seeInGame: function () {
				var src = (this.result && this.result.src) || load().src;
				if (!src) return;
				save({ src: src, on: true });
				this.result = null;
				app.send('/avatartestbattle');
				this.close();
			},
			download: function () {
				var src = (this.result && this.result.src) || load().src;
				if (!src) return;
				var a = document.createElement('a');
				a.href = src;
				a.download = (ownId() || 'avatar') + '-avatar.png';
				document.body.appendChild(a);
				a.click();
				document.body.removeChild(a);
			},
			clear: function () {
				this.result = null;
				this.image = null;
				save(null);
				this.render();
			},
		});
		return StationPopup;
	}

	function openStation() {
		var P = makeStation();
		if (P && window.app && app.addPopup) app.addPopup(P, { sourceEl: null });
	}
	window.velvetAvatarTest = { open: openStation, make: makeAvatar, active: active };

	// The client's classes arrive over several scripts; keep trying until every hook is in.
	var tries = 0;
	(function attach() {
		var done = [installResolve(), installBattle(), installOptions(), installAvatarsPopup(), installCommand(), installObserver()];
		var all = done.every(Boolean);
		if (all) { applyEverywhere(); return; }
		if (++tries < 120) setTimeout(attach, 500);
	})();
})();
