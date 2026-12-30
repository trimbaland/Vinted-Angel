# Vinted Angel

Watches Vinted searches, judges each new listing, and tells you when one looks like a steal. It runs in the cloud or as a browser extension. It never buys, messages or likes anything.

## How it judges

- Missing details never rule a listing out. Only words that contradict what you want do ("faux", "cropped", "brown").
- Two searches run in turn: a precise one, and a broad one that catches sellers who only typed "leather jacket".
- Every relevant price is remembered for 60 days. It only calls something the lowest price after seeing 20 similar listings. These are asking prices, not sold prices.
- Whatever the seller left out becomes a ready-written question, such as asking for a photo of the inside label.

It reads text, not photos. It cannot confirm that leather is genuine.

## What it hunts

The items, sizes, budgets and searches are in `WANTS` in `extension/engine.js`: a black leather bomber and black leather Chelsea boots. The cloud version hunts them all.

## Risk

Running this breaks Vinted's terms (UK version in force since 8 October 2026). They ban "any kind of external software tools", including bots and scraping programs, and separately ban screen scraping, unless Vinted has allowed it. Vinted can block accounts for violations. It has no public search API.

The watcher is off until you press Start. It never touches your account, looks once every few minutes, and stops if Vinted shows a check or an empty page. That does not make it permitted.

The cloud version has read real Vinted pages. The browser version has only been run on a stand-in page, and only hunts the first item.

## Cloud version

`node cloud/hunt.mjs state.json` does one look without a browser: it reads both searches, opens up to 12 promising new listings, checks their descriptions for damage, and prints at most 2 finds per item, each with one sheet of photos (needs ImageMagick). It remembers what it has seen in the state file. It stops at the first refusal or human check.

GitHub Actions is not a home for this: GitHub's terms limit it to building and testing software.

## Android app

`android/` is a small app that hunts on the phone itself, with no server and no Claude credit. It checks about every 10 minutes by default (5, 15 or 30 in the app). It compares prices with a daily look at what similar items go for, reads Vinted's own material and colour tags, lets you block sellers, can keep clothes and shoes to a list of brands, walks through everything in budget once a day to catch price cuts, saves ordinary finds for an evening roundup, and watches saved listings. It uses the same filters, can hunt for extra menswear, electronics or anything else added on screen, and shows each find's photos. Each check reads one or two search pages per item and opens at most 5 new listings per item. It switches itself off if Vinted refuses a page or shows a human check.

Build it with `android/build.sh out.apk` (needs JDK 17+, Android build-tools 35.0.0 and platform 35). The signing key is kept out of this repository.

## Install the browser version

1. Download this repository and unzip it.
2. In Chrome on a computer, open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and pick the `extension` folder.
3. Install the ntfy app on your phone. Copy the topic from the extension's settings, press Save, subscribe to it in ntfy, and send a test alert.
4. Press Start. The computer must be on with Chrome open.

## Test

`npm test`
