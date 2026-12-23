# Log Apple Pay taps on iOS 27

On iOS 27 the automation lives inside the shortcut, so you build one thing and can share it. Allow about ten minutes.

You'll end up with `Spending/taps.csv`, with one line per tap.

Menu names can shift between updates. If yours differ, look for the closest match.

## 1. Make the shortcut

1. Open **Shortcuts** and create a new shortcut. Name it **Log a Tap**.
2. Tap **Edit**, then **Automation**.
3. Choose the payment card trigger. Apple's guide calls it **Transaction**. If your list uses another name, its description starts with **When I tap**.
4. Choose the cards you pay with.
5. If you see a list of categories, untick **Transport**. Gates often have no price when you tap.
6. Open the shortcut's info screen, tap **Privacy**, and turn on **Allow Running When Locked**.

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

## 3. Test it with a real purchase

Buy something small with one of the cards. Then open the **Files** app and look in the folder you chose. If you didn't choose one, try iCloud Drive › Shortcuts › Spending.

Pressing play only checks that the file gets written. There's no payment behind it, so it adds a `CHECK` line with no shop. Delete that line.

If nothing arrived, see [Fix a tap that didn't land](#fix-a-tap-that-didnt-land).

## Share it

Apple says [automations now travel with shared shortcuts](https://support.apple.com/en-us/149045).

1. Look through every action for your own names or notes. The person you send it to can see them.
2. Share the shortcut and choose **Copy iCloud Link**.
3. Open the link on another phone and check what it shows.

Tell the person on the other end:

- **Expect it to arrive switched off.** [App makers report this](https://www.cashjot.com/blog/apple-pay-expense-tracking) for shared shortcuts. Open it, find the trigger, and turn on **Automation**.
- Choose your own cards.
- Do the coffee test.

If you use two devices, Apple says a synced automation [arrives disabled on the second one](https://support.apple.com/guide/shortcuts/intro-to-automation-shortcuts-apd690170742/ios). Leave it that way, or a tap might be logged twice.

There's no ready-made link in this repo. Building it yourself means you've seen every step it takes.

## Fix a tap that didn't land

| What you see | Try this |
|---|---|
| Nothing at all | Check that Automation is on and the card is selected. |
| It works unlocked but not locked | Turn on **Allow Running When Locked**. |
| Every field is empty | The variables aren't connected to **Shortcut Input**. Set them again. |
| `CHECK` in place of the amount | The payment details arrived late or not at all. Type it in. |
| It times out | [Others see this too](https://developer.apple.com/forums/thread/765516), and it can depend on the card. Try another card to compare. |
| Two lines for one purchase | Look for a second copy of the automation, or one on another device. |
| Shop name looks odd | It's the name the shop registered with its card processor. |

## What it can't see

Online and in-app payments, physical cards, cash, and transfers. [Bank alerts](bank-alerts.md) can cover some of those.
