# Weather kit deployment plan

Publish a static three-day North Andover, Massachusetts forecast and refresh it every 30 minutes. Use the existing Python renderer and HTML embed. Start with cPanel hosting and use the Raspberry Pi if the host cannot install Pillow or reach the National Weather Service API.

**Setup instructions** · [weatherkit/SETUP.md](../../../weatherkit/SETUP.md)

## Values to confirm

- Target page URL, site subpath if applicable, and the host's absolute public document root.
- Absolute paths to the private script directory and the virtual environment's Python executable.
- Real domain and contact email for the NWS user agent.
- Existing SFTP/SSH destination and credentials location if the Raspberry Pi is needed.

## 1. Prepare the host and generate the first image

- [ ] Place `refresh_weather.py` and `render_card.py` together in a private directory. Create a Python 3.10+ virtual environment and install Pillow with its Python executable. Verify that `zoneinfo.ZoneInfo("America/New_York")` loads. Install `tzdata` if needed.
- [ ] Create `assets/weather/` under the public document root. Confirm that the scheduled job's user can write to the directory.
- [ ] Substitute the real paths and contact details, then run the refresh once.

  ```sh
  /path/to/venv/bin/python /path/to/private/refresh_weather.py \
    /path/to/site/assets/weather/north-andover-three-day.png \
    --user-agent '(your-domain.example, admin@your-domain.example)'
  ```

- [ ] Open the public PNG URL and confirm the image displays North Andover, three forecast days, and a check timestamp.

## 2. Embed the forecast

- [ ] Add the contents of `weatherkit/embed.html` to the target page. Adjust the root-relative image URL if the site is served under a subpath.
- [ ] On desktop and mobile, verify that the image scales without clipping and the nearby text forecast link opens the National Weather Service forecast.

## 3. Schedule and verify refreshes

- [ ] Schedule the verified command in cPanel at `*/30 * * * *`. Keep cron errors visible and use absolute paths.
- [ ] Configure the PNG to revalidate or expire within 30 minutes. Ensure site deployments preserve the generated PNG.
- [ ] Observe two scheduled runs and confirm the public image's check timestamp advances. Test a failed refresh against a disposable copy and confirm it preserves the previous image. Verify that a site redeploy preserves the public image.

## 4. Raspberry Pi fallback

- [ ] If cPanel cannot install Pillow or reach NWS, run the same refresh command on the Pi with a local output path. Schedule it every 30 minutes and publish only the PNG over the existing SFTP/SSH connection after a successful refresh. Preserve the last published image if generation or upload fails. Keep the Pi off the public internet.
- [ ] Verify the same public URL, cache behavior, and timestamp updates.
