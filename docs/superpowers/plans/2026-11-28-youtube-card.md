# YouTube Card Implementation Plan

**Goal** — Save one YouTube video per card so it can be found and opened from a Cardboard board.

**Proposed first version** — Use the display name **YouTube** and type ID `youtube`. Show the title, a video thumbnail, an **Open on YouTube** link, and optional notes. Playback opens in a new tab. The thumbnail falls back to the same link with a play icon if the image is unavailable. Keep playback inside the card as a separate design decision.

## 1. Define the saved data and URL rules

- [ ] Reuse the existing card fields `title`, `url`, `body` (notes), `projectId`, `date`, and `pinned`. Require a video URL. Default an empty title to **YouTube video**. Keep the existing version 1 backup format.
- [ ] Add a URL parser in `src/model.js` shared by validation and the editor. Accept HTTPS links for `youtube.com/watch?v=…`, `youtu.be/…`, and `youtube.com/shorts/…` using explicit hostname checks and an 11-character video ID made up of letters, digits, hyphens, and underscores. Accept the standard `www` and mobile YouTube host variants. Reject playlist-only links, channel links, unrelated hosts, user credentials in URLs, and invalid IDs.
- [ ] Save the canonical watch URL, for example `https://www.youtube.com/watch?v=M7lc1UVf-VE`. Treat a timestamp and other URL parameters as out of scope for the first version. Validate YouTube cards in `validateState` and preserve the existing rules for generic Link cards.
- [ ] Add URL parser and backup round-trip coverage in `tests/storage.test.js`. Verify that a rejected import leaves the currently saved board intact.

## 2. Add the editor and card view

- [ ] In `src/app.js`, add **YouTube** to the card type picker. Reuse the existing link-address field, labeling it **YouTube video URL** for this type. Show a clear validation message for unsupported links. Use the normal Save and Cancel behavior.
- [ ] When converting between Link and YouTube, carry the URL into the editor and validate it against the selected type on save. Preserve shared fields through conversion. Clear the URL when saving as a type that does not use one.
- [ ] Render the thumbnail and outbound link from the validated video ID. Keep text and the link available when the thumbnail fails. Use the existing card tools for editing, moving, pinning, and project filtering.
- [ ] In `src/styles.css`, give the thumbnail a rounded, responsive 16:9 area. Verify that long titles and notes wrap and that the link stays usable in narrow columns. Update `balanceColumns` in `src/model.js` if the thumbnail materially changes the estimated card height.

## 3. Verify the full workflow

- [ ] Run `npm test` and `npm run check`.
- [ ] In a browser, create a card from a watch link, short link, and Shorts link. Edit a saved card, cancel an edit, reload, and confirm the saved title, link, and notes persist.
- [ ] Check keyboard access, a narrow board column, a failed thumbnail, Link-to-YouTube conversion, and backup export and import.
