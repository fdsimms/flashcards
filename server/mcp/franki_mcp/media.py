"""Videos and podcasts in Read & Listen: the channels, playlists and shows followed, which videos and
episodes are watched or played, and marking them, from Read & Listen's server beside this one
(`reader.py`'s client). The marks are the server's own (`media_marks`, never a reading), which the app
shows as Watched and Played, so they add nothing to the reading log.

Two things live only on the phone and are never seen here: a video marked watched by hand in the app
(`watched-videos.json`) and an episode's place and Played mark (`episode-places.json`). What the
server knows is a video or an episode watched to its end in Watch, and the marks made here.
"""

from __future__ import annotations

import re
from typing import Any, Literal
from urllib.parse import parse_qs, urlparse

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from .reader import ReaderClient

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=True, openWorldHint=False)

# The server takes up to this many ids or guids in one request (routes/marks.py).
BATCH = 500
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
Any_Yes_No = Literal["any", "yes", "no"]


def video_id_of(text: str) -> str | None:
    """The 11-character id of a YouTube video, from the id itself or a link to it."""
    found = text.strip()
    if VIDEO_ID.fullmatch(found):
        return found
    if "://" not in found:
        found = f"https://{found}"
    url = urlparse(found)
    host = (url.hostname or "").removeprefix("www.").removeprefix("m.").removeprefix("music.")
    if host == "youtu.be":
        candidate = url.path.strip("/").split("/")[0]
    elif host == "youtube.com":
        parts = [p for p in url.path.split("/") if p]
        candidate = (parse_qs(url.query).get("v") or [""])[0]
        if not candidate and len(parts) >= 2 and parts[0] in {"shorts", "live", "embed", "v"}:
            candidate = parts[1]
    else:
        return None
    return candidate if VIDEO_ID.fullmatch(candidate) else None


def resolve(items: list[dict[str, Any]], query: str, names: tuple[str, ...], what: str) -> dict[str, Any]:
    """The one of `items` that `query` names: an exact match on any of `names`' fields, else the one
    whose title contains it (case ignored). Several or none is a ToolError saying which to pick from."""
    wanted = query.strip().casefold()
    if not wanted:
        raise ToolError(f"Say which {what} (its title, or part of it).")
    exact = [i for i in items if any(str(i.get(n, "")).casefold() == wanted for n in names)]
    close = exact or [i for i in items if wanted in str(i.get("title", "")).casefold()]
    if len(close) == 1:
        return close[0]
    options = ", ".join(f'"{i.get("title", "")}"' for i in (close or items)) or "none followed yet"
    if not close:
        raise ToolError(f'No followed {what} matches "{query}". Followed: {options}.')
    raise ToolError(f'"{query}" matches more than one {what}: {options}. Use more of the title.')


def _each(ids: list[str]) -> list[list[str]]:
    return [ids[i : i + BATCH] for i in range(0, len(ids), BATCH)]


