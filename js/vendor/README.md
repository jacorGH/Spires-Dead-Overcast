# Offline libraries

This folder holds the copies of three.js (r160) and PeerJS (1.5.4) that the game
uses when there is no internet, which the App Store and Google Play builds require.

You don't fill it by hand: the GitHub Action **Fetch offline libraries**
(`.github/workflows/offline-libs.yml`) downloads them and commits them here.
It runs by itself the first time that workflow file is pushed. To run it again:
GitHub → this repo → **Actions** → **Fetch offline libraries** → **Run workflow**.

Until the files are here, the game loads the same versions from the jsDelivr CDN
(see `js/boot.js`), so nothing breaks in the meantime.
