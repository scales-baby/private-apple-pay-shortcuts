# Private Apple Pay & Bank Alert Expense Parsing (Zero Bank Logins, 100% On-Device)

[![Release](https://img.shields.io/github/v/release/scales-baby/private-apple-pay-shortcuts)](https://github.com/scales-baby/private-apple-pay-shortcuts/releases/latest)
[![Tests](https://github.com/scales-baby/private-apple-pay-shortcuts/actions/workflows/test.yml/badge.svg)](https://github.com/scales-baby/private-apple-pay-shortcuts/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

Log your Apple Pay taps to a file you own, using only Apple's Shortcuts app. No bank password, no account, no server. It stays on your phone if you save the file there. iCloud Drive is optional.

In Singapore, you can also log PayNow payments from your bank's alert emails.

If you write code, there's also a small bank alert parser in TypeScript and Swift. It throws one-time codes away before it reads anything else, and it comes with test messages so you can check that yourself.

**Rather use an app?** [**Get Hoard on the App Store**](https://apps.apple.com/app/id6787685706?pt=127315375&ct=github-shortcuts&mt=8), our calm budgeting app for iPhone. It's free to download, with no account and no bank login. See more at [hoard.scales.baby](https://hoard.scales.baby), or start with [moving on from Seedly](https://hoard.scales.baby/seedly-alternative) if you tracked your spending there.

## New in v1.2.0: PayNow in Singapore

A tap automation never sees PayNow. Your bank can email you about it, though, and your iPhone can log the payment from that email, with nothing to tap at checkout. [Set it up here.](docs/singapore-paynow-setup.md)

- **Banks:** alert emails from DBS, POSB, PayLah!, UOB and OCBC.
- **Saves to:** Apple Notes, a CSV file or Hoard.
- **Skips:** incoming money, one-time codes, scheduled payments and PayLah! top-ups.
- **For developers:** a [PayNow email parser](#paynow-emails) in TypeScript and Swift, with a duplicate check. All 363 Node tests and 13 Swift tests pass.

Banks only email you above a set amount. At DBS, POSB and UOB, transfer alerts start at S$100, so [lower it if you can](docs/singapore-paynow-setup.md#check-that-your-bank-emails-you). Our sample emails are made up, so check your first real payment.

## Pick your path

| You want to | Go to |
|---|---|
| Start with your country: Singapore, US, UK or Australia | [5-minute setup guide](guides/singapore-and-global-banks.md) |
| Log PayNow from DBS, POSB, PayLah!, UOB or OCBC | [PayNow setup](docs/singapore-paynow-setup.md) |
| Send taps to a budgeting app instead of a file | [Hoard setup](guides/singapore-and-global-banks.md#send-to-hoard). Hoard is our own app. |
| Log taps on iOS 27 | [iOS 27 recipe](recipes/ios-27-shared-automation.md) |
| Log taps on iOS 26 | [iOS 26 recipe](recipes/ios-26-hand-built.md) |
| Catch online and physical card spending too | [Bank alert recipe](recipes/bank-alerts.md) |
| Use the parser in your own app | [For developers](#for-developers) |

The iOS recipes give you a plain CSV that opens in Numbers or Excel:

```csv
2026-12-23 09:14,"SAMPLE KOPI","S$4.20","Everyday Card"
2026-12-23 12:40,"DEMO NOODLES","CHECK","Everyday Card"
```

`CHECK` means the tap arrived without an amount. Fill it in by hand.

## What taps miss

The automation runs when you tap your iPhone to pay. That's all it sees.

| Payment | Logged? |
|---|---|
| Apple Pay in a shop, tapped with your iPhone | Usually |
| Apple Pay online or inside an app | No |
| Physical card, even the same card | No |
| Card number typed into a website | No |
| PayNow in Singapore | No, but [your bank's emails can cover it](docs/singapore-paynow-setup.md) |
| Cash and other bank transfers | No |
| Bus and train gates | Leave them out. The fare often isn't known when you tap. |
| Tapped with an Apple Watch | Don't count on it. Test yours. |
| Refunds | Don't count on it. Enter them by hand. |
| Declined taps | Can be logged by mistake. [One developer reports this.](https://developer.apple.com/forums/thread/765516) |

Some taps also arrive late, or without an amount. Compare the file with your statement once a month.

## How it compares

| | This repo | Bank sync with consent | Password-based scrapers |
|---|---|---|---|
| Your bank password | Never asked for | Typed on your bank's own page | Typed into someone else's page |
| Who holds your transactions | You | You, the app and its data provider | You, the app and its data provider |
| Online and physical cards | Only through bank alerts | Yes | Yes |
| Past transactions | No | Usually | Usually |
| Setup | 5 to 15 minutes by hand | A few taps | A few taps |
| What breaks it | Late or missing payment details, or a change by Apple or your bank | Consent runs out | Your bank changes its site or blocks the login |

Bank sync catches more and takes less work. Many banks now offer the consent version, which doesn't share your password. This repo is for people who'd rather not connect anything, or whose bank gives them no good option.

## What "on-device" means here

- The recipes use only Apple's built-in actions. None of them contacts a web address.
- A file saved under **On My iPhone** stays on the phone, apart from your own device backups.
- A file saved in **iCloud Drive** is copied to Apple's servers. That's handy, but it isn't strictly on-device.
- The parser does no networking and no logging, and it uses no third-party packages.

## Troubleshooting and privacy FAQ

### Can Shortcuts see my card number or bank password?

These recipes never ask for or handle either one. The tap trigger offers the card's name, the shop and the amount. We know of no card number field, though Apple doesn't publish the full list. You never type a bank password, because nothing here connects to a bank.

Apple says it [doesn't store your original card number](https://support.apple.com/en-us/101554), and that shops [never receive it](https://support.apple.com/guide/iphone/make-purchases-with-apple-pay-iphbd4cf42b4/ios).

The optional [bank alert recipe](recipes/bank-alerts.md) is different. It reads the alert's text, which can include the last four digits of your card, so it checks for one-time codes first.

### How do I test it in 30 seconds?

If you built the CSV or Notes version:

1. Turn on Airplane Mode, and check that Wi-Fi is off.
2. Open the automation and press play.
3. Open your file or note. A new line with a blank shop means saving works, even with no connection. Delete that line.
4. Turn Airplane Mode off.

This doesn't test the tap itself. For that, buy one small thing and check again. With Hoard, skip the dry run and go straight to the small purchase.

### How do I check that nothing leaves my phone?

Read the actions. There are only a few, and you added each one. None should be **Get Contents of URL**, or send a message or an email. Then check where you save: iCloud Drive and iCloud Notes are copied to Apple's servers, and **On My iPhone** isn't.

If you use Hoard, its action comes from another app. Your budget can sync through your own iCloud, and Hoard may fetch public exchange rates without sending anything from your budget. The [privacy policy](https://hoard.scales.baby/privacy) has the detail.

### Why didn't my tap show up?

| What you see | Try this |
|---|---|
| Nothing at all | Check that the automation is on, your card is selected, and it can run without asking. |
| It only works unlocked | On iOS 27, turn on **Allow Running When Locked** in the shortcut's **Privacy** screen. |
| Blank or `CHECK` instead of an amount | The payment details came late or not at all. Type it in. If it happens every time in Hoard, [try this fix](guides/singapore-and-global-banks.md#send-to-hoard). |
| The same amount every time | You typed a number into the action. Replace it with **Shortcut Input › Amount**. |
| A PayNow payment is missing | Taps never see PayNow. [Set up the email automation.](docs/singapore-paynow-setup.md#if-a-payment-isnt-logged) |
| Two lines for one purchase | Look for a second automation, another device, or a bank alert for the same card. |
| A bus or train fare is wrong | The fare is often set later. Log it from your statement. |

There's more in the [iOS 27](recipes/ios-27-shared-automation.md#fix-a-tap-that-didnt-land) and [iOS 26](recipes/ios-26-hand-built.md#fix-a-tap-that-didnt-land) recipes.

### What can I do with the numbers?

Hoard, our budgeting app, has free calculators that run in your browser. There's no sign-up, and what you type isn't saved or sent.

- [Can I afford this?](https://hoard.scales.baby/can-i-afford-this) shows what a purchase leaves for each day until payday.
- [Paycheck budget calculator](https://hoard.scales.baby/paycheck-budget-calculator) shows what's safe to spend after bills.

## Prefer an app to a file?

[Hoard](https://hoard.scales.baby) is a calm budgeting app for iPhone, from the same maker as this repo. Your taps can go [straight into it](guides/singapore-and-global-banks.md#send-to-hoard), and it shows what's left after bills and savings. It's free to download, with no account and no bank login.

[**Get Hoard on the App Store**](https://apps.apple.com/app/id6787685706?pt=127315375&ct=github-shortcuts&mt=8)

Used Seedly before? [Here's how to carry on](https://hoard.scales.baby/seedly-alternative) with today's cash and the bills due before payday.

## For developers

Each parser is a single file you can copy: [parser.ts](typescript/parser.ts) or [BankAlertParser.swift](swift/Sources/BankAlertParser/BankAlertParser.swift).

```ts
import { parseBankAlert } from './parser.ts';

parseBankAlert('Your UOB Card ending 1234 was charged SGD 12.50 at SAMPLE BOOKS.');
// { ok: true, spend: { bank: 'UOB', kind: 'card', amount: '12.50',
//   currency: 'SGD', payee: 'SAMPLE BOOKS', cardLast4: '1234' } }

parseBankAlert('Your OTP for SGD 12.50 at SAMPLE BOOKS is 482913.');
// { ok: false, reason: 'security' }
```

```swift
BankAlertParser.parse("You spent £4.50 at Sample Sandwiches", bank: .monzo)
```

Pass the bank when you know which app sent the alert. Some wording doesn't name its bank, and the parser won't guess.

### PayNow emails

[paynow.ts](typescript/paynow.ts) reads PayNow and PayLah! alert emails from DBS, POSB, UOB and OCBC. It needs `parser.ts` beside it. In Swift, [PayNowEmailParser.swift](swift/Sources/BankAlertParser/PayNowEmailParser.swift) needs `BankAlertParser.swift`.

```ts
import { parsePayNowEmail } from './paynow.ts';

parsePayNowEmail({
  subject: 'UOB Personal Internet Banking Notification Alerts',
  body: 'You made a PayNow transfer of SGD 12.50 to SAMPLE KOPI (UEN ending 123A) on your a/c ending 1234 at 2:32PM SGT, 10 Dec 26.',
});
// { ok: true, spend: { bank: 'UOB', kind: 'transfer', amount: '12.50', currency: 'SGD',
//   payee: 'SAMPLE KOPI', cardLast4: null, method: 'PayNow',
//   paidAt: '2026-12-10T14:32+08:00', reference: null } }

parsePayNowEmail({ subject: 'PayNow', body: 'You have received SGD 12.50 via PayNow.' });
// { ok: false, reason: 'not-a-spend' }
```

DBS emails leave out the year. Pass `receivedAt` to get a `paidAt` for them.

[duplicates.ts](typescript/duplicates.ts) checks a payment against what you've already logged, including Apple Pay taps:

| Result | Means | Do |
|---|---|---|
| `same` | Both emails carry the same bank reference | Skip it |
| `possible` | Same amount within 3 minutes | Ask. It might be two coffees. |
| `new` | Neither | Log it |

UOB's emails have no reference, so a repeat of one is only ever `possible`.

### How one-time codes are kept out

1. **Security check.** The whole message is checked first. Any hint of a code, PIN, password or approval request rejects it.
2. **Known wording only.** What's left must match a known alert from its first character. Everything else is rejected.
3. **Digit check.** Four or more digits after the spend reject the message, unless they're a phone number or an amount. Inside a shop name, they're cut out.

A rejection contains a reason and nothing else, so there's no message text to log by accident.

The rules are strict on purpose. A real alert that ends with "never share your PIN" or a reference number is dropped too. You lose one entry, not a code.

### Run the tests

You need Node 22.18 or later. The Swift tests need Xcode or a Swift toolchain. There's nothing to install.

```sh
npm test
swift test
```

Both languages read the same files in [vectors](vectors):

- `otp-rejection.json`: one-time codes, including disguised ones, in several languages
- `spends.json`: alerts that should be read, and the exact result
- `not-a-spend.json`: declines, refunds, pending payments, promotions and unclear amounts
- `paynow-spends.json` and `paynow-ignored.json`: the same for PayNow emails, including incoming money

The tests also drop codes into every position of every sample alert, then check that none reaches the output. The patterns on the bank alert and PayNow pages are tested too.

`npm test` also checks every file in the repo for broken JSON and Markdown, dead links between pages, secrets and personal data. `npm run links` opens each web link.

### What this doesn't prove

- **The sample alerts are made up.** Those marked `public-parser` follow wording found in other open-source parsers. Those marked `illustrative` are our best guess, including every Chase and Monzo sample. Your bank's text may differ.
- **Passing tests cover these cases, not every code a bank could send.** A new phrasing could get past the first check. The other two are there for that, and they can miss too.
- **PayNow emails keep a few known sentences.** Every DBS alert says "please login to digibank", which would normally reject it. The PayNow parser excuses three sentences, matched word for word and with no digits in them.
- **Letters-only codes and unlabelled three-digit codes** can get through if they follow a real spend. If one sits inside the shop name, it would be kept as part of the name.

Found a gap? [Here's how to report it safely.](CONTRIBUTING.md)

## Status

The parser is tested. The Shortcuts steps were written from Apple's guides and public write-ups in December 2026, and haven't been confirmed on every iOS version. Buy one coffee and check the file before you rely on it.

Apple, Apple Pay, iPhone and Shortcuts are trademarks of Apple Inc. This project isn't affiliated with Apple or any bank named here.

[MIT licence](LICENSE)

---

<sub>From the maker of Hoard, a calm iPhone budgeting app with no bank login: [hoard.scales.baby](https://hoard.scales.baby).</sub>
