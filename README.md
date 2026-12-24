# Expense Tracker

Record daily expenses by picking from dropdowns or typing them. All amounts are in ₹. Built with Next.js, with Firebase for sign-in and storage.

Open the app: https://expense-tracker-0i0n.netlify.app

On the Home tab, pick what you spent on and how you paid, then enter the amount. **Type it instead** switches to a text box that takes several expenses at once:

```
CC 450 groceries, GPay 120 auto, Cash 60 tea
```

The Home tab shows what was added, today's total, and what you spent this month as CC | GPay | Cash | Total. **Who owes me** lists everyone who still has to pay you back.

| Tab | What it shows |
| --- | --- |
| Home | Totals, the form for adding expenses, who owes you, and recent entries |
| Entries | Every entry by day, with search, a payment type filter and the delete history |
| Report | Charts, categories, highest day, biggest expenses and the day-by-day table |
| Months | Closed months with their final reports, and a From and To filter that reports on any dates across all months |

The palette button at the top changes the theme (Avengers, Iron Gold, Shield Blue, Gamma Green, Vibranium, Web Slinger, Thunder, Mystic Arts, Dark Knight, Cosmic, Black Widow or Sunset) and switches between light and dark. Each theme has its own emblem, drawn for this app, on its buttons. Your choice is remembered in that browser.

## Install it as an app

- **Computer:** open the site in Chrome and select the install icon at the right end of the address bar.
- **Android:** open the site in Chrome, then choose **Add to Home screen > Install** from the menu.
- **iPhone:** open the site in Safari, then choose **Share > Add to Home Screen**.

It needs an internet connection to open.

## What you can type

| Type | What happens |
| --- | --- |
| `CC 450 groceries` | Records an expense. Payment types are CC, GPay and Cash. |
| `yesterday Cash 60 tea`, `12 Dec CC 900 shoes` | Uses that date instead of today. Numeric dates are day first. |
| `refund 500 shoes CC` | Subtracts a refund. |
| `GPay 500 lent to Ravi` | Records a loan. It counts in your totals until it's paid back. |
| `Ravi paid back 200 Cash` | Lowers what Ravi owes, and your totals. |
| `report` | Opens the Report tab. |
| `list` | Opens the Entries tab, which shows each entry's number. |
| `edit 5 cash 80`, `edit 5 category food` | Changes that entry. `edit 5` alone opens a form. |
| `delete 5` | Deletes that entry, with an undo button. It stays in the delete history. |
| `new month` | Shows the final report and starts again from zero. Closed months stay in the Months tab. |

- A missing or unclear amount, payment type or description is asked for, never guessed.
- A likely duplicate is checked with you first: same day, amount and payment type, with a matching description.
- Money you lend goes under **Lend** and counts in your totals, under the payment type you used. When it's paid back, it's subtracted again.
- **Who owes me** adds up each person's loans and repayments across all months, so a loan stays there after `new month`. **Paid back** records a repayment in full or in part. Use the same name each time: "Ravi" and "Ravi Kumar" are two people.
- Credit card bill payments, transfers between your own accounts and cash withdrawals are not counted.
- Deleted entries are kept with the date and time they were deleted, and don't count in totals. **Deleted** on the Entries tab lists them and can restore them. After `new month`, they are listed under that month's final report and can't be restored.
- Totals are recalculated from the full list every time, and CC + GPay + Cash is checked against the total.

When you type an expense, its category comes from a word list in [`lib/categories.ts`](lib/categories.ts), which you can add to. No AI service is involved.

## Run it on your computer

You need Node.js 20.9 or later, and Java 21 or later for the local test Firebase.

1. Run `npm install`.
2. Create `.env.development.local` containing `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`.
3. Run `npm run emulators`, and leave it running.
4. In a second terminal, run `npm run dev` and open http://localhost:3000.

Entries in the local test Firebase are lost when it stops.

## Use your own Firebase project

1. Create a project in the [Firebase console](https://console.firebase.google.com).
2. Under **Authentication > Sign-in method**, turn on **Email/Password**.
3. Under **Firestore Database**, create a database in production mode.
4. Under **Project settings > Your apps**, add a web app. Copy `.env.example` to `.env.local` and fill in the values it shows.
5. Connect this folder to the project and publish the security rules:

   ```
   npx firebase login
   npx firebase use --add
   npx firebase deploy --only firestore:rules
   ```

6. Delete `.env.development.local` if you have one, then run `npm run dev`.
7. Create an account in the app.

The security rules let each person read and change only their own entries.

Whenever `firestore.rules` changes, publish it before the new version of the app goes online. Without the current rules, deleting an entry fails and nothing is changed.

### Google sign-in

**Continue with Google** is off. To turn it on:

1. In the Firebase console, under **Authentication > Sign-in method**, turn on **Google**.
2. Under **Authentication > Settings > Authorized domains**, add the address your app is on, without `https://`. `localhost` is usually there already.
3. Set `NEXT_PUBLIC_GOOGLE_SIGN_IN=true` in `.env.local`, or in your host's environment variables, then build or deploy again.

If you already have an account with the same address, open the link in its confirmation email first. Otherwise, signing in with Google removes the password.

## Put it online

### Netlify

1. Set up your Firebase project as above, including the security rules.
2. In [Netlify](https://app.netlify.com), import this repository. Keep the build settings it fills in: `npm run build`, publishing `.next`.
3. Under **Project configuration > Environment variables**, choose **Add a variable > Import from a .env file** and paste the contents of your `.env.local`.
4. Add one more variable, `SECRETS_SCAN_SMART_DETECTION_OMIT_VALUES`, with your Firebase API key as its value. On paid plans, Netlify stops the build when it finds a Google key, and this one is meant to be in the page.
5. Leave **Contains secret values** unticked on all of them, or the build fails.
6. Under **Deploys**, choose **Trigger deploy > Deploy project**. Changed variables only take effect after a new deploy. If the site shows **Connect Firebase**, it was built without them.
7. New projects can start private. If visitors get a Netlify login page, select **Make public**.

On a free plan, Netlify adds a "Powered by Netlify" badge in the bottom right corner. While it's there, the tabs on phones sit at the top instead of the bottom, so the badge doesn't cover them.

### Firebase Hosting

Run `npm run deploy`. This also publishes the security rules.

## Tests

- `npm test` checks message reading and totals.
- `npm run test:rules` checks storage and the security rules. Stop `npm run emulators` first, because it starts its own.
