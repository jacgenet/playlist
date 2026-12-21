SpinSync - setup for Malcolm
============================

SpinSync puts your spin class playlists from iTunes on the class playlist website
automatically. It runs quietly in the background on this computer. You set it up once.

Before you start
----------------
1. In iTunes, choose Edit > Preferences > Advanced and tick
   "Share iTunes Library XML with other applications". Click OK.
2. In iTunes, make a playlist folder called  Spin Classes  (File > New > Playlist Folder)
   and keep your class playlists inside it. Sub-folders inside it are fine.
   Only playlists in this folder are sent. The rest of your library stays private.
3. Name each class playlist with its date (and time if you like), for example:
       Equinox 09-15-24   or   2026-12-16 Tue 6pm Climb
   The website uses the date in the name as the class date.
4. Have the sync token ready. It is a long code starting with  spsync_  that you were sent.

Install
-------
1. Unzip this folder anywhere (for example your Downloads folder).
2. Double-click  "Install SpinSync.cmd".
   If Windows shows "Windows protected your PC", click "More info" and then "Run anyway".
3. Paste the token when asked (right-click pastes in the black window) and press Enter.
4. You should see "All set". You can close the window.

That's it. SpinSync starts by itself whenever you sign in to Windows. When you change a
playlist in the Spin Classes folder, it shows up on the website within a few minutes.

Exporting a single playlist instead
-----------------------------------
You can also send one playlist by hand: in iTunes choose File > Library > Export Playlist...
and save it into the  Music\Spin Class Exports  folder. "XML files" is best because it keeps
the BPM; "Text files" works too. Name the file like the playlist, with its date
(iTunes does this for you), for example  Equinox 09-15-24.xml

If something looks wrong
------------------------
The activity log is at:  %LOCALAPPDATA%\SpinSync\sync.log
(paste that into the File Explorer address bar to open the folder).
To change the token, just run "Install SpinSync.cmd" again.
To remove SpinSync, double-click "Uninstall SpinSync.cmd". Your iTunes files are never changed.
