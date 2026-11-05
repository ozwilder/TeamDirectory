# Teamspace

A local directory studio and a polished, **single-file HTML directory** you can share with colleagues.

## Start

Requires Node.js 22 or newer. Manual editing and exports need no runtime dependencies or cloud accounts. Optional WorkIQ imports require Copilot CLI and a signed-in WorkIQ connection.

```sh
cd /Users/ozwilder/Development/TeamDirectory
npm start
```

Open **http://127.0.0.1:4317**. On macOS, you can also double-click `Start Teamspace.command`; it starts the server and opens the admin page, or opens the existing server if Teamspace is already running.

### Desktop quick launch (macOS)

Double-click **`Install Desktop Launcher.command`** in this project folder once. It creates **`Teamspace.command` on your Desktop**, pointing to this checkout. Double-click that desktop shortcut whenever you want to open the admin screen. The installer does not overwrite existing files.

Keep the server's Terminal window open while using Teamspace; press **Ctrl+C** there to stop it. The launcher waits for the admin page before opening your browser and checks for Node.js 22 or newer when starting a server. It also checks common Homebrew/local executable paths for Finder launches.

Do not move a plain copy of `Start Teamspace.command` out of the project; use the installed shortcut instead. If you move the project, remove the old desktop shortcut and run the installer again from the new location. After downloading an archive instead of using Git, you may need `chmod +x "Start Teamspace.command" "Install Desktop Launcher.command"` in the project folder.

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

## Import employees from WorkIQ

Choose **Add → Import from WorkIQ** to load **My direct reports** for the signed-in Microsoft 365 user. All returned direct-report pages are read, up to the directory's 500-person limit; indirect reports are not included. People already present in Teamspace are grayed out and disabled, matching either their work email or Teams sign-in address. Disabled directory accounts and profiles without usable names/emails are also unavailable.

Use **Search directory** to find someone who does not report to you. Enter at least two characters from the beginning of a name or work email. Search shows up to 25 profiles; refine the query when more matches exist. Same-name profiles remain separate, with title, department, email, and location to help you choose. Selections are kept when switching between search results and direct reports.

Select up to 50 employees, then choose **Review selected**. The app fetches each selected directory profile again by its exact ID and fills name, work email, Teams sign-in address, business phone, job title, department, and city/country (or office location when city/country is absent). **Teams account is not a list of team memberships.** Missing details stay blank; complete required fields (including time zone) or deselect that employee. Working days, photos, and expertise tags are not inferred. Directory profiles are not HR verification of current employment.

The local server launches `copilot --silent` as an asynchronous background reader using the existing user's Copilot / WorkIQ sign-in. It explicitly configures the hosted WorkIQ endpoint and exposes only the read-only `fetch` tool, avoiding the plugin tool-catalog failure encountered with implicit configuration. Profile fields come from successful structured WorkIQ tool results, not model-written JSON. It does not resume or modify an existing chat. Install Copilot CLI on the server's PATH and connect WorkIQ in Copilot first. Missing CLI, connection failures, invalid responses, and each directory read's two-minute timeout are reported in the import dialog.

Existing people are never overwritten. After **Import selected**, employees are appended using the same validation, atomic save, and conflict protection as manual edits. Nothing is saved during discovery or profile lookup. You can close the dialog and keep editing while a lookup runs, reopen it through the progress link, or cancel it. A running lookup can be recovered after reloading the page; unsaved browser review edits and selections are discarded on reload. Server results expire 30 minutes after the latest lookup starts or when the server stops.

This feature sends the supplied employee identifiers to Copilot and reads the requested workplace directory profiles through WorkIQ. Normal Copilot/Microsoft 365 service and CLI session-history policies apply; silent mode suppresses terminal statistics, not service processing or session history. Review only information you are authorized to store and share.

## Sharing safely

- Share the exported `.html` file, not the admin app or JSON database. Share only with authorized colleagues: all contact details, photos, and tags are embedded in the file. There is no authentication or encryption in an exported directory.
- Recipients should **download the attachment and open it in a browser**. Teams, email, SharePoint, or drive previews may block scripts; company policies may also restrict HTML attachments.
- Exports are snapshots. They do not fetch live updates. Edit the local data, export again, and redistribute when something changes.
- Email links use `mailto:`. Teams links use the documented chat deep-link format with the person's sign-in address. They open the corresponding mail/Teams experience; they do not send messages automatically. Sign-in and company policy still apply.
- The admin listens only on `127.0.0.1`, restricts HTTP hosts, and validates save origins and per-session tokens. It is a local personal tool, not a multi-user authenticated admin service. Other users with access to the computer may be able to access it while it runs.

Teams link reference: [Microsoft Learn — Deep link to a Teams chat](https://learn.microsoft.com/en-us/microsoftteams/platform/concepts/build-and-test/deep-link-teams).

## Backups and local storage

Use **Download JSON backup** to keep an editable copy, and **Import JSON** to restore it. Import replaces the local directory after confirmation. Validation errors leave the existing file intact. Invalid files are never silently replaced with empty data. Save conflicts from another admin tab require a reload so you do not overwrite concurrent changes.

The server uses an atomic file replacement. On a shared computer, protect the project folder and backup files with appropriate operating-system permissions. Manual editing and exports are local; the optional WorkIQ import contacts Copilot and Microsoft 365 as described above.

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
