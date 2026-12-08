# Put the three-day forecast on a website

This kit publishes a static PNG for North Andover, MA. A scheduled refresh calls the National Weather Service and swaps in a newly rendered image. No Flask server, OpenAI API key, database, or inbound Raspberry Pi connection is required.

1. Place the Python files in a private directory on the hosting account. Use Python 3.10+ and install Pillow into its virtual environment (`python -m pip install Pillow`). The time-zone database needs America/New_York (install `tzdata` if the OS lacks it).
2. Create the site’s public `assets/weather` directory. Run once with the real host path and an app/contact identifier for NWS:
   ```sh
   /path/to/venv/bin/python /path/to/refresh_weather.py /path/to/site/assets/weather/north-andover-three-day.png --user-agent '(fuzzhead.net, admin@fuzzhead.net)'   
   ```
3. Add `embed.html` to the target page. Adjust the URL if the site is hosted under a subpath. Check the image and the nearby text-forecast link on desktop and mobile.
4. On cPanel, schedule the verified command twice per hour (`*/30 * * * *`). Configure the PNG to revalidate or use a cache lifetime no longer than the update interval. Keep the generated PNG out of Git or ensure deployment does not overwrite it. If a refresh fails, the last PNG stays in place and displays the time it was checked. Keep cron errors visible.
5. If the host cannot install Pillow or reach the NWS API, run the same script on the Pi and publish only the PNG via your existing SFTP/SSH flow. Do not expose the Pi to the public internet just to serve this image.

[National Weather Service API](https://www.weather.gov/documentation/services-web-api) · [Namecheap cron setup](https://www.namecheap.com/support/knowledgebase/article.aspx/9453/29/how-to-run-scripts-via-cron-jobs/)
