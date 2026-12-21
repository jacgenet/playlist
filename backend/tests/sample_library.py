"""Builds small iTunes-style plist files for tests."""


def _track(tid, name, artist, ms=200000, bpm=None):
    bpm_xml = f"<key>BPM</key><integer>{bpm}</integer>" if bpm else ""
    return f"""
        <key>{tid}</key>
        <dict>
            <key>Track ID</key><integer>{tid}</integer>
            <key>Name</key><string>{name}</string>
            <key>Artist</key><string>{artist}</string>
            <key>Album</key><string>Album {tid}</string>
            <key>Total Time</key><integer>{ms}</integer>
            {bpm_xml}
            <key>Kind</key><string>AAC audio file</string>
        </dict>"""


def _playlist(name, pid, track_ids=(), parent=None, folder=False, master=False, kind=None):
    extra = ""
    if parent:
        extra += f"<key>Parent Persistent ID</key><string>{parent}</string>"
    if folder:
        extra += "<key>Folder</key><true/>"
    if master:
        extra += "<key>Master</key><true/><key>Visible</key><false/>"
    if kind:
        extra += f"<key>Distinguished Kind</key><integer>{kind}</integer>"
    items = "".join(f"<dict><key>Track ID</key><integer>{t}</integer></dict>" for t in track_ids)
    items_xml = f"<key>Playlist Items</key><array>{items}</array>" if track_ids else ""
    return f"""
        <dict>
            <key>Name</key><string>{name}</string>
            <key>Playlist ID</key><integer>{abs(hash(pid)) % 100000}</integer>
            <key>Playlist Persistent ID</key><string>{pid}</string>
            {extra}
            <key>All Items</key><true/>
            {items_xml}
        </dict>"""


TRACKS = {
    101: ("Titanium", "David Guetta"),
    102: ("Levels", "Avicii"),
    103: ("Don't Stop Me Now", "Queen"),
    104: ("Uptown Funk", "Mark Ronson &amp; Bruno Mars"),
    105: ("Untitled", ""),  # no artist: skipped
}


def library_xml(class_playlists=None, include_master=True, folder_name="Spin Classes"):
    """class_playlists: list of (name, persistent_id, [track ids])."""
    if class_playlists is None:
        class_playlists = [("2026-12-16 Tue 6pm Climb", "AAAA000000000001", [101, 102, 103])]
    tracks = "".join(_track(tid, n, a, bpm=128 if tid == 101 else None) for tid, (n, a) in TRACKS.items())
    pls = ""
    if include_master:
        pls += _playlist("Library", "MASTER0000000000", list(TRACKS), master=True)
        pls += _playlist("Music", "MUSIC00000000000", list(TRACKS), kind=4)
        pls += _playlist(folder_name, "FOLDER0000000001", folder=True)
        pls += _playlist("2026", "FOLDER0000000002", folder=True, parent="FOLDER0000000001")
        pls += _playlist("Road trip", "OTHER00000000001", [104])
    for name, pid, tids in class_playlists:
        parent = "FOLDER0000000002" if include_master else None
        pls += _playlist(name, pid, tids, parent=parent)
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Major Version</key><integer>1</integer>
    <key>Application Version</key><string>12.13.4.4</string>
    <key>Library Persistent ID</key><string>LIB0000000000001</string>
    <key>Tracks</key>
    <dict>{tracks}
    </dict>
    <key>Playlists</key>
    <array>{pls}
    </array>
    <key>Music Folder</key><string>file://localhost/C:/Users/m/Music/iTunes/iTunes%20Media/</string>
</dict>
</plist>""".encode("utf-8")


TEXT_HEADER = ["Name", "Artist", "Composer", "Album", "Grouping", "Genre", "Size", "Time", "Year",
               "Kind", "Comments", "Plays", "Location"]


def text_export(rows, encoding="utf-16"):
    """iTunes 'Export Playlist' as text: tab-separated, CRLF, often UTF-16 with a BOM."""
    lines = ["\t".join(TEXT_HEADER)]
    for title, artist, seconds in rows:
        lines.append("\t".join([title, artist, "", "Some Album", "", "House", "123", str(seconds), "2024",
                                "MPEG audio file", "Downloaded from somewhere", "3", r"G:\Music\x.mp3"]))
    return ("\r\n".join(lines) + "\r\n").encode(encoding)
