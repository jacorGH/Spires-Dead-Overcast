// Startup: decide where three.js comes from, then start the page's code.
//
// The store builds (App Store / Google Play) must work with no internet, so the
// libraries live in js/vendor/ (the "Fetch offline libraries" GitHub Action puts
// them there). Until that has run, the game falls back to the jsDelivr CDN so the
// GitHub Pages build keeps working either way.
//
// Use in a page:  <script src="js/boot.js" data-entry="js/main.js"></script>
// Copyright (c) 2026 Jacob Cooper. All rights reserved.
(function () {
  var THREE_VERSION = '0.160.0';
  var CDN = 'https://cdn.jsdelivr.net/npm/three@' + THREE_VERSION + '/';
  var me = document.currentScript;
  var entry = me.getAttribute('data-entry');
  var root = me.getAttribute('data-root') || './';
  var LOCAL = root + 'js/vendor/three/';

  function start(local) {
    var imports = local
      ? { three: LOCAL + 'three.module.js', 'three/addons/': LOCAL + 'addons/' }
      : { three: CDN + 'build/three.module.js', 'three/addons/': CDN + 'examples/jsm/' };
    window.SPIRES_LIBS = local ? 'local' : 'cdn';
    var map = document.createElement('script');
    map.type = 'importmap';
    map.textContent = JSON.stringify({ imports: imports });
    document.head.appendChild(map);
    var mod = document.createElement('script');
    mod.type = 'module';
    mod.src = entry;
    document.body.appendChild(mod);
  }

  // A cheap check: is the bundled copy there?
  try {
    fetch(LOCAL + 'three.module.js', { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { start(r.ok); }, function () { start(false); });
  } catch (e) { start(false); }
})();
