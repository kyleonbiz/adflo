# Help articles (v2)

Short answers for support replies and the website. Each one matches a guide in Help & Training > Setup guide, which has a captioned video and numbered steps. When you reply to a client, link them to that page.

## 1. Create your account and sign in
Open the sign-up page and enter your full name, email and a password. The free trial lasts 14 days and needs no credit card. If AdFlo asks you to confirm your email, open the message we send, then sign in. Forgot your password? On the sign-in page choose Forgot password and follow the emailed link. The link works once. For extra protection, turn on two-factor sign-in under Settings. Still stuck? Email support@adflo.pro and we will send a new link. (Guide: Create your account and sign in.)

## 2. Set up your business
Open Settings. Business profile holds your business name, industry, team size, contact details and time zone. Guided setup takes you through five steps: Business, Services, Templates, Your data and Review. Next stays off in step 2 until you choose at least one service. In Review, choose Fix next to anything that is not ready. (Guides: Business profile, Guided setup.)

## 3. Invite your team
Open Settings > Team. Only Owners and Administrators can invite people. Enter the person's email and choose a role: Read-only can see records, Employee can add and change them, Administrator can also invite and remove Employees and Read-only members, and Owner can do everything, including close the workspace. Invited people show as Invited until they accept. (Guide: Invite your team and set roles.)

## 4. Upload a document
Open E-Files, choose Upload, and pick one or more files. Choose New Folder to make your own folder. AdFlo reads the text in supported files so you can search it. Files without readable text (such as photos of paper) are stored but marked as not searchable by text, and are found by name. Starred documents cannot be deleted until you remove the star. Deleted documents wait in Trash until you choose Empty trash. Documents emailed to your workspace wait in Inbox until you file them in E-Files. (Guides: E-Files, Inbox.)

## 5. Share a document
Open the document and choose Share. Pick how long the link lasts (1 hour, 24 hours or 7 days), then copy the link or email it. Anyone with the link can open it until it expires or you revoke it. Revoke it from the same dialog at any time.

## 6. Add a license
Open Licenses & Renewals, choose Add license, then enter the license name, number, issuer and expiry date. Attach the required documents from E-Files. The page shows which licenses are expiring in 30 days or expired, and how many documents are still missing. Choose Start renewal when you begin and Mark renewed when it is done. In the free preview, records stay in your browser. In a workspace they are shared with your team. (Guide: Licenses & Renewals.)

## 7. Ask Addy
Open Addy and describe what you need, for example "Draft an invoice" or "What is left to do?". Addy prepares drafts and asks you to approve before it changes anything. Do not give Addy passwords, card numbers, Social Security numbers or tax IDs. Addy will refuse them. (Guide: Addy, your assistant.)

## 8. Use each module
The Setup guide has one guide for each part of AdFlo: Dashboard, Addy, E-Files, Invoices, Licenses & Renewals, Equipment, People, Contacts, Vendors, Tasks, Forms & Paperwork, Reporting, Expenses, Supplies, Calendar, Inbox, Administrative Duties and Activity. Vendors is under the Contacts menu.

## Contacting support
In AdFlo, open Help & Training and choose Open support. Choose Question, Problem or Request. Our reply shows in the support page and arrives by email. You can also email support@adflo.pro. Support hours are weekdays, 9am to 5pm Eastern, excluding US holidays. We aim to reply to every request within one business day.

## Maintaining the Setup guide (Help & Training)

The Setup guide has a narrated, captioned video and a numbered list of steps for each part of AdFlo.

- Content (steps and the words of each video): `src/lib/help/guide.json`.
- Videos, caption files (`.vtt`) and poster images: `public/guide/`, written by `scripts/record-guide-videos.mjs`.
- To change a guide, edit `guide.json`, start the app in preview mode (the command is at the top of the script), and run `node scripts/record-guide-videos.mjs <guide id>`. Record only the guides you changed. Commit the new files in `public/guide/` with the change.
- The voice-over is synthesized speech (Piper, voice en_US-lessac-medium) that reads the caption text, so what is said matches what is shown. The caption is burned into the picture and also provided as a caption track. Setup for the voice is in the comment at the top of the script; without it the script records silent videos. Each scene is held until its line has been spoken, so a longer caption makes a longer scene.
- A unit test fails if a guide has no video, poster or caption file, or if its captions differ from the content file.
- Keep these articles in step with the guide. If a button or screen name changes, change it here too.
