/* ============================================================
   TIME LOCK settings. This is the ONLY file you need to edit.
   After you change it, upload it to GitHub again (see DEPLOY.md).
   ============================================================ */
self.TIMELOCK_CONFIG = {

  // >>> PLACEHOLDER: paste your YouTube channel link between the quotes,
  //     for example "https://www.youtube.com/@yourhandle"
  //     While this is empty, the app shows "Channel link coming soon".
  channelUrl: "https://www.youtube.com/@zaymivo",

  channelName: "Zaymivo",

  // >>> PUSH ALERTS: paste your OneSignal App ID between the quotes (see PUSH_SETUP.md).
  //     It is public, so it is safe here. NEVER put the REST API key in this file.
  oneSignalAppId: "",

  // New videos are found automatically: a GitHub Action reads your channel every hour
  // and writes latest.json. You no longer need to edit anything when you upload.
  latestUrl: "https://raw.githubusercontent.com/zaymivo/TIME/main/time-lock/latest.json",

  // Only used until the first video is found automatically.
  latestVideo: {
    id: "ep01",
    title: "EP.01 · TIME",
    url: ""
  }
};
