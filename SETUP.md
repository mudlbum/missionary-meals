# Missionary Meal Sign-up — Setup Guide

A free meal-signup calendar. **GitHub Pages** hosts the page; **Google Sheets** stores
the data through a **Google Apps Script Web App** (the free "API" between them). No paid
server, no monthly cost.

You have two files:
- `index.html` — the website (calendar + signup form)
- `Code.gs` — the Google Apps Script backend

Total setup time: about 15 minutes. You can preview `index.html` right now by double-clicking
it — it runs in **DEMO mode** (data stays only in your browser) until you complete Step 2.

---

## Step 1 — Create the Google Sheet

1. Go to <https://sheets.google.com> and create a **blank spreadsheet**.
2. Name it something like *Missionary Meals*. That's it — the script builds the columns for you.

## Step 2 — Add the backend (Apps Script)

1. In that sheet: **Extensions → Apps Script**.
2. Delete any starter code, then paste in the entire contents of **`Code.gs`**.
3. Click the **Save** (💾) icon.
4. Click **Deploy → New deployment**.
5. Click the gear ⚙ next to "Select type" → choose **Web app**.
6. Set:
   - **Description:** meal signup (anything)
   - **Execute as:** *Me*
   - **Who has access:** **Anyone**
7. Click **Deploy**. Approve the permissions when prompted (choose your Google account →
   *Advanced* → *Go to project (unsafe)* → *Allow*. This warning is normal for your own scripts.)
8. Copy the **Web app URL** — it ends in `/exec`. Keep it handy.

## Step 3 — Connect the website to the sheet

1. Open **`index.html`** in a text editor.
2. Near the top of the `<script>` block, find:
   ```js
   var CONFIG = {
     API_URL: ""
   };
   ```
3. Paste your URL between the quotes:
   ```js
   var CONFIG = {
     API_URL: "https://script.google.com/macros/s/AKfy..../exec"
   };
   ```
4. Save the file. Open it in a browser — the banner should no longer say DEMO MODE, and any
   signup now appears in your Google Sheet.

## Step 4 — Publish on GitHub Pages (free hosting)

1. Create a free account at <https://github.com> if you don't have one.
2. Click **New repository**. Name it e.g. `missionary-meals`, set it **Public**, click **Create**.
3. On the repo page: **Add file → Upload files**, drag in your edited **`index.html`**, then
   **Commit changes**. *(You do not upload `Code.gs` or this guide — they aren't part of the website.)*
4. Go to **Settings → Pages**.
5. Under **Build and deployment → Source**, pick **Deploy from a branch**; branch **main**,
   folder **/ (root)**; click **Save**.
6. Wait ~1 minute, refresh. GitHub shows your live link, like
   `https://yourname.github.io/missionary-meals/`. Share that with your group.

---

## How it works day to day

- Each day shows two slots: **Lunch** and **Dinner**. One family/person per slot.
- Tap an open slot → enter name, optional phone/email, optional notes → **Sign up**.
- A taken slot shows the provider's name and can't be double-booked.
- Your own signups are outlined and marked **(you)** — tap one to **cancel** it.
- Use **‹ ›** to move between months.

## Good to know

- **Privacy:** phone/email and notes are saved in the Sheet for coordinators but are **not**
  shown on the public page — only the provider's name appears. To see contact details, open the Sheet.
- **Cancelling:** the "cancel" button only appears on the same device/browser used to sign up
  (it remembers a private key locally). Coordinators can always remove any row directly in the Sheet.
- **Editing after changes to `Code.gs`:** re-deploy with **Deploy → Manage deployments →**
  (pencil) **→ Version: New version → Deploy**, so the URL stays the same.
- **Changing colors/wording:** everything is in the single `index.html` file.

## Troubleshooting

- *Page says "Could not reach the sheet"* → the `API_URL` is missing/incorrect, or the deployment
  isn't set to **Anyone**. Recheck Steps 2 & 3.
- *Signup seems to work but nothing in the Sheet* → you're still in DEMO mode; the `API_URL`
  is empty. Add the `/exec` URL and reload.
- *Permission error on deploy* → make sure **Execute as: Me** and that you approved access.
