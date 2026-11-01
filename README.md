# Teamspace

A local directory studio and a polished, **single-file HTML directory** you can share with colleagues.

## Start

Requires Node.js 22 or newer. No runtime dependencies or cloud accounts are needed.

```sh
cd /Users/ozwilder/Development/TeamDirectory
npm start
```

Open **http://127.0.0.1:4317**. On macOS, you can also double-click `Start Teamspace.command`.

The admin starts with an empty directory. **Try sample people** loads six explicitly fictional examples; no real employees are retrieved or inferred. Replace the sample people before sharing.

## The two outputs

1. **Local admin:** Add, edit, and delete people; add profile pictures and expertise tags; choose workdays, time zones, and location; and customize the directory heading. Saving a person or the directory settings updates `data/directory.json` on this computer.
2. **Standalone HTML:** Click **Export HTML**. The downloaded file contains all the styling, JavaScript, directory data, and pictures. It has no CDN, remote-font, analytics, server, or external-library dependency.

Open **Preview** to see the saved directory before exporting. Unsaved form changes do not appear in previews or exports.

To produce files directly in the project's `exports/` folder:

```sh
npm run export          # exports/team-directory.html from your local saved data
npm run export:sample   # exports/sample-team-directory.html with fictional examples
```

## Employee fields

- Full name, title, product area, and optional coverage summary.
- Email, optional different Teams sign-in address, and optional phone.
- Location and IANA time zone, with a live local clock in the shared file.
- Scheduled working days (not a presence or live availability indicator).
- Optional photo, resized and center-cropped locally to 512 × 512; otherwise an initials avatar.
- Up to 50 hidden expertise tags. Photos accept PNG, JPEG, and WebP, not SVG or remote image URLs.

## Topic search

Search matches **expertise tags**, not inferred profile text:

```text
identity
identity, email
#identity #email
#cloud security, #incident response
```

Multiple topics use **any-match** semantics. People covering more searched topics rank first; exact tags rank above individual-word or prefix matches. Matching ignores case and accents. A comma or `#` starts a new topic; spaces inside a topic form a phrase. Unknown topics show an empty state, not unrelated people. The `/` key focuses search, and Escape clears it.

Tags are hidden on the visible cards, but are included in the HTML and can be inspected. They are **not confidential storage**.

## Sharing safely

- Share the exported `.html` file, not the admin app or JSON database. Share only with authorized colleagues: all contact details, photos, and tags are embedded in the file. There is no authentication or encryption in an exported directory.
- Recipients should **download the attachment and open it in a browser**. Teams, email, SharePoint, or drive previews may block scripts; company policies may also restrict HTML attachments.
- Exports are snapshots. They do not fetch live updates. Edit the local data, export again, and redistribute when something changes.
- Email links use `mailto:`. Teams links use the documented chat deep-link format with the person's sign-in address. They open the corresponding mail/Teams experience; they do not send messages automatically. Sign-in and company policy still apply.
- The admin listens only on `127.0.0.1`, restricts HTTP hosts, and validates save origins and per-session tokens. It is a local personal tool, not a multi-user authenticated admin service. Other users with access to the computer may be able to access it while it runs.

Teams link reference: [Microsoft Learn — Deep link to a Teams chat](https://learn.microsoft.com/en-us/microsoftteams/platform/concepts/build-and-test/deep-link-teams).

## Backups and local storage

Use **Download JSON backup** to keep an editable copy, and **Import JSON** to restore it. Import replaces the local directory after confirmation. Validation errors leave the existing file intact. Invalid files are never silently replaced with empty data. Save conflicts from another admin tab require a reload so you do not overwrite concurrent changes.

The server uses an atomic file replacement. On a shared computer, protect the project folder and backup files with appropriate operating-system permissions. Nothing is uploaded by this project.

Optional environment variables:

```sh
PORT=4318 DIRECTORY_FILE=/absolute/path/to/directory.json npm start
```

## Development

```sh
npm install
npm run check
npm test
npm run test:browser
```

Browser checks use an installed Google Chrome by default on macOS. Set `BROWSER_PATH` to another Chromium browser executable, or run `npx playwright install chromium` and set `PLAYWRIGHT_BUNDLED=1`.

Source layout: `server.js` (local API), `lib/` (validation, search, storage, export), `public/` (admin and shared-file UI), and `examples/` (fictional sample data).
