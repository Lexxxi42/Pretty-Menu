# Pretty-Menu ※ Google homepage extension

![Main page](materials/img/1.png)

Fed up with the empty Chrome homepage or running out of tiles for all your notes? Missing grouping features? Me too. So, I created my own dashboard featuring tiles, groups, and search. Everything runs locally; no data leaks to the web-except to Google, if you specifically ask it to.

It all started with a simple thought: "Why can't I save tons of bookmarks on my homepage and group them?" Now, my inner neat freak is at peace.


## Features

- **Tiles** - Large tiles with icons (default site icons or custom ones). Quickly save sites to your homepage without manually saving links or typing names-just use the right mouse button. Custom icons can be set by URL or uploaded from a file; tile color and background are configurable, and tiles are transparent by default.
- **Groups** - Folder-like tabs: "Work," "Study," "Entertainment." Rename, recolor, delete, or reorder them via drag-and-drop. There is an optional "Groups on hover" mode.
- **Search** - Search bar with Google Suggest (navigate suggestions with the up/down arrow keys).
- **Image Search** - Camera button: open Google Images to upload a file, or search by an image URL (`searchbyimage?image_url=…`).
- **Clock** - 6 styles (Standard, Classic, Minimal, Bold, Retro, Glass) and 3 color options (Auto, White, Dark).
- **Themes** - Light, dark, and glass modes.
- **Background** - A custom background image from a file with "Fill", "Fit", and "Stretch" modes, or a wallpaper carousel: pick a whole folder of images, choose the rotation interval from 15 seconds to 1 hour, and switch to the next wallpaper manually. If `localStorage` runs out of space, older wallpapers are trimmed automatically.
- **Colors** - Interface accent color (presets and a custom color), text color (auto/white/dark/custom), and individual group colors (tab text automatically becomes contrasting).
- **Widgets** - Toggle them in Settings:
  - **Calendar** - Google Calendar: connect via OAuth (you need your own Client ID from Google Cloud Console), then create, edit, and delete events right from the dashboard.
  - **Stocks** - Quotes and charts for Moscow Exchange tickers (MOEX ISS API), with chart ranges of 1 week, 1 month, 3 months, 6 months, and 1 year.
  - **Notes** - A notes list with adding and deleting.
  - **Tasks (TODO)** - A task list with completion marks and a clear-completed action.
  - Widget size (small/medium/large), drag by the header, resize in edit mode, lock the position (🔒), and double-click the resize frame to reset the size. On narrow windows (under 1500 px), widgets dock at the bottom.
- **Widget edit mode** - A separate button in the top bar turns on resize frames and handles.
- **Backup** - Save all tiles, groups, and settings to a JSON file and restore them later.
- **Right-click** - Context menu: edit, delete, move (on both tiles and groups).


## Installation

1. Download and extract the `src` folder to a secure location.
2. Open `chrome://extensions/`.
3. Enable **"Developer mode"**.
4. Click **"Load unpacked"** and select the `src` folder.
5. Open a new tab.

Updating after code changes: click ⟳ on the extensions page. Sometimes, after updates to permissions (for example, `identity` or new `host_permissions`), you may need to remove the extension and reload it.

The **Calendar** widget also needs a connection in Settings: paste a Client ID from Google Cloud Console (like `xxx.apps.googleusercontent.com`) and click "Connect". Without it, the widget will not load events.


## Structure

- **manifest.json** - tells Chrome this is an extension, specifies required permissions, and overrides the new tab page (`chrome_url_overrides`). Permissions: `contextMenus`, `storage`, `tabs`, `identity`; `host_permissions` for Google, Google Lens, `googleapis.com`, and the Moscow Exchange API (`iss.moex.com`, `iss-ru.iss.moex.com`).
- **index.html + style.css** - the dashboard page itself, the settings/edit modal markup, and its visual styling.
- **app.js** - all the logic: tiles, groups, themes, search, widgets (calendar, stocks, notes, tasks), background and carousel, and saving. Uses `localStorage` so data isn't lost when restarting the browser.
- **background.js** - background service worker: handles the "Add site to tiles" context menu (right-click on any site → select a group) and opens Google Lens/Images links.
- Site icons are fetched through `google.com/s2/favicons`.


## Known Limitations

- **File upload for image search** - opens Google Images, where you select the file yourself. Automatic uploading via the extension is blocked by Chrome's security measures ("window.open blocked due to active file chooser").
- **Google Calendar** - requires your own OAuth Client ID and a connection in Settings; without it the widget shows "Not connected".
- **Stocks** - works only with Moscow Exchange tickers via MOEX ISS; if the API is unavailable, the widget shows a load error.
- **Background and carousel** - stored in `localStorage`, so a very large wallpaper folder may not fit: older images are trimmed with a notification.
- Google Suggest requires access to `google.com` - it is listed in `host_permissions`.


## Planned Features

- Import from Chrome system bookmarks.
- Dark mode that switches automatically based on the time of day.

Found a bug or have a feature idea? Feel free to share-the code is open source.

> **Disclaimer:** This is a local extension that you install yourself. All data stays on your computer.
