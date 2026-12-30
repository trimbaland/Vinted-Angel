# Vinted Angel

A browser extension that watches Vinted searches, judges each new listing, and alerts your phone when one looks like a steal. It never buys, messages or likes anything.

## How it judges

- Missing details never rule a listing out. Only words that contradict what you want do ("faux", "cropped", "brown").
- Two searches run in turn: a precise one, and a broad one that catches sellers who only typed "leather jacket".
- Every relevant price is remembered for 60 days. It only calls something the lowest price after seeing 20 similar listings. These are asking prices, not sold prices.
- Whatever the seller left out becomes a ready-written question, such as asking for a photo of the inside label.

It reads text, not photos. It cannot confirm that leather is genuine.

## Risk

Vinted has no public search API. Third-party summaries of its terms say unauthorised bots and scraping are prohibited, and blocking is a possible consequence. Run it in a browser profile that is not signed in to Vinted. It looks once every few minutes and stops if Vinted shows a check or an empty page.

## Install

1. Download this repository and unzip it.
2. In Chrome on a computer, open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and pick the `extension` folder.
3. Install the ntfy app on your phone. Copy the topic from the extension's settings, subscribe to it in ntfy, and send a test alert.
4. Press Start. The computer must be on with Chrome open.

## Test

`npm test`
