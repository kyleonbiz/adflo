# Launch list

The `/launch` page collects people who want to hear when AdFlo opens (January 15, 2027).

## What happens when someone signs up

1. The sign-up is saved to the `launch_list_signups` table in Supabase. This is the master list. A repeat email is ignored and nobody is emailed twice.
2. A new sign-up gets a confirmation email with the opening date and an unsubscribe link.
3. The sales inbox (`LAUNCH_LIST_TO`, default `sales@adflo.pro`) is told about it.
4. The row is copied to a Google Sheet, if `LAUNCH_LIST_SHEET_URL` is set.

A failed email or sheet update does not lose the sign-up. The table is the source of truth.

## The January 15 invitation

`/api/maintenance/launch-invitation` runs daily (15:00 UTC, about 10am Eastern). From January 15, 2027 to the end of that month it emails everyone on the list once, with a link to `/signup`. It skips people who unsubscribed or already have an account. Before the 15th it sends nothing and reports how many are waiting.

It will not send unless all of these are true, and Control center > Monitoring ("Launch list invitation") says which is missing:

- `MARKETING_UNSUBSCRIBE_SECRET`, `SMTP_USER` and `SMTP_PASSWORD` are set.
- Sign-up is open.

`MARKETING_POSTAL_ADDRESS` is optional: when set, it is shown at the foot of the email. US law (CAN-SPAM) expects a street address or PO box in promotional email.

To see the email first, use Control center > Monitoring > Test emails.

## Environment variables

| Variable | Needed for |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Saving sign-ups. Without it, the page says the list is not switched on yet. |
| `SMTP_USER`, `SMTP_PASSWORD` | Confirmation and sales emails. |
| `MARKETING_UNSUBSCRIBE_SECRET` | Signed unsubscribe links in the confirmation email. |
| `MARKETING_POSTAL_ADDRESS` | The mailing address at the foot of the January 15 invitation. |
| `LAUNCH_LIST_SHEET_URL` | Copying sign-ups to the Google Sheet (see below). |
| `LAUNCH_LIST_TO` | Optional. Where the sales notice goes. |

The migration is `supabase/migrations/20261220100000_launch_list.sql`. Apply it, and `20261225100000_launch_invitation.sql`, to the production project before launch.

## Setting up the Google Sheet (about five minutes)

1. Create a Google Sheet in the Google account you own, for example "AdFlo launch list". Leave it empty.
2. In the sheet, choose **Extensions > Apps Script**. Delete the starter code and paste this:

```js
// Shared secret: the server adds ?token=... to the web app URL. Set the same value in Script Properties.
const TOKEN = PropertiesService.getScriptProperties().getProperty("LAUNCH_LIST_TOKEN");

function doPost(e) {
  if (!TOKEN || e.parameter.token !== TOKEN) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false })).setMimeType(ContentService.MimeType.JSON);
  }
  const d = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("Launch List") || ss.insertSheet("Launch List");
  if (sheet.getLastRow() === 0) sheet.appendRow(["Signed up", "Email", "Name", "Role"]);
  sheet.appendRow([d.signedUpAt, d.email, d.name, d.role]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
```

3. Choose **Project Settings** (gear icon) > **Script Properties** > **Add script property**. Name it `LAUNCH_LIST_TOKEN` and give it a long random value. Save.
4. Choose **Deploy > New deployment**. Type: **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and copy the web app URL.
5. Set `LAUNCH_LIST_SHEET_URL` to that URL with `?token=` and the same random value added at the end. For example: `https://script.google.com/macros/s/XXXX/exec?token=YOUR_RANDOM_VALUE`.

Keep the URL private. It is a secret, so store it only in the environment settings, never in the code. Anyone holding the URL with the token can add rows to the sheet.

To test, sign up once on `/launch` and check that a row appears. Use a test address you can delete afterwards.