def register(server: MCPServer, client: ReaderClient) -> None:
    """Adds the video and podcast tools."""
    get, post = client.get, client.post

    async def video_follows(language: str | None = None) -> list[dict[str, Any]]:
        found = (await get("/api/videos/follows"))["follows"]
        return [f for f in found if language is None or f["language"] == language]

    async def podcast_follows(language: str | None = None) -> list[dict[str, Any]]:
        found = (await get("/api/podcasts/follows"))["shows"]
        return [f for f in found if language is None or f["language"] == language]

    async def shelf_of(language: str, ids: list[str]) -> tuple[dict[str, dict[str, Any]], set[str]]:
        """Which of `ids` are on the shelf (by video id) and which are marked watched here."""
        on: dict[str, dict[str, Any]] = {}
        marked: set[str] = set()
        for chunk in _each(ids):
            got = await post("/api/videos/shelf", {"language": language, "ids": chunk})
            on.update({v["video_id"]: v for v in got["videos"]})
            marked.update(got["marked"])
        return on, marked

    async def titles_of(language: str) -> dict[str, dict[str, Any]]:
        """The videos on the shelf in a language, by video id (title, channel, when last finished)."""
        got = await get("/api/media", {"kind": "video", "language": language, "limit": 1000})
        return {x["video_id"]: x for x in got["items"]}

    def video_state(id_: str, on: dict[str, dict[str, Any]], marked: set[str]) -> dict[str, Any]:
        have = on.get(id_)
        finished = bool(have and have["watched"])
        return {
            "video_id": id_,
            "url": f"https://www.youtube.com/watch?v={id_}",
            "on_listen": "preparing" if have and have["preparing"] else "yes" if have else "no",
            "text_id": have["text_id"] if have else None,
            # "finished": watched to its end in Watch (a reading, which can't be taken off here);
            # "marked": marked watched with mark_videos_watched; null: neither.
            "watched": "finished" if finished else "marked" if id_ in marked else None,
        }

    @server.tool(annotations=READ)
    async def list_followed_media(language: str | None = None) -> dict[str, Any]:
        """The YouTube channels and playlists and the podcast shows followed in Read & Listen
        (Listen's Videos and Podcasts pages), as `playlists` and `shows`. A channel or playlist has
        `kind`, `title`, `author`, `language`, `source` (its id), `automatic` (whether its new videos
        are prepared without a tap: auto_prepare_status has the month's limit) and how many videos it
        lists (`listed`, as the phone saw them when it was last opened), of which `on_listen` (prepared
        for reading along) and `watched` (watched to the end, or marked here). A show has `title`,
        `author`, `language`, `feed` and `automatic`. `language` is a code ("th", "pl"...) to keep one
        language's. Read-only. Name a playlist or a show to list_videos, list_podcast_episodes and the
        mark tools by its title."""
        auto = {(s["kind"], s["source"]) for s in (await get("/api/auto-prepare"))["sources"]}
        playlists = []
        for f in await video_follows(language):
            on, marked = await shelf_of(f["language"], f["seen"])
            playlists.append(
                {
                    "kind": f["kind"],
                    "title": f["title"],
                    "author": f["author"],
                    "language": f["language"],
                    "source": f["source"],
                    "automatic": (f["kind"], f["source"]) in auto,
                    "listed": len(f["seen"]),
                    "on_listen": len(on),
                    "watched": sum(1 for i in f["seen"] if (i in on and on[i]["watched"]) or i in marked),
                }
            )
        shows = [
            {
                "title": s["title"],
                "author": s["author"],
                "language": s["language"],
                "feed": s["feed"],
                "automatic": ("podcast", s["feed"]) in auto,
            }
            for s in await podcast_follows(language)
        ]
        return {"playlists": playlists, "shows": shows}

    @server.tool(annotations=READ)
    async def list_videos(
        playlist: str | None = None,
        language: str | None = None,
        watched: Any_Yes_No = "any",
        limit: int = 100,
    ) -> dict[str, Any]:
        """Videos and where each stands. With `playlist` (a followed channel's or playlist's title or
        part of it, or its id): the videos it lists, in YouTube's order, as the phone saw them when
        it was last opened (up to 500; open the list in Franki to refresh it), each with `video_id`,
        `url`, `position`, `title`, `channel` and `published` (the day it came out, YYYY-MM-DD: only
        for one prepared since 19 December 2026, since YouTube's titles and dates of the others aren't kept
        on the server; null otherwise), `on_listen` ("yes", "preparing" or "no") and `watched`
        ("finished": watched to the end in Watch, which can't be taken off here; "marked": marked
        with mark_videos_watched; null). Without `playlist`: the videos prepared for reading along
        (the shelf), newest first by when it was added, in `language` if given, with `published` and
        `last_finished_at`. `watched`
        keeps "yes" or "no" ones; `limit` is 1 to 500. Videos marked watched by hand in the app are
        kept on the phone only and never show here. Read-only."""
        if not 1 <= limit <= BATCH:
            raise ToolError(f"limit must be between 1 and {BATCH}.")
        if playlist is not None:
            follow = resolve(await video_follows(language), playlist, ("title", "source"), "channel or playlist")
            ids: list[str] = follow["seen"]
            on, marked = await shelf_of(follow["language"], ids)
            titles = await titles_of(follow["language"]) if on else {}
            rows = []
            for n, id_ in enumerate(ids, 1):
                row = {"position": n, **video_state(id_, on, marked)}
                known = titles.get(id_)
                row["title"] = known["title"] if known else None
                row["channel"] = known["from_name"] if known else None
                row["published"] = known["published"] if known else None
                rows.append(row)
            shown = [r for r in rows if watched == "any" or (r["watched"] is not None) == (watched == "yes")]
            return {
                "playlist": follow["title"],
                "language": follow["language"],
                "listed": len(ids),
                "matching": len(shown),
                "videos": shown[:limit],
            }
        params: dict[str, Any] = {"kind": "video", "limit": 1000}
        if language:
            params["language"] = language
        rows = []
        for x in (await get("/api/media", params))["items"]:
            state = "finished" if x["finished_at"] else "marked" if x["marked"] else None
            if watched != "any" and (state is not None) != (watched == "yes"):
                continue
            rows.append(
                {
                    "video_id": x["video_id"],
                    "url": f"https://www.youtube.com/watch?v={x['video_id']}",
                    "text_id": x["text_id"],
                    "language": x["language"],
                    "title": x["title"],
                    "channel": x["from_name"],
                    "published": x["published"],
                    "on_listen": "preparing" if x["status"] == "pending" else "yes",
                    "watched": state,
                    "last_finished_at": x["finished_at"],
                }
            )
        return {"matching": len(rows), "videos": rows[:limit]}

    @server.tool(annotations=WRITE)
    async def mark_videos_watched(
        video_ids: list[str] | None = None,
        playlist: str | None = None,
        first: int | None = None,
        watched: bool = True,
    ) -> dict[str, Any]:
        """Marks videos watched in Franki (or takes the mark off with `watched` false), for any
        video, prepared or not. Name them one of two ways: `video_ids` (YouTube ids or links), or
        `playlist` (a followed channel's or playlist's title or part of it, or its id) for every video
        it lists, or just the `first` ones in YouTube's order. Franki then shows them as Watched and
        counts them under its Watched filter. It's a mark and never a reading: it adds nothing to the
        reading log, and a video you watched to the end in Watch stays watched whatever is done here
        (reported as `finished_in_watch`; it can't be unmarked). A video marked by hand in the app is
        on the phone and unaffected. Returns `changed` (marks added or removed), `already` (nothing
        to change), `finished_in_watch` and the `video_ids` changed. Mark by playlist only when the
        user asked for the whole playlist; check list_videos first for a part of it."""
        if (video_ids is None) == (playlist is None):
            raise ToolError("Give either video_ids or playlist, not both and not neither.")
        if first is not None and (playlist is None or first < 1):
            raise ToolError("first is a count of 1 or more, and goes with playlist.")
        if playlist is not None:
            follow = resolve(await video_follows(), playlist, ("title", "source"), "channel or playlist")
            ids = list(dict.fromkeys(follow["seen"]))[:first]
            if not ids:
                raise ToolError(f'"{follow["title"]}" lists no videos yet. Open it in Franki once, then try again.')
        else:
            ids = []
            for given in video_ids or []:
                found = video_id_of(given)
                if found is None:
                    raise ToolError(f"{given!r} isn't a YouTube video's id or link. Nothing was changed.")
                ids.append(found)
            ids = list(dict.fromkeys(ids))
            if not ids:
                raise ToolError("video_ids is empty.")
        # Watched to the end in Watch (a reading, in any language) and already marked here.
        finished = {x["video_id"] for x in (await get("/api/media", {"kind": "video", "limit": 1000}))["items"] if x["finished_at"]}
        marked = {m["item"] for m in (await get("/api/marks", {"kind": "video"}))["marks"]}
        in_watch = [i for i in ids if i in finished]
        todo = [i for i in ids if i not in finished] if watched else ids
        changed = 0
        for chunk in _each(todo):
            changed += (await post("/api/marks", {"kind": "video", "items": chunk, "on": watched}))["changed"]
        return {
            "changed": changed,
            "already": len(todo) - changed,
            "finished_in_watch": len(in_watch),
            "video_ids": [i for i in todo if (i not in marked) == watched],
            "watched": watched,
        }

    async def resolve_show(show: str, language: str | None) -> dict[str, Any]:
        """The followed show that `show` names, by its title, part of it, or its feed address. Never any
        other address: the server fetches what this returns, so it has to be one the user chose, and the
        tools that call this are marked as reaching nothing else."""
        follows = await podcast_follows(language)
        if "://" in show and not any(str(f["feed"]).casefold() == show.strip().casefold() for f in follows):
            options = ", ".join(f'"{f["title"]}"' for f in follows) or "none"
            raise ToolError(
                f"That isn't the feed of a show the user follows{f' in {language}' if language else ''}, so it wasn't read. "
                f"They can follow it in Franki (Listen, Podcasts) first. Followed now: {options}."
            )
        return resolve(follows, show, ("title", "feed"), "show")

    async def episodes_of(show: dict[str, Any]) -> dict[str, Any]:
        listed = await post("/api/podcasts/episodes", {"link": show["feed"], "language": show["language"]})
        finished = {
            x["guid"]: x["finished_at"]
            for x in (await get("/api/media", {"kind": "episode", "language": show["language"], "limit": 1000}))["items"]
            if x["feed"] == listed["show"]["feed"] and x["finished_at"]
        }
        for e in listed["episodes"]:
            e["finished_at"] = finished.get(e["guid"])
        return listed

    @server.tool(annotations=READ)
    async def list_podcast_episodes(
        show: str,
        language: str | None = None,
        played: Any_Yes_No = "any",
        limit: int = 50,
    ) -> dict[str, Any]:
        """A followed show's episodes, newest first, from its feed: `guid`, `title`, `published`,
        `seconds`, `transcript` (it has one to read along with), `on_listen` ("yes", "preparing" or
        "no") and `played` ("finished": listened to the end in Watch; "marked": marked with
        mark_episodes_played; null). `show` is a followed show's title or part of it, or its feed address
        (list_followed_media has both); a show that isn't followed is refused. `language` looks only among
        that language's shows. `played` keeps "yes" or "no" ones; `limit` is 1 to 500.
        An episode's place and Played mark in the app's own player are kept on the phone and aren't
        visible here. Reads the show's feed. Read-only."""
        if not 1 <= limit <= BATCH:
            raise ToolError(f"limit must be between 1 and {BATCH}.")
        found = await resolve_show(show, language)
        listed = await episodes_of(found)
        rows = []
        for e in listed["episodes"]:
            state = "finished" if e["finished_at"] else "marked" if e["marked"] else None
            if played != "any" and (state is not None) != (played == "yes"):
                continue
            rows.append(
                {
                    "guid": e["guid"],
                    "title": e["title"],
                    "published": e["published"],
                    "seconds": e["seconds"],
                    "transcript": e["transcript"],
                    "on_listen": "preparing" if e["preparing"] else "yes" if e["text_id"] is not None else "no",
                    "played": state,
                }
            )
        return {
            "show": listed["show"]["title"],
            "feed": listed["show"]["feed"],
            "language": found["language"],
            "episodes_in_feed": len(listed["episodes"]),
            "matching": len(rows),
            "episodes": rows[:limit],
        }

    @server.tool(annotations=WRITE)
    async def mark_episodes_played(
        show: str,
        guids: list[str] | None = None,
        through_guid: str | None = None,
        all_episodes: bool = False,
        inclusive: bool = True,
        language: str | None = None,
        played: bool = True,
    ) -> dict[str, Any]:
        """Marks a followed show's episodes played in Franki (or takes the mark off with `played`
        false). `show` is its title or part of it, or its feed address; a show that isn't followed is
        refused. `language` looks only among that language's shows. Name the episodes one of three
        ways: `guids` (from list_podcast_episodes), `through_guid` (every episode from the show's first
        up to that one, in publication order, that one included unless `inclusive` is false; episodes with no date count as the oldest), or `all_episodes` for the whole feed. Franki then shows them as Played and counts them under its Played filter. It's a mark and
        never a reading: it adds nothing to the reading log, and an episode listened to the end in Watch
        stays played whatever is done here (`finished_in_watch`). A Played mark made on the phone is
        unaffected. Returns `changed`, `already`, `finished_in_watch`, the `guids` changed and `range`: the
        `first` (oldest) and `last` (newest) episode chosen, with `title`, `published` and the `count`, to
        check against what the user meant. Mark the whole feed only when the user asked for it."""
        if sum([guids is not None, through_guid is not None, all_episodes]) != 1:
            raise ToolError("Give exactly one of guids, through_guid and all_episodes.")
        found = await resolve_show(show, language)
        listed = await episodes_of(found)
        feed = listed["show"]["feed"]
        in_feed = [e["guid"] for e in listed["episodes"]]
        if guids is not None:
            unknown = [g for g in guids if g not in in_feed]
            if unknown:
                raise ToolError(f"Not in {listed['show']['title']}'s feed: {', '.join(unknown[:5])}. Nothing was changed.")
            chosen = list(dict.fromkeys(guids))
        elif through_guid is not None:
            if through_guid not in in_feed:
                raise ToolError(f"{through_guid!r} isn't in {listed['show']['title']}'s feed. Nothing was changed.")
            # The feed is newest first, so the episodes up to this one are it and everything after it.
            at = in_feed.index(through_guid)
            chosen = in_feed[at:] if inclusive else in_feed[at + 1 :]
        else:
            chosen = in_feed
        if not chosen:
            raise ToolError("There are no episodes to change: it is the show's first episode, and inclusive is false.")
        by_guid = {e["guid"]: e for e in listed["episodes"]}
        # The feed is newest first: the last of the chosen is the oldest.
        in_order = [g for g in in_feed if g in set(chosen)]
        oldest, newest = by_guid[in_order[-1]], by_guid[in_order[0]]
        finished = {e["guid"] for e in listed["episodes"] if e["finished_at"]}
        marked = {e["guid"] for e in listed["episodes"] if e["marked"]}
        todo = [g for g in chosen if g not in finished] if played else chosen
        changed = 0
        for chunk in _each(todo):
            changed += (await post("/api/marks", {"kind": "episode", "source": feed, "items": chunk, "on": played}))["changed"]
        return {
            "changed": changed,
            "already": len(todo) - changed,
            "finished_in_watch": len([g for g in chosen if g in finished]),
            "guids": [g for g in todo if (g not in marked) == played],
            "played": played,
            "range": {
                "count": len(chosen),
                "first": {"guid": oldest["guid"], "title": oldest["title"], "published": oldest["published"]},
                "last": {"guid": newest["guid"], "title": newest["title"], "published": newest["published"]},
            },
        }

    async def published_by_episode(feeds: set[str]) -> dict[tuple[str, str], str | None]:
        """Each episode's publish date, from its show's feed (the server doesn't keep them). A feed that
        can't be read leaves its episodes undated rather than failing the list."""
        out: dict[tuple[str, str], str | None] = {}
        for feed in sorted(f for f in feeds if f):
            try:
                listed = await post("/api/podcasts/episodes", {"link": feed})
            except ToolError:
                continue
            out.update({(feed, e["guid"]): e["published"] for e in listed["episodes"]})
        return out

    @server.tool(annotations=READ)
    async def list_prepared_episodes(language: str | None = None, played: Any_Yes_No = "any", limit: int = 50) -> dict[str, Any]:
        """The podcast episodes prepared for reading along (Listen's Podcasts page), newest first, in
        `language` if given, as `episodes`: `text_id`, `language`, `title`, `show`, `feed`, `guid`,
        `published` (from the show's feed; null when the feed no longer lists it), `on_listen` ("yes" or "preparing"), `played` ("finished", "marked" or null),
        `last_finished_at` and `readings`. `played` keeps "yes" or "no" ones; `limit` is 1 to 500.
        Read-only; list_podcast_episodes lists a whole show, prepared or not."""
        if not 1 <= limit <= BATCH:
            raise ToolError(f"limit must be between 1 and {BATCH}.")
        params: dict[str, Any] = {"kind": "episode", "limit": 1000}
        if language:
            params["language"] = language
        found = (await get("/api/media", params))["items"]
        dates = await published_by_episode({x["feed"] for x in found})
        rows = []
        for x in found:
            state = "finished" if x["finished_at"] else "marked" if x["marked"] else None
            if played != "any" and (state is not None) != (played == "yes"):
                continue
            rows.append(
                {
                    "text_id": x["text_id"],
                    "language": x["language"],
                    "title": x["title"],
                    "show": x["from_name"],
                    "feed": x["feed"],
                    "guid": x["guid"],
                    "published": dates.get((x["feed"], x["guid"])),
                    "on_listen": "preparing" if x["status"] == "pending" else "yes",
                    "played": state,
                    "last_finished_at": x["finished_at"],
                    "readings": x["readings"],
                }
            )
        return {"matching": len(rows), "episodes": rows[:limit]}

    @server.tool(annotations=READ)
    async def auto_prepare_status() -> dict[str, Any]:
        """Which followed shows, channels and playlists prepare their new episodes and videos without
        a tap (Settings, Reading and listening: Preparing automatically), and the month's spending against
        its limit: `limit_usd`, `spent_usd`, `left_usd` and `sources`, each with `kind` ("podcast",
        "channel" or "playlist"), `title` and `language`. Read-only: it is turned on and off in
        Franki, since each new episode or video it prepares costs money."""
        got = await get("/api/auto-prepare")
        names = {("podcast", s["feed"]): s["title"] for s in await podcast_follows()}
        names.update({(f["kind"], f["source"]): f["title"] for f in await video_follows()})
        return {
            "limit_usd": got["limit_usd"],
            "spent_usd": got["spent_usd"],
            "left_usd": round(max(0.0, got["limit_usd"] - got["spent_usd"]), 4),
            "sources": [
                {"kind": s["kind"], "title": names.get((s["kind"], s["source"]), s["source"]), "language": s["language"]}
                for s in got["sources"]
            ],
        }
