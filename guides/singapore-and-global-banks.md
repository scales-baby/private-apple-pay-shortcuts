# 5-Minute Setup for Singapore, US, UK and Australian Banks

Catch your contactless iPhone taps without giving anyone your bank login. The automation listens to Apple Wallet, not to your bank, so the steps are the same for every card you can add to Apple Pay.

**You need:** an iPhone on iOS 17 or later, and a card that already works in Apple Pay.

## Pick where your taps go

| Send taps to | Good for | Time |
|---|---|---|
| [Apple Notes](#save-to-notes) | Trying it out | About 5 minutes |
| [Hoard](#send-to-hoard) | Seeing what's left to spend after each tap | About 5 minutes, once Hoard is set up |
| A CSV file, on [iOS 27](../recipes/ios-27-shared-automation.md) or [iOS 26 and earlier](../recipes/ios-26-hand-built.md) | Numbers, Excel, or your own tools | 10 to 15 minutes |

Then read the notes for [Singapore](#singapore), the [United States](#united-states), the [United Kingdom](#united-kingdom) or [Australia](#australia).

## Start the automation

1. Open **Shortcuts**.
   - **iOS 27:** create a new shortcut, tap **Edit**, then **Automation**.
   - **iOS 17 to 26:** tap the **Automation** tab, then **+**.
2. Choose the card tap trigger. It may be called **Transaction** or **Wallet**. Its description starts with **When I tap**.
3. Select the cards you pay with. If you see categories, untick **Transport**.
4. Let it run without asking.
   - **iOS 27:** open the shortcut's info screen, tap **Privacy**, and turn on **Allow Running When Locked**.
   - **iOS 17 to 26:** choose **Run Immediately**, tap **Next**, then **New Blank Automation** or **Create New Shortcut**, whichever you see.

Menu names can shift between updates. If yours differ, look for the closest match.

## Save to Notes

1. In the Notes app, make a note called **Card taps**. To keep it off iCloud, put it under **On My iPhone** if you have that account. Don't lock the note.
2. In your automation, add a **Text** action holding the line below. To insert **Merchant**, tap the text field, choose **Select Variable**, tap **Shortcut Input**, then tap it again and pick **Merchant**. Do the same for **Amount**.

   ```text
   [Current Date] | [Merchant] | [Amount]
   ```

3. Add **Append Text to Note**, which some versions call **Append to Note**. Pass it the text, choose **Card taps**, then tap **Done**.
4. Buy something small, then open the note.

If nothing arrives while the phone is locked, use the CSV recipe instead. We haven't confirmed that Notes accepts text on a locked phone on every iOS version.

## Send to Hoard

[Hoard](https://hoard.scales.baby) is a free iPhone budgeting app from the same maker as this repo. It needs no account and has no bank connection. You don't need it for anything else here.

1. Install [Hoard](https://hoard.scales.baby), set your home currency, and add at least one pouch. A pouch is a spending category, such as food.
2. In your automation, add Hoard's **Log a Spend** action.
3. Tap **Amount**, choose **Shortcut Input**, tap it again and pick **Amount**. Don't type a number, or every tap logs that number.
4. Choose the pouch where most taps on this card belong, then tap **Done**.
5. Buy something small, then open Hoard and check the amount and the pouch.

If the amount is missing, add Apple's **Get Numbers from Input** action before **Log a Spend**. Give it **Shortcut Input › Amount**, and pass its result to **Amount**.

Hoard receives the amount and the pouch. This setup doesn't pass on the shop or the card. Your budget stays on your iPhone and can sync through your own iCloud.

Hoard reads every amount as your home currency, so switch the automation off when you travel. If you log each tap, don't also log the monthly card bill, or the money counts twice. The [full Hoard walkthrough](https://hoard.scales.baby/apple-pay-expense-tracker) covers both.

## Singapore

| Bank | Works in Apple Pay | Card alerts start at | Where to change them |
|---|---|---|---|
| DBS and POSB | [DBS: Visa, Mastercard, and American Express credit cards. POSB: Mastercard](https://support.apple.com/en-sg/102897) | [S$500](https://www.dbs.com.sg/personal/support/bank-ibanking-notification-alerts.html) | digibank: More › App & Security Settings › Manage Notifications › Cards |
| OCBC | [Visa and Mastercard](https://support.apple.com/en-sg/102897) | [S$500](https://www.ocbc.com/personal-banking/help-and-support/digital-banking/mobilepush) | OCBC app: More › Profile & app settings › Manage Notifications › e-Alerts |
| UOB | [Visa and Mastercard](https://www.uob.com.sg/personal/digital-banking/apple-pay.page) | [S$500](https://www.uob.com.sg/personal/cards/services/card-alerts.page) | UOB TMRW: Services › Notification settings |

Your tap automation doesn't depend on these alerts. Lower them if you also want a nudge for online orders and physical cards.

- **PayLah!** The PayLah! wallet pays by QR code, PayNow or online checkout, so there's no Wallet tap to catch. Its [alert emails](../docs/singapore-paynow-setup.md) can be read instead. The separate [DBS TravelLah! Debit Card](https://www.dbs.com.sg/personal/cards/debit-cards/travellah) can go in Apple Pay, and its taps can be caught.
- **TravelLah! overseas.** DBS charges this card in SGD, but a tap abroad may log the local amount, which Hoard would read as SGD. Switch the automation off while you travel. Log the SGD amount from PayLah!, under **View all transactions**.
- **PayNow.** It doesn't go through Wallet either, but your bank's alert emails can log it for you. Here's the [PayNow setup](../docs/singapore-paynow-setup.md).
- **NETS QR.** Log it by hand.
- **Buses and trains.** SimplyGo [works out the fare after you tap](https://simplygo.com.sg/faqs/cards-and-charms/simplygo/contactless-bank-cards/) and can combine several rides into one charge. Log it from your statement.

Hoard also has notes for [DBS and POSB](https://hoard.scales.baby/dbs-expense-tracker) and for [OCBC and UOB](https://hoard.scales.baby/ocbc-uob-expense-tracker).

## United States

- **Restaurant tips.** If you add a tip after you tap, the logged amount may be the total before the tip. Wells Fargo describes the same [gap between pending and final amounts](https://www.wellsfargo.com/help/credit-cards/credit-card-faqs/). Fix it by hand.
- **Fuel pumps.** Paying at the pump often authorises a set amount first. Check the final charge.
- **Online orders.** Taps won't catch these, but alerts can help. Capital One lets you set its [purchase notification to $0](https://www.capitalone.com/learn-grow/privacy-security/capital-one-credit-card-security-features/), so you hear about every purchase. At other banks, look for the lowest amount you can choose.

Chase alerts have a sample pattern in the [bank alert recipe](../recipes/bank-alerts.md).

## United Kingdom

- **Two alerts for one tap.** Monzo says you may get [one from Apple and one from Monzo](https://monzo.com/features/apple-pay). If you log taps, don't log Monzo's alerts for the same card as well.
- **TfL.** Fares are [charged after your day's travel](https://content.tfl.gov.uk/tfl-contactless-cards-and-devices-conditions-of-use.pdf), not at each gate. Log the daily total.
- **Over £100.** Apple Pay has [no fixed £100 limit](https://www.ukfinance.org.uk/policy-and-guidance/guidance/contactless-cards-information), though a shop may set its own. Larger taps can be caught too.

Monzo and [Starling](https://www.starlingbank.com/features/instant-notifications/) both send instant spending notifications, which are handy for checking your log. Monzo alerts have a sample pattern in the [bank alert recipe](../recipes/bank-alerts.md).

## Australia

- **eftpos.** Many debit cards carry eftpos as well as Visa or Mastercard, and [the shop usually picks which one is used](https://support.apple.com/en-au/118269). Westpac says Wallet [doesn't list its eftpos payments](https://www.westpac.com.au/faq/apple-pay-view-trans/). We don't know whether the automation catches them, so test yours at a shop you use often.
- **Opal in Sydney.** The first tap places [a temporary $1 hold](https://transportnsw.info/tickets-fares/contactless-payments/contactless-payments-frequently-asked-questions), not the fare. Log the daily total.
- **Extra fees.** eftpos, Visa and Mastercard surcharges [ended on 1 October 2026](https://www.rba.gov.au/payments-and-infrastructure/review-of-retail-payments-regulation/2026-03/conclusions-paper/faqs/), with some exceptions. Weekend and service fees can still raise a bill.

To check your log, turn on card notifications in your bank's app. [CommBank](https://www.commbank.com.au/digital-banking/transaction-notifications.html), [Westpac](https://www.westpac.com.au/personal-banking/online-banking/making-the-most/notifications/) and [Macquarie](https://www.macquarie.com.au/digital-banking/mobile-payments-and-wearables/apple-pay.html) each explain how.

## Check it once a month

Compare your log with your statement. Taps can arrive late, without an amount, or not at all. Online orders, physical cards, cash and transfers never appear. The README lists [what taps miss](../README.md#what-taps-miss) and [how to fix common problems](../README.md#troubleshooting-and-privacy-faq).

Bank details were checked on 24 December 2026 and can change. The steps haven't been tested with every bank or iOS version. This project isn't affiliated with Apple or any bank or transport operator named here.
