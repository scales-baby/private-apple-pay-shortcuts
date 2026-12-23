# Read bank alerts in Shortcuts

Bank alerts can cover what taps miss, such as online orders and physical cards. They also share a channel with one-time codes, so this recipe checks for those first.

For PayNow in Singapore, the [email setup](../docs/singapore-paynow-setup.md) is shorter.

Treat it as an extra. If you log taps and alerts for the same card, you'll get two lines for one purchase. Use one or the other for each card.

## Choose a trigger

| Your phone | Trigger | Know this first |
|---|---|---|
| iOS 27 | **Notifications**, from your bank's app | It can miss some. [One developer's test](https://developer.apple.com/forums/thread/852334) caught 7 of 10 sent quickly, and another person got none from bank transfers. |
| iOS 26 | **Message**, with **Message Contains** set to a phrase from your bank's alerts, such as `card ending` | Text messages only. It can't see notifications from bank apps. |

First, turn on alerts for every purchase in your bank's app. Some banks only alert you above a set amount.

**Your bank's app may send codes through the same notifications.** Shortcuts will see those messages too. Don't add an action that saves or shows the message before the two checks in steps 3 to 6.

## The actions

Rename each result as you go. Two steps both produce "Updated Text", and picking the wrong one would save the whole message.

| # | Action | Set it to | Rename the result |
|---|---|---|---|
| 1 | **Text** | iOS 27: **Shortcut Input › Body**, not the whole notification. iOS 26: the message content. | |
| 2 | **Replace Text**, Regular Expression on | In step 1, find the **emoji** pattern, replace with nothing | Message |
| 3 | **Match Text** | The **codes** pattern, in **Message** | |
| 4 | **If** Matches has any value | **Stop This Shortcut**, then End If | |
| 5 | **Match Text** | The **not a spend** pattern, in **Message** | |
| 6 | **If** Matches has any value | **Stop This Shortcut**, then End If | |
| 7 | **Match Text** | Your **bank's** pattern, in **Message** | Spend |
| 8 | **If** Spend has no value | **Stop This Shortcut**, then End If | |
| 9 | **Get Group from Matched Text** | Group 1 of **Spend** | Currency |
| 10 | **Get Group from Matched Text** | Group 2 of **Spend** | Amount |
| 11 | **Get Group from Matched Text** | Group 3 of **Spend** | |
| 12 | **Replace Text**, Regular Expression on | In step 11, find the **clean** pattern, replace with nothing | Shop |
| 13 | **Format Date** | Current Date, custom format `yyyy-MM-dd HH:mm` | |
| 14 | **Text** | `[Formatted Date],"[Shop]","[Currency] [Amount]","alert"` | |
| 15 | **Append to Text File** | Step 14, path `Spending/alerts.csv`, Make New Line on | |

For step 15, choose a folder under **On My iPhone** if yours offers one. iCloud Drive works too, but then Apple's servers hold a copy.

On iOS 27, open **Privacy** in the shortcut's info screen and turn on **Allow Running When Locked**. On iOS 26, choose **Run Immediately**.

## The patterns

Copy each one whole, on a single line. The test suite reads them from this page and runs them against the sample messages.

**Emoji**

<!-- pattern: emoji -->
```text
[\p{Extended_Pictographic}️]
```

**Codes**: stops on code words, sign-ins and approval requests. It also stops on any unexplained run of four or more digits, on mixed codes like `KX7Q2M`, and on accents and other alphabets, which can disguise a code.

<!-- pattern: codes -->
```text
(?i)[^ -~\r\n£€’]|[a-z]{0,4}(?<![a-z])[o0][^a-z0-9]{0,6}t[^a-z0-9]{0,6}ps?(?![a-z])|otps?(?![a-z])|(?<![a-z])one[^a-z0-9]{0,3}time|single.?use|p[^a-z0-9]?[a@4][^a-z0-9]?s[^a-z0-9]?s[^a-z0-9]{0,3}(?:w[^a-z0-9]?[o0][^a-z0-9]?r|c[o0]de|phrase|key)|c[o0]d[e3]s?(?![a-z])|(?<![a-z])(?:kod[eiu]?|pin|tac|cvv|cvc|csc|mfa|2fa)(?![a-z])|(?<![a-z0-9])(?:c[^a-z0-9]{1,3}[o0][^a-z0-9]{1,3}d|p[^a-z0-9]{1,3}i[^a-z0-9]{1,3}n|t[^a-z0-9]{1,3}a[^a-z0-9]{1,3}c)(?![a-z])|(?:two|2|multi).?(?:factor|step)|3.?d.?secure|(?:security|confirmation|activation|secret|signing|temporary|challenge) (?:number|no|digits)|authenticat|verif|authori[sz](?:ation|ing)|approv(?:e|al)(?![a-z])|(?<!not )(?<!n.t )(?<!not make or )(?<![a-z])authori[sz]e(?![a-z])|(?:do not|don.?t|never)(?: ever)? (?:share|disclose|reveal|forward|give|tell|send)|(?<![a-z])to (?:complete|confirm|finish|proceed|continue)|(?:valid|expir)[^.]{0,20}[0-9] ?(?:min|sec)|(?<![a-z])(?:log|sign)(?:ged|ging|ing)?[^a-z0-9]?(?:in|on with)(?![a-z])|codice|senha|mot de passe|kennwort|sandi|jangan|(?:call|us at) [0-9](?:[ -]?[0-9]){3,5}(?![ -]?[0-9])|(?<![0-9.,:/+])(?<!(?:ending|acct) )(?<!(?:call|us at|[+][0-9]{1,3}) [0-9 -]{0,14})(?!20[0-9]{2}(?![0-9]))[0-9](?:(?:[^a-z0-9:/,.]{0,3}| : )[0-9]){3,}(?![0-9]|[.:][0-9]{2})|(?<![a-z0-9])(?=[a-z0-9]{5})[a-z]*[0-9]+[a-z]+[0-9]
```

**Not a spend**: stops on declines, refunds, incoming money and payments still waiting for you.

<!-- pattern: not a spend -->
```text
(?i)declined|unsuccessful|rejected|failed|blocked|denied|voided|cancell?ed|revers(?:ed|al)|refund|credited|received|(?:was|were|been|is) not |not successful|could not be|will be|reply|tap to|to allow|waiting|needs? your|is this you|open [a-z]+ to
```

**DBS, OCBC and UOB**

<!-- pattern: singapore -->
```text
(?i)^(?:(?:transaction alert|dear [a-z/ ]{2,30}|dbs|posb|ocbc|uob)(?: alert)? ?[:,-] ?){0,3}(?:a transaction of|your [a-z0-9/ ]{3,40} ending [0-9]{4} was (?:used for|charged)|you have sent|you made a paynow transfer of) (S\$|US\$|AU?\$|CA?\$|HK\$|NZ\$|NT\$|£|€|RM|SGD|USD|MYR|THB|IDR|JPY|KRW|TWD|HKD|CNY|PHP|VND|INR|AUD|NZD|GBP|EUR|CHF|CAD) ?(?!0+\.00)([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]{1,6}\.[0-9]{2}|[0-9]{1,2},[0-9]{3}|[0-9]{1,3})(?![0-9,.])(?: was made with your [a-z/ ]{3,40} ending [0-9]{4})?(?: on [0-9][^\n]{2,24}?)?(?: via paynow)? (?:at|to) ([^\n]{2,60}?)(?=,? if you |\.?$|\.?\n| on [0-9]{1,2}(?:/| ?[a-z]{3}(?![a-z]))|\. (?:if|call|not|please)|(?<! st)(?<! dr)(?<! mr)(?<! mrs)(?<! co)(?<! pte)(?<![ .][a-z])\. )
```

**Chase**

<!-- pattern: chase -->
```text
(?i)^(?:chase[^:\n]{0,50}: ?)?you(?:r| made an?) (\$)(?!0+\.00)([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]{1,6}\.[0-9]{2}|[0-9]{1,2},[0-9]{3}|[0-9]{1,3})(?![0-9,.]) (?:debit card )?transaction (?:with|to) ([^\n]{2,60}?) on [a-z0-9]
```

**Monzo**

<!-- pattern: monzo -->
```text
(?i)^(?:monzo: ?)?(?:you (?:spent|paid|sent) )?(£|€|US\$)(?!0+\.00)([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]{1,6}\.[0-9]{2}|[0-9]{1,2},[0-9]{3}|[0-9]{1,3})(?![0-9,.]) (?:spent )?(?:at|to) ([^\n]{2,60}?)(?=,? if you |\.?$|\.?\n| on [0-9]{1,2}(?:/| ?[a-z]{3}(?![a-z]))|\. (?:if|call|not|please)|(?<! st)(?<! dr)(?<! mr)(?<! mrs)(?<! co)(?<! pte)(?<![ .][a-z])\. )
```

**Clean**: removes quote marks that would break the line, and symbols that a spreadsheet could run as a formula.

<!-- pattern: clean -->
```text
^[\s"=+@-]+|["\r\n]
```

## Test it without a purchase

Make a copy of the shortcut that starts with a **Text** action holding one of these, then press play:

| Text | What should happen |
|---|---|
| `Your OTP for SGD 12.50 at SAMPLE BOOKS is 482913.` | Nothing |
| `Your UOB Card ending 1234 was charged SGD 12.50 at SAMPLE BOOKS. 482913` | Nothing |
| `Your UOB Card ending 1234 was charged SGD 12.50 at SAMPLE BOOKS.` | One new line in the file |

Get the first two right before you switch the automation on.

## Limits

- **Some real purchases are skipped.** Shop names with accents, long store numbers, or words like CODE trip the first check. The [full parser](../README.md#for-developers) handles more of these.
- **DBS alerts laid out as a list aren't read,** where Amount and To are on separate lines.
- **Your bank's wording may differ** from our samples. If an alert isn't read, [send us a rewritten one](../CONTRIBUTING.md).
- **No list of patterns catches every possible code.** If your bank offers in-app approval, use that instead of codes.
