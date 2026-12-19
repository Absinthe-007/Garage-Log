# Garage log

A garage logbook for tracking maintenance, repairs, upgrades, papers and costs on several vehicles.
It installs on an iPhone or Mac, works with no internet, and syncs through a file in your own
Google Drive when you're online.

This repo holds only the app. Your vehicle data never goes here: it stays on your devices and in
your Google Drive.

- `index.html`: the app
- `sw.js`: keeps the app on the device so it opens offline
- `sync-script/Code.gs`: the small Google Apps Script that runs in your Google account and does the syncing

## Setting up the sync (once)

1. Go to script.google.com and start a new project. Name it "Garage log sync".
2. Replace the sample code with everything in `sync-script/Code.gs`, then save.
3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Deploy, then approve
   the permissions Google asks for.
4. Pick `showSetupLink` in the function menu and press Run. You get an email with your setup link.
5. On each iPhone and Mac, open that link, then add the app to your Home Screen or Dock.
