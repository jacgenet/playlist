import gzip
from datetime import datetime, timezone

import pytest

from itunes_sync import class_date_from_name, parse_itunes_file, select_class_playlists
from tests.sample_library import library_xml


def test_parses_library_and_picks_class_folder_playlists():
    lib = parse_itunes_file(library_xml())
    assert lib.is_full_library
    assert 105 not in lib.tracks  # no artist
    assert lib.tracks[104].artist == "Mark Ronson & Bruno Mars"
    assert lib.tracks[101].bpm == 128
    assert lib.tracks[101].duration == 200
    selected = select_class_playlists(lib)
    assert [p.name for p in selected] == ["2026-12-16 Tue 6pm Climb"]  # nested in Spin Classes/2026
    assert selected[0].track_ids == [101, 102, 103]


def test_gzip_upload_is_accepted():
    lib = parse_itunes_file(gzip.compress(library_xml()))
    assert len(select_class_playlists(lib)) == 1


def test_missing_folder_gives_helpful_error():
    lib = parse_itunes_file(library_xml(folder_name="Workouts"))
    with pytest.raises(ValueError, match='No playlist folder named "Spin Classes".*Workouts'):
        select_class_playlists(lib)


def test_exported_playlist_imports_everything_in_it():
    lib = parse_itunes_file(library_xml(include_master=False))
    assert not lib.is_full_library
    assert [p.name for p in select_class_playlists(lib)] == ["2026-12-16 Tue 6pm Climb"]


def test_rejects_non_plist():
    with pytest.raises(ValueError):
        parse_itunes_file(b"<playlist><track/></playlist>")
    with pytest.raises(ValueError):
        parse_itunes_file(b"not xml")


@pytest.mark.parametrize("name,expected", [
    ("2026-12-16 Tue 6pm Climb", datetime(2026, 12, 16, 18, 0, tzinfo=timezone.utc)),
    ("Climb 12/16/2026 6:30 PM", datetime(2026, 12, 16, 18, 30, tzinfo=timezone.utc)),
    ("12.16.26 Rhythm", datetime(2026, 12, 16, 0, 0, tzinfo=timezone.utc)),
    ("2026_12_16 18:15 Endurance", datetime(2026, 12, 16, 18, 15, tzinfo=timezone.utc)),
    ("Sat 9am 2026-01-03", datetime(2026, 1, 3, 9, 0, tzinfo=timezone.utc)),
    ("Sprint mix", None),
    ("2026-13-45 bad", None),
])
def test_class_date_from_name(name, expected):
    assert class_date_from_name(name) == expected


def test_class_timezone(monkeypatch):
    monkeypatch.setenv("CLASS_TIMEZONE", "America/New_York")
    assert class_date_from_name("2026-12-16 6pm") == datetime(2026, 12, 16, 23, 0, tzinfo=timezone.utc)
