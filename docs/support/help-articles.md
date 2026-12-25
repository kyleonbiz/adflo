# Help articles (v3)

Short, simple answers for support replies and the website. Each one matches a guide in Help > Setup guide, which has a narrated video and numbered steps. Write these the way the guides are written: short sentences, one action at a time, everyday words, and button names in bold. When you reply to a client, link them to that page.

## 1. Make your account and sign in
Go to the sign-up page. Type your name, your email and a password, then click **Create account**. Your free trial lasts 14 days. You do not need a credit card. If we send you an email, open it and click the link inside. To come back later, type your email and password on the sign-in page and click **Log in**. Forgot your password? Click **Forgot password?** and we will email you a link. The link works one time. Still stuck? Email support@adflo.pro and we will send a new one. (Guide: Make your account and sign in.)

## 2. Set up your business
Click your initial in the top right corner, then **My Settings**. In **Business profile**, type your business name, pick your industry and team size, add your contact details and pick your time zone. Click **Save profile**. Then click **Guided setup**. It has five steps: Business, Services, Templates, Your data and Review. In step 2, pick at least one service before you click **Next**. In Review, click **Fix** next to anything that is not ready. (Guides: Business profile, Guided setup.)

## 3. Invite your team
Open **My Settings**, click **Team**, then **Manage team**. Only an Owner or Administrator can invite people. Type the person's email, pick a role and click **Invite**. Roles from smallest to biggest: Read-only can look. Employee can add and change things. Administrator can also invite people. Owner can do everything, including close the workspace. The person shows as Invited until they say yes. (Guide: Invite your team.)

## 4. Upload a document
Click **E-Files** in the menu, then **Upload**, and pick your files. Click **New folder** to make your own folder. AdFlo reads the words inside most files, so you can search for them later. Photos of paper are kept too, but you find them by name. Click the star on an important document: a starred document cannot be deleted until you take the star off. Deleted documents go to Trash until you click **Empty trash**. Documents emailed to your business wait in **Inbox** until you file them. (Guides: E-Files, Inbox.)

## 5. Share a document
Open the document and click **Share**. Pick how long the link works: 1 hour, 24 hours or 7 days. Then copy the link or email it. Anyone with the link can open the document until the time runs out. You can turn the link off early from the same place.

## 6. Add a license
Click **Licenses & Renewals** in the menu, then **Add license**. Type the license name, its number, who gave it to you and the date it runs out. Add the papers that go with it. Each license shows how many papers are still missing. **Follow up today** and **Expiring in 30 days** show what needs work first. When the license is renewed, click **Mark renewed**. In the free preview, records stay in your browser. In a workspace, your team sees them too. (Guide: Licenses & Renewals.)

## 7. Ask Addy
Click **Ask Addy** in the bottom right corner of any page. Type what you need, like "Draft an invoice" or "What is left to do?". Addy makes a draft and asks you before it saves or sends anything. Never type passwords, card numbers, Social Security numbers or tax ID numbers into Addy. Addy will say no to them. (Guide: Addy, your assistant.)

## 8. Learn each part of AdFlo
The Setup guide has one lesson for each part of AdFlo: Dashboard, Addy, E-Files, Invoices, Licenses & Renewals, Equipment, People, Contacts, Vendors, Tasks, Forms & Paperwork, Reporting, Expenses, Inventory, Calendar, Inbox, Administrative Duties and Activity. Vendors is under Contacts in the menu. Each lesson says what the part is, why it helps, what to click, and one tip.

## Contacting support
In AdFlo, click **Help** at the top of any page, then **Open support**. Ask a question, tell us about a problem or ask for something new. Our answer shows up on the support page and in your email. You can also email support@adflo.pro. We help on weekdays, 9am to 5pm Eastern time, except US holidays. We try to answer every message within one business day.

## Maintaining the Setup guide (Help)

The Setup guide has a lesson for each part of AdFlo: what it is, why it helps, a narrated and captioned video, numbered steps and one tip. It is written for someone new to computers.

- Content (summary, why, steps, tip and the words of each video): `src/lib/help/guide.json`. Mark button names as `**Name**` so they show in bold. Keep sentences short: a unit test fails if a sentence runs past 18 words or a step past 24.
- Videos, caption files (`.vtt`) and poster images: `public/guide/`, written by `scripts/record-guide-videos.mjs`.
- To change a guide, edit `guide.json`, start the app in preview mode (the command is at the top of the script), and run `node scripts/record-guide-videos.mjs <guide id>`. Record only the guides you changed. Then run `node scripts/add-music.mjs public/guide/<guide id>.mp4` once on each new video. Commit the new files in `public/guide/` with the change.
- The voice-over is synthesized speech (Piper, voice en_US-lessac-medium) that reads the caption text, so what is said matches what is shown. The caption is burned into the picture and also provided as a caption track. Setup for the voice is in the comment at the top of the script; without it the script records silent videos. Each scene is held until its line has been spoken, so a longer caption makes a longer scene.
- A unit test fails if a guide has no video, poster or caption file, or if its captions differ from the content file.
- Keep these articles in step with the guide. If a button or screen name changes, change it here too.
