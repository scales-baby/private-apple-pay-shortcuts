# Log Apple Pay taps on iOS 26

On iOS 26 the automation doesn't travel with a shared shortcut, so each person builds it by hand. Allow about fifteen minutes.

You'll end up with `Spending/taps.csv`, with one line per tap.

Menu names can shift between updates. If yours differ, look for the closest match.

## 1. Make the trigger

1. Open **Shortcuts** and tap the **Automation** tab.
2. Tap **+** to start a new automation.
3. Choose the payment card trigger. Apple's guide calls it **Transaction**. Some iOS 26 phones list it under another name, so look for a description that starts with **When I tap**.
4. Tick the cards you pay with.
5. If you see a list of categories, untick **Transport**. Gates often have no price when you tap.
6. Choose **Run Immediately**, so it doesn't ask each time.
7. Tap **Next**, then **New Blank Automation** or **Create New Shortcut**, whichever you see.

## 2. Add the actions

Add these in order.

| # | Action | Set it to |
|---|---|---|
| 1 | **Format Date** | Current Date, custom format `yyyy-MM-dd HH:mm` |
| 2 | **Replace Text** | In **Shortcut Input › Merchant**, turn on Regular Expression, find the **clean** pattern below, replace with nothing |
| 3 | **If** | **Shortcut Input › Amount** has any value |
| 4 | **Text**, inside If | **Shortcut Input › Amount** |
| 5 | **Text**, inside Otherwise | `CHECK` |
| 6 | **Text**, after End If | The line below |
| 7 | **Append to Text File** | The text from step 6, path `Spending/taps.csv`, Make New Line on |

To insert **Shortcut Input › Merchant**, tap the field, choose **Select Variable**, tap **Shortcut Input**, then tap it again and pick **Merchant**. Amount and card work the same way.

For step 6, type the commas and quotes, and insert the variables:

```text
[Formatted Date],"[Updated Text]","[If Result]","[Shortcut Input › Card or Pass]"
```

The **clean** pattern removes quote marks that would break the line, and symbols that a spreadsheet could run as a formula:

<!-- pattern: clean -->
```text
^[\s"=+@-]+|["\r\n]
```

For step 7, choose a folder under **On My iPhone** if yours offers one. iCloud Drive works too, but then Apple's servers hold a copy.

Tap **Done**.

## 3. Test it with a real purchase

Buy something small with one of the cards. Then open the **Files** app and look in the folder you chose. If you didn't choose one, try iCloud Drive › Shortcuts › Spending.

Pressing play only checks that the file gets written. There's no payment behind it, so it adds a `CHECK` line with no shop. Delete that line.

## Fix a tap that didn't land

| What you see | Try this |
|---|---|
| Nothing at all | Check that the automation is on, the card is ticked, and **Run Immediately** is chosen. |
| It asks before running | Open the automation and choose **Run Immediately**. |
| Every field is empty | The variables aren't connected to **Shortcut Input**. Set them again. |
| `CHECK` in place of the amount | The payment details arrived late or not at all. Type it in. |
| It times out | [Others see this too](https://developer.apple.com/forums/thread/765516), and it can depend on the card. Try another card to compare. |

## Moving to iOS 27

Once the [iOS 27 version](ios-27-shared-automation.md) works, delete this one. Running both logs every tap twice.

## What it can't see

Online and in-app payments, physical cards, cash, and transfers. [Bank alerts](bank-alerts.md) can cover some of those.
