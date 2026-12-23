# Contributing

**Never paste a real bank message.** Not in an issue, a pull request or a screenshot. Rewrite it first:

| Replace | With |
|---|---|
| Any code | `482913` |
| Card digits | `1234` |
| Shop | `SAMPLE SHOP` |
| Person | `ALEX DEMO` |
| Phone number | `1800 111 1111` |
| Amount, date, reference | Any made-up value |

Keep the bank's own words, punctuation and line breaks. That's the useful part.

## A code got through

This is the most important thing you can report. Add the rewritten message to `vectors/otp-rejection.json`, watch the test fail, then fix it in three places: `typescript/parser.ts`, the Swift file, and the **codes** pattern in `recipes/bank-alerts.md`. An issue with the rewritten message is just as welcome.

## Your bank's wording isn't read

1. Add the rewritten message and the expected result to `vectors/spends.json`. Set `basis` to `contributor-seen`.
2. Add a template to `typescript/parser.ts`, then the same one to the Swift file. A test checks that they match.
3. Update your bank's pattern in `recipes/bank-alerts.md`, because the tests read that page. For a new bank, also add it to the `Bank` type in both languages and to the pattern choice in `parser.test.ts`.
4. Run `npm test` and `swift test`.

For a PayNow email, use `vectors/paynow-spends.json`, `typescript/paynow.ts`, the matching Swift file and `docs/singapore-paynow-setup.md` instead.

In `parser.ts`, templates must start at `^` or `{PRE}`, and must name the bank or set `needsHint`. Please don't loosen a security pattern to make a spend pass.

## You're changing a page

Run `npm run lint`. It checks headings, tables, links between pages and the version number, and it looks for secrets and personal data. Use a comma or a full stop where you'd put a long dash. Run `npm run links` if you added a web link.

Text files only, please. Screenshots can show more than you meant to share.

## A recipe step is wrong

Tell us your iOS version, your country, and what the screen said. For missed taps, a count helps: how many you made, how many landed, and how many had no amount.
