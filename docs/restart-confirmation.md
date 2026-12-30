# Post-install restart confirmation

The new frontend (rather than the old updater screen) checks the identity of
the **installed** ZIP after Decky loads it. This covers an update launched from
Claw Metrics, Store installation and a direct ZIP. It also picks up an offer
when Decky could only import the new plugin after a subsequent restart.

The confirmation is deferred until the install dialog has had time to close;
Decky download-progress events postpone it while installs are still active.
Choosing **Later**, closing the dialog, or choosing **Restart Decky** records
the decision locally for that exact installation. The installation identity
combines the actual package version, file device/inode and modification time.
A new package or a normal reinstallation gets a new identity; restarting or
permission changes alone do not. Settings and saved overlays are not changed.

Only the affirmative Restart Decky button can dispatch the existing Decky
`updater/do_restart` route, and only after the decision has been recorded.
That route invokes Decky's normal non-blocking restart of its plugin_loader
service. The plugin does not run systemctl, sudo or shell commands for this
operation. An unavailable route reports a manual Decky Settings fallback.
Restarting Decky briefly reloads all plugins, not the device or running game;
a game needs its own restart to load changed native renderer libraries.

Upstream route checked in Decky v3.2.0, v3.3.0 and v3.3.1:
<https://github.com/SteamDeckHomebrew/decky-loader/blob/v3.3.1/backend/decky_loader/updater.py>

Tests simulate install/download/dismount timing, modal choice and the route
dispatch. Actual SteamOS dialog/loader restart still needs handheld testing.
