# Private photo storage plan

## Goal

Keep uploaded photo bytes out of signed-in workspace saves. Store an image ID on each card and keep the file in a private directory on the server. Keep existing embedded photos and image URLs usable during the transition.

## Storage and access

- Configure a persistent directory outside the public web root. Give the Cardboard server account read and write access. Keep files and directory listings outside static routes.
- Generate an opaque ID for each upload. Use only server-generated paths and keep a database record of the image ID, owning account, media type, size, and creation time. The server determines ownership from the authenticated session.
- Add authenticated upload and image-read endpoints. Validate file format and size, keep the existing resizing behavior, and verify ownership when a workspace save references an image. Test that guessing an image ID from another account grants no access. Load private images through authenticated requests and release browser preview URLs when they are no longer needed.

## Card behavior and cleanup

- Store the image ID with the photo card. Keep ordinary workspace revision checks in place. A successful upload followed by a failed or canceled workspace save leaves an unreferenced file eligible for cleanup after a grace period that allows for retries and save recovery.
- Let duplicates share the same stored photo. Both active and archived cards count as references. Replacing or deleting a photo card removes its reference after the workspace save succeeds. Cleanup must confirm the current saved workspace has no remaining references before removing a file.
- Keep browser-local photo storage usable without a server account. Preserve support for existing embedded photos and linked images. Treat moving existing embedded photos into private storage as a separate migration.

## Backup and restore

- Define a portable export that contains the workspace and all referenced image files, including those used by archived cards. Accept existing JSON backups. When importing a photo bundle, validate files and issue new image IDs under the destination account before saving the workspace.
- Back up the image directory and database together. Test recovery with a restored database and matching files. Verify that a missing file has a clear error and leaves the rest of the board usable.

## Verification before rollout

- Verify upload, reload, duplicate, archive, restore, replacement, and permanent deletion against a disposable workspace.
- Test cross-account access, failed uploads, interrupted saves, conflicts, and cleanup that runs while a photo is in use.
- Compare ordinary save payload sizes with and without uploaded photos. Confirm that edits send image IDs while the files are fetched separately.
- Confirm production hosting provides a persistent private directory and a backup procedure before selecting its path or adding deployment configuration.
