# Private Apple Pay & Bank Alert Expense Parsing (Zero Bank Logins, 100% On-Device)

Log your Apple Pay taps to a file you own, using only Apple's Shortcuts app. No bank password, no account, no server. It stays on your phone if you save the file there. iCloud Drive is optional.

If you write code, there's also a small bank alert parser in TypeScript and Swift. It throws one-time codes away before it reads anything else, and it comes with test messages so you can check that yourself.

## Pick your path

| You want to | Go to |
|---|---|
| Log taps on iOS 27 | [iOS 27 recipe](recipes/ios-27-shared-automation.md) |
| Log taps on iOS 26 | [iOS 26 recipe](recipes/ios-26-hand-built.md) |
| Catch online and physical card spending too | [Bank alert recipe](recipes/bank-alerts.md) |
| Use the parser in your own app | [For developers](#for-developers) |

The result is a plain CSV that opens in Numbers or Excel:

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
| Cash and bank transfers | No |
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
| Setup | 10 to 15 minutes by hand | A few taps | A few taps |
| What breaks it | Late or missing payment details, or a change by Apple or your bank | Consent runs out | Your bank changes its site or blocks the login |

Bank sync catches more and takes less work. Many banks now offer the consent version, which doesn't share your password. This repo is for people who'd rather not connect anything, or whose bank gives them no good option.

## What "on-device" means here

- The recipes use only Apple's built-in actions. None of them contacts a web address.
- A file saved under **On My iPhone** stays on the phone, apart from your own device backups.
- A file saved in **iCloud Drive** is copied to Apple's servers. That's handy, but it isn't strictly on-device.
- The parser does no networking and no logging, and it uses no third-party packages.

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

The tests also drop codes into every position of every sample alert, then check that none reaches the output. The patterns on the bank alert page are tested too.

### What this doesn't prove

- **The sample alerts are made up.** Those marked `public-parser` follow wording found in other open-source parsers. Those marked `illustrative` are our best guess, including every Chase and Monzo sample. Your bank's text may differ.
- **Passing tests cover these cases, not every code a bank could send.** A new phrasing could get past the first check. The other two are there for that, and they can miss too.
- **Letters-only codes and unlabelled three-digit codes** can get through if they follow a real spend. If one sits inside the shop name, it would be kept as part of the name.

Found a gap? [Here's how to report it safely.](CONTRIBUTING.md)

## Status

The parser is tested. The Shortcuts steps were written from Apple's guides and public write-ups in December 2026, and haven't been confirmed on every iOS version. Buy one coffee and check the file before you rely on it.

Apple, Apple Pay, iPhone and Shortcuts are trademarks of Apple Inc. This project isn't affiliated with Apple or any bank named here.

[MIT licence](LICENSE)

---

<sub>Maintained by the maker of Hoard, a calm, no-bank-login iPhone budgeting app at [hoard.scales.baby](https://hoard.scales.baby).</sub>
