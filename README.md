# TIME LOCK by ZAYMIVO

Free app from the Zaymivo video about time. Date it. Shrink it. Show it.

**Open it:** https://zaymivo.github.io/TIME/time-lock/

- `time-lock/` is the app (plain HTML, CSS and JavaScript, no build step).
- `time-lock/config.js` holds the channel link and the OneSignal App ID for push alerts.
- `.github/workflows/latest-video.yml` checks the YouTube channel every 30 minutes, writes `time-lock/latest.json`, and sends a push alert when a new video appears.
- The top-level page only forwards old links to `time-lock/`.
