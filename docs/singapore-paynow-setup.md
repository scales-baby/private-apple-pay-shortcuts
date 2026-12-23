# Log PayNow Payments in Singapore

PayNow doesn't go through Apple Wallet, so a tap automation never sees it. Your bank can email you about it, though, and your iPhone can read that email and log the payment. After setup there's nothing to tap at checkout.

It works with alert emails from **DBS and POSB**, **PayLah!**, **UOB** and **OCBC**. Allow about 3 minutes for one bank, once its emails reach your iPhone.

**You need:** iOS 17 or later, and the email address your bank uses, set up in Apple's **Mail** app.

## What stays private

- Everything runs on your iPhone. There's no bank login, and no email is forwarded anywhere.
- The shortcut keeps the amount and the name. It doesn't save the email.
- One-time codes and incoming PayNow money are skipped.
- A note or file in iCloud is copied to Apple's servers. Choose **On My iPhone** to avoid that.

## Check that your bank emails you

Find an email about a PayNow payment you already made. If there isn't one, the amount may have been too small. Banks only send alerts above a set amount.

| App | Alerts start at | Where to change it |
|---|---|---|
| DBS and POSB digibank | [S$100 for transfers](https://www.dbs.com.sg/personal/support/bank-ibanking-notification-alerts.html) | More › App & Security Settings › Manage Notifications › Accounts |
| PayLah! | [The amount you set. S$0 covers every payment.](https://www.dbs.com.sg/personal/support/bank-ssb-paylah-manage-notifications.html) | More › Settings › Manage Notifications › Outgoing Payments |
| UOB TMRW | [S$100 for transfers and QR payments](https://www.uob.com.sg/personal/digital-banking/pib/changes-to-sms-alerts.page) | Services › Manage Notifications |
| OCBC | [Emails are on by default](https://www.ocbc.com/personal-banking/help-and-support/digital-banking/mobilepush) | Internet Banking › Customer Service › Manage e-Alerts |

At the default S$100, a S$5 lunch sends no email, so nothing gets logged. Lower the amount if your bank lets you, and keep email switched on.

## Start the automation

Make one automation for each bank. PayLah! needs its own too, because its emails come from a different address.

1. Open **Shortcuts**.
   - **iOS 27:** create a new shortcut, tap **Edit**, then **Automation**.
   - **iOS 17 to 26:** tap the **Automation** tab, then **+**.
2. Choose **Email**.
3. Fill in **Sender** and **Subject Contains**. Copy both from the email you found, and use the table below to check them.
4. Let it run without asking.
   - **iOS 27:** open the shortcut's info screen, tap **Privacy**, and turn on **Allow Running When Locked**.
   - **iOS 17 to 26:** choose **Run Immediately**, tap **Next**, then **New Blank Automation** or **Create New Shortcut**, whichever you see.

| Bank | Sender | Subject Contains |
|---|---|---|
| DBS and POSB | `ibanking.alert`, at dbs.com | `iBanking Alerts` |
| PayLah! | `paylah.alert`, at dbs.com | `Transaction Alerts` |
| UOB | `unialerts`, at uobgroup.com | `Notification Alerts` |
| OCBC | `notifications`, at ocbc.com | `PayNow transfer made` |

These come from other people's open-source projects, so trust your own email over this table. Menu names can shift between updates too.

## Add the actions

| # | Action | Set it to | Rename the result |
|---|---|---|---|
| 1 | **Text** | **Shortcut Input › Content** | Message |
| 2 | **Match Text** | The **stop** pattern, in **Message** | |
| 3 | **If** Matches has any value | **Stop This Shortcut**, then End If | |
| 4 | **Match Text** | Your **bank's** pattern, in **Message** | Payment |
| 5 | **If** Payment has no value | **Stop This Shortcut**, then End If | |
| 6 | **Get Group from Matched Text** | Group 1 of **Payment** | |
| 7 | **Replace Text** | In step 6, find `,` and replace with nothing | Amount |
| 8 | **Get Group from Matched Text** | Group 2 of **Payment** | Name |
| 9 | One of the three endings below | | |

To insert **Shortcut Input › Content**, tap the text field, choose **Select Variable**, tap **Shortcut Input**, then tap it again and pick **Content**.

Don't add anything that saves or shows the message before step 5.

### Save to Notes

Make a note called **PayNow** first. Then add two actions:

1. **Text**, holding this line:

   ```text
   [Current Date] | [Name] | SGD [Amount]
   ```

2. **Append Text to Note**, which some versions call **Append to Note**. Pass it the text and choose **PayNow**.

### Save to a CSV file

1. **Replace Text** with Regular Expression on. In **Name**, find the **clean** pattern, replace with nothing.
2. **Format Date**: Current Date, custom format `yyyy-MM-dd HH:mm`.
3. **Text**, holding this line:

   ```text
   [Formatted Date],"[Updated Text]","SGD [Amount]","PayNow"
   ```

4. **Append to Text File**: path `Spending/paynow.csv`, Make New Line on.

The **clean** pattern removes quote marks that would break the line, and symbols that a spreadsheet could run as a formula:

<!-- pattern: clean -->
```text
^[\s"=+@-]+|["\r\n]
```

### Send to Hoard

[Hoard](https://hoard.scales.baby) is our own app: a free iPhone budgeting app from the same maker as this repo. You don't need it for anything else here. Pick one:

- **Log it straight away.** Add Hoard's **Log a Spend** action. Set **Amount** to the Amount from step 7, and choose a pouch, which is a spending category. This needs no taps.
- **Check it first.** Add **Open URLs** with the address below. It opens Hoard with the amount filled in, so your iPhone has to be unlocked.

  ```text
  hoard://add?amount=[Amount]
  ```

Hoard gets the amount, not the name. It reads every amount as your home currency, so use this only if that's SGD.

A PayNow transfer isn't always spending. It might be rent, your half of dinner, or money moved to your own account at another bank. If you send a lot of those, check first.

## The patterns

Copy each one whole, on a single line. The test suite reads them from this page and runs them against the sample emails.

**Stop**: one-time codes, incoming money, and payments that failed or haven't happened yet.

<!-- pattern: PayNow stop -->
```text
(?i)(?<![a-z])(?:otp|one[ -]?time|passcode|password|verification)(?![a-z])|security\s+code|you(?:\s+have|.ve)?\s+received|credited|declined|unsuccessful|(?<![a-z])(?:failed|rejected|refund(?:ed)?|revers(?:ed|al)|cancell?ed|pending|scheduled|future-dated|top[ -]?up)(?![a-z])
```

**DBS, POSB and PayLah!**

<!-- pattern: DBS and POSB email -->
```text
(?i)we\s+refer\s+to\s+(?:your|an?)\s+(?:paynow|paylah!)(?:\s+scan\s+&\s+pay)?(?:\s+transfer)?\s+dated\s[^\n.]{3,20}\.\s+we\s+are\s+pleased\s+to\s+confirm\s+that\s+the\s+transaction\s+was\s+completed\.?\s+date\s+&\s+time\s*:[^:]{4,24}:[0-9]{2}[^:0-9]{0,24}amount\s*:\s*(?:SGD|S\$)\s*([0-9][0-9,]*\.[0-9]{2})\s+from\s*:[^:]{2,90}?\sto\s*:\s*(?=\S)(?!paylah!|(?:your|my)\s[^\n]{0,30}account)((?:(?!\s*[0-9](?:[^\p{L}\p{N}]{0,3}[0-9]){3}|\s*\(|\s+if\s+unauth|\s+to\s+view\s)[^\n]){2,60})
```

**UOB**

<!-- pattern: UOB email -->
```text
(?i)you\s+made\s+a\s+paynow\s+transfer\s+of\s+(?:SGD|S\$)\s*([0-9][0-9,]*\.[0-9]{2})\s+to\s+((?:(?!\s*[0-9](?:[^\p{L}\p{N}]{0,3}[0-9]){3}|\s*\(|\s+on\s+your\s+a/c|\s+at\s+[0-9]{1,2}:)[\s\S]){2,60})(?=\s*\(|\s+on\s+your\s+a/c|\s+at\s+[0-9]{1,2}:)
```

**OCBC**

<!-- pattern: OCBC email -->
```text
(?i)(?=the\s+following\s+paynow[\s\S]{0,400}?\samount[\s|]*:\s*(?:SGD|S\$)\s*([0-9][0-9,]*\.[0-9]{2}))the\s+following\s+paynow\s+transfer\s+has\s+been\s+made\s+to\s+((?:(?!\s*[0-9](?:[^\p{L}\p{N}]{0,3}[0-9]){3}|\s+using\s|\.\s)[^\n]){2,60})
```

## Test it in 30 seconds

You don't need to send any money.

1. In the automation, add your own email address to **Sender**.
2. Email yourself the sample for your bank. Use the same subject as your bank, and paste the sample as the message.
3. When it arrives, look for a new line: SGD 1.23, SAMPLE KOPI. Delete it.
4. Email yourself the **incoming** sample. Nothing should be logged.
5. Take your own address back out of **Sender**.

The email itself may take a few minutes to arrive. Then check the first real payment too, because these samples are ours and not your bank's.

**DBS, POSB and PayLah!**

<!-- sample: DBS -->
```text
We refer to your PAYNOW dated 10 Dec. We are pleased to confirm that the transaction was completed.
Date & Time: 10 Dec 14:32 (SGT)
Amount: SGD1.23
From: Sample Account A/C ending 1234
To: SAMPLE KOPI (UEN ending 123A)
```

**UOB**

<!-- sample: UOB -->
```text
You made a PayNow transfer of SGD 1.23 to SAMPLE KOPI (UEN ending 123A) on your a/c ending 1234 at 2:32PM SGT, 10 Dec 26.
```

**OCBC**

<!-- sample: OCBC -->
```text
The following PayNow transfer has been made to SAMPLE KOPI using their Unique Entity Number (UEN) 000000000A.
Date : 10 Dec 2026
Time : 14:32 PM SGT
Amount : SGD 1.23
```

**Incoming**

<!-- sample: incoming -->
```text
You have received SGD 1.23 via PayNow on 10 Dec 2026 14:32 SGT.
From: ALEX DEMO
```

## If a payment isn't logged

| What you see | Try this |
|---|---|
| No email from the bank | The payment was below your alert amount, or email alerts are off. |
| The email came, but nothing ran | Compare **Sender** and **Subject Contains** with the real email. Check that the account is in Apple's Mail app. |
| It ran late | Mail collects some accounts on a schedule. Look under **Fetch New Data** in [Mail's settings](https://support.apple.com/en-ie/102578). |
| It ran, but logged nothing | Your bank's wording may have changed. [Send us a rewritten copy](../CONTRIBUTING.md), never the real one. |
| Two lines for one payment | Look for a second automation, another iPhone, or a [bank alert recipe](../recipes/bank-alerts.md) reading the same payment. |
| Two emails arrived together, one line | Only the first may be read. Add the other by hand. |

## Limits

- **Wording can change.** The patterns follow email layouts found in several open-source projects. We haven't checked them against every bank, account type or iOS version, and a bank can reword its emails at any time.
- **PayNow and PayLah! only.** NETS QR, FAST transfers, bill payments and overseas PayNow aren't read. OCBC emails that mention PayNow-VPA aren't either.
- **Hidden names stay hidden.** Some banks print `AXXX DXXX` for a person, and that's what you'll see.
- **Your own transfers look like spending.** The shortcut skips PayLah! top-ups, but it can't tell that an account at another bank is yours.
- **The logged time is when the email arrived.**

## For developers

[paynow.ts](../typescript/paynow.ts) and [PayNowEmailParser.swift](../swift/Sources/BankAlertParser/PayNowEmailParser.swift) read the same emails with stricter checks. They also return the time and the bank's reference. [duplicates.ts](../typescript/duplicates.ts) and [Duplicates.swift](../swift/Sources/BankAlertParser/Duplicates.swift) spot a payment you've already logged. The [README](../README.md#paynow-emails) shows how to use them.

Bank details were checked on 24 December 2026 and can change. This project isn't affiliated with Apple or any bank named here.
