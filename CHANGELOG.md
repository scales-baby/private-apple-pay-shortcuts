# Changelog

## 1.2.0

24 December 2026

- Added [PayNow setup](docs/singapore-paynow-setup.md): log PayNow payments from DBS, POSB, PayLah!, UOB and OCBC alert emails, with nothing to tap at checkout. Send them to Apple Notes, a CSV file or Hoard.
- Added a PayNow email parser in TypeScript and Swift. It skips incoming money, one-time codes, scheduled payments, PayLah! top-ups and overseas transfers.
- Added a duplicate check that works across PayNow emails, bank alerts and Apple Pay taps.
- The existing recipes, and the results of `parseBankAlert`, haven't changed.

## 1.1.1

24 December 2026

- Corrected the POSB row in the [setup guide](guides/singapore-and-global-banks.md). Apple's Singapore list shows POSB Mastercard only. DBS stays Visa, Mastercard and American Express.
- Added a note on using the DBS TravelLah! card overseas: a tap may log the local amount, while DBS charges in SGD.
- The parser and the recipes haven't changed.

## 1.1.0

24 December 2026

- Added a [5-minute setup guide](guides/singapore-and-global-banks.md) for Singapore, the US, the UK and Australia. Send taps to Apple Notes, a CSV file or Hoard.
- Added a [troubleshooting and privacy FAQ](README.md#troubleshooting-and-privacy-faq), with a 30-second test.
- Added checks for every file in the repo: valid JSON and Markdown, working links, no secrets, no personal data.
- The parser and the existing recipes haven't changed.

## 1.0.0

23 December 2026

- First release: iOS 26 and iOS 27 recipes, a bank alert recipe, and a parser in TypeScript and Swift.
