"""Podcasts (podcast.py): finding a show, its episodes, and adding one with a transcript as a text."""

import asyncio
import logging
from collections import OrderedDict
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException
from franki_speech.transcribe import TranscribeFailed
from franki_speech.transcribe import cost_usd as transcribe_cost
from pydantic import BaseModel, Field

from franki_reader import auto_store, media_store, podcast, podcast_store, store
from franki_reader.engine import NotAvailable
from franki_reader.languages import HIDDEN_LANGUAGES, LANGUAGES, Code
from franki_reader.own_text import translation_usd
from franki_reader.routes.context import AppContext
from franki_reader.routes.views import instant
from franki_reader.transcripts import NO_AZURE
from franki_reader.video import Cue

log = logging.getLogger(__name__)

MAX_SECONDS = podcast.MAX_EPISODE_SECONDS
# Episodes scored in one request (`/api/podcasts/known`): the phone asks a few at a time as a show's
# list opens, so one request never waits on many transcripts.
MAX_KNOWN = 10
# Scores kept in memory, the oldest dropped first.
MAX_KNOWN_KEPT = 2000


class ShowOut(BaseModel):
    title: str
    author: str
    feed: str
    artwork: str
    # How many of its latest episodes have a transcript: "most", "some", "none", or null unread.
    transcripts: str | None = None


class SearchOut(BaseModel):
    shows: list[ShowOut]


class LinkIn(BaseModel):
    # A feed's address or an Apple Podcasts link (a show's, or an episode's with ?i=).
    link: str = Field(min_length=1, max_length=1000)
    # The language the show is being used in, to say which episodes are on the shelf already.
    language: Code | None = None


class EpisodeOut(BaseModel):
    guid: str
    title: str
    published: str | None
    seconds: int | None
    # A transcript to read along with: the show's own, or one Azure made (`transcribed`).
    transcript: bool
    transcribed: bool = False
    # About what transcribing it would cost; null when it has a transcript, its length isn't
    # known, or Azure isn't set up.
    transcribe_usd: float | None = None
    # About what translating it costs once transcribed, so the price asked is the whole one.
    translate_usd: float | None = None
    # The text it already is on the shelf (in the language asked for), and whether that text is
    # still being translated and glossed.
    text_id: int | None = None
    preparing: bool = False
    # Marked played from outside the app (media_store.py), not a reading.
    marked: bool = False
    # The episode's audio on the show's own site, which the phone plays from whether or not the
    # episode has been prepared (Up Next; docs/read-and-listen/architecture.md, "Playing an episode").
    audio: str = ""


class TranscriptStateOut(BaseModel):
    # "ready" (made and kept), "transcribing", "failed" with `error`, or "none" (never asked for).
    state: str
    error: str | None = None


class EpisodesOut(BaseModel):
    show: ShowOut
    episodes: list[EpisodeOut]
    # The episode the link named, when it named one that's in the feed.
    picked: str | None


class EpisodeIn(BaseModel):
    language: Code
    feed: str = Field(min_length=1, max_length=1000)
    guid: str = Field(min_length=1, max_length=1000)


class TranscribeIn(EpisodeIn):
    # Add it to Listen once it's transcribed. An app from before this sends none.
    add: bool = False


class PodcastPreviewOut(BaseModel):
    """What adding an episode would give, before it's added."""

    title: str
    show: str
    artwork: str
    seconds: int
    coverage: float
    words: int
    new_words: list[str]
    new_count: int
    lines: int
    cost_usd: float  # translating it, as an estimate


class KnownIn(BaseModel):
    language: Code
    feed: str = Field(min_length=1, max_length=1000)
    guids: list[Annotated[str, Field(min_length=1, max_length=1000)]] = Field(
        min_length=1, max_length=MAX_KNOWN
    )


class KnownOut(BaseModel):
    guid: str
    # The share of its words the deck knows, as the preview's `coverage`; null when it can't be
    # scored: no transcript, too long to add, or its transcript couldn't be read.
    coverage: float | None


class KnownListOut(BaseModel):
    episodes: list[KnownOut]


class PodcastAddedOut(BaseModel):
    id: int  # pending until translated and glossed


class FollowIn(BaseModel):
    feed: str = Field(min_length=1, max_length=1000)
    # The newest episode with a transcript the phone has just seen, '' if there is none.
    seen_guid: str = Field(max_length=1000)
    # The language the show is listed under on Listen.
    language: Code


class FeedIn(BaseModel):
    feed: str = Field(min_length=1, max_length=1000)


class MoveIn(FeedIn):
    language: Code


class SeenIn(FeedIn):
    guid: str = Field(max_length=1000)


class FollowOut(BaseModel):
    title: str
    author: str
    feed: str
    artwork: str
    seen_guid: str
    language: Code


class FollowsOut(BaseModel):
    shows: list[FollowOut]


def _published(at: datetime | None) -> str | None:
    return instant(at) if at else None


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    podcasts = ctx.podcasts
    transcripts = ctx.transcripts
    # Episodes the learner asked to have transcribed, and why one last failed, by (feed, guid).
    transcribing: set[tuple[str, str]] = set()
    # Those to add to Listen once transcribed, with the language to add each in.
    to_add: dict[tuple[str, str], Code] = {}
    failed: dict[tuple[str, str], str] = {}
    tasks: set[asyncio.Task[None]] = set()
    # Each episode's score by (language, feed, guid), with what it was scored against: the deck's
    # snapshot and the common words counted. A new snapshot scores it again.
    known: OrderedDict[tuple[str, str, str], tuple[tuple[object, ...], float]] = OrderedDict()

    def ready() -> podcast.Podcasts:
        if podcasts is None:
            raise HTTPException(503, "Podcasts aren't set up on this server.")
        return podcasts

    def language_of(code: Code) -> Code:
        if code not in LANGUAGES or code in HIDDEN_LANGUAGES:
            raise HTTPException(422, "Franki has no texts in that language.")
        return code

    def show_of(feed: podcast.Feed) -> ShowOut:
        return ShowOut(title=feed.title, author=feed.author, feed=feed.url, artwork=feed.artwork)

    async def episode_of(
        body: EpisodeIn,
    ) -> tuple[podcast.Feed, podcast.Episode, list[Cue]]:
        source = ready()
        try:
            feed = await source.feed(podcast.public_url(body.feed))
            episode = feed.episode(body.guid)
            if episode is None:
                raise podcast.PodcastRefused("That episode isn't in the show's feed any more.")
            kept = podcast_store.transcript(engine.conn, feed.url, episode.guid)
            if kept is not None:
                cues = kept
            elif episode.transcript is None:
                raise podcast.PodcastRefused(
                    "This show's feed has no transcript for this episode, so there's nothing to"
                    " read along with."
                    " Transcribe it first."
                )
            else:
                cues = await source.cues(episode.transcript)
        except podcast.PodcastRefused as e:
            raise HTTPException(422, str(e)) from e
        seconds = round(cues[-1].end_ms / 1000)
        if seconds > MAX_SECONDS:
            raise HTTPException(
                422,
                f"This episode is {seconds // 60} minutes long, and episodes up to {MAX_SECONDS // 60}"
                " minutes can be added. Try a shorter one.",
            )
        return feed, episode, cues

    def deck_stamp(language: Code) -> tuple[object, ...]:
        return (
            store.load_snapshot(engine.conn, language)[1],
            store.load_settings(engine.conn).common_for(language),
        )

    async def scored_cues(feed: podcast.Feed, guid: str) -> list[Cue] | None:
        """An episode's lines for its score, or None when it has none to score."""
        episode = feed.episode(guid)
        if episode is None:
            return None
        kept = podcast_store.transcript(engine.conn, feed.url, guid)
        if kept is not None:
            return kept
        if episode.transcript is None:
            return None
        try:
            return await ready().cues(episode.transcript)
        except podcast.PodcastRefused:
            return None

    @routes.post("/api/podcasts/known", dependencies=authed, response_model=KnownListOut)
    async def known_share(body: KnownIn) -> KnownListOut:
        """How much of each episode the deck knows, as its preview says, for a show's list to tag
        and sort by (docs/read-and-listen/architecture.md, "How much you'd know"). Reads the
        transcripts and pays for nothing. Kept until the deck's snapshot changes."""
        language = language_of(body.language)
        try:
            feed = await ready().feed(podcast.public_url(body.feed))
        except podcast.PodcastRefused as e:
            raise HTTPException(422, str(e)) from e
        stamp = deck_stamp(language)
        out: dict[str, float | None] = {}
        todo: list[str] = []
        for guid in dict.fromkeys(body.guids):
            have = known.get((language, feed.url, guid))
            if have is not None and have[0] == stamp:
                out[guid] = have[1]
            else:
                todo.append(guid)
        found = await asyncio.gather(*(scored_cues(feed, guid) for guid in todo))
        for guid, cues in zip(todo, found, strict=True):
            episode = feed.episode(guid)
            if not cues or episode is None or cues[-1].end_ms / 1000 > MAX_SECONDS:
                out[guid] = None
                continue
            try:
                preview = engine.timed_preview(
                    language, episode.title, cues, round(cues[-1].end_ms / 1000)
                )
            except NotAvailable as e:
                raise HTTPException(503, str(e)) from e
            out[guid] = preview.coverage
            known[(language, feed.url, guid)] = (stamp, preview.coverage)
            known.move_to_end((language, feed.url, guid))
            while len(known) > MAX_KNOWN_KEPT:
                known.popitem(last=False)
        return KnownListOut(
            episodes=[KnownOut(guid=g, coverage=out[g]) for g in dict.fromkeys(body.guids)]
        )

    @routes.get("/api/podcasts/search", dependencies=authed, response_model=SearchOut)
    async def search(language: Code, term: str) -> SearchOut:
        """Shows matching `term` in Apple's podcast directory, in the language's storefront."""
        if not term.strip():
            return SearchOut(shows=[])
        try:
            found = await ready().search(term.strip()[:100], language_of(language))
        except podcast.PodcastRefused as e:
            raise HTTPException(422, str(e)) from e
        return SearchOut(shows=[ShowOut(**s.__dict__) for s in found])

    @routes.post("/api/podcasts/episodes", dependencies=authed, response_model=EpisodesOut)
    async def episodes(body: LinkIn) -> EpisodesOut:
        """A show's episodes, newest first, from a feed's link or an Apple Podcasts link."""
        try:
            feed, picked = await ready().from_link(body.link)
        except podcast.PodcastRefused as e:
            raise HTTPException(422, str(e)) from e
        made = podcast_store.transcribed(engine.conn, feed.url)
        shelf = (
            podcast_store.added(engine.conn, feed.url, language_of(body.language))
            if body.language
            else {}
        )
        marked = media_store.marked(
            engine.conn, "episode", feed.url, [e.guid for e in feed.episodes]
        )
        return EpisodesOut(
            show=show_of(feed),
            episodes=[
                EpisodeOut(
                    guid=e.guid,
                    title=e.title,
                    audio=e.audio,
                    published=_published(e.published),
                    seconds=e.seconds,
                    transcript=e.transcript is not None or e.guid in made,
                    transcribed=e.guid in made,
                    transcribe_usd=(
                        transcribe_cost(e.seconds)
                        if transcripts is not None
                        and e.transcript is None
                        and e.guid not in made
                        and e.seconds
                        and e.seconds <= MAX_SECONDS
                        else None
                    ),
                    translate_usd=(
                        translation_usd(e.seconds, body.language)
                        if body.language
                        and e.transcript is None
                        and e.guid not in made
                        and e.seconds
                        and e.seconds <= MAX_SECONDS
                        else None
                    ),
                    text_id=shelf[e.guid][0] if e.guid in shelf else None,
                    preparing=shelf[e.guid][1] if e.guid in shelf else False,
                    marked=e.guid in marked,
                )
                for e in feed.episodes
            ],
            picked=picked,
        )

    async def add_transcribed(key: tuple[str, str]) -> None:
        """Adds an episode the learner had transcribed, if they asked for that. One that can't be
        added keeps its transcript, and the app's own add says why."""
        language = to_add.pop(key, None)
        if language is None:
            return
        try:
            await add(EpisodeIn(language=language, feed=key[0], guid=key[1]))
        except HTTPException as e:
            log.warning("A transcribed episode wasn't added: %s", e.detail)

    async def make_transcript(language: Code, feed: podcast.Feed, episode: podcast.Episode) -> None:
        assert transcripts is not None
        key = (feed.url, episode.guid)
        try:
            await transcripts.make(language, feed, episode)
            failed.pop(key, None)
            await add_transcribed(key)
        except TranscribeFailed as e:
            failed[key] = str(e)
        except Exception as e:
            # Its name, not its address: a paid show's holds the subscriber's key.
            log.exception("Transcribing %s failed", episode.title)
            failed[key] = f"Couldn't transcribe the episode. Try again ({type(e).__name__})."
        finally:
            transcribing.discard(key)
            to_add.pop(key, None)

    @routes.post(
        "/api/podcasts/transcribe",
        status_code=202,
        dependencies=authed,
        response_model=TranscriptStateOut,
    )
    async def start_transcribe(body: TranscribeIn) -> TranscriptStateOut:
        """Has Azure transcribe an episode with no transcript, in the background, and with `add`
        then adds it to Listen; ask /api/podcasts/transcript until it's ready. Its cost is kept in
        `call_costs` ("transcribe")."""
        if transcripts is None:
            raise HTTPException(503, NO_AZURE)
        language = language_of(body.language)
        try:
            feed = await ready().feed(podcast.public_url(body.feed))
        except podcast.PodcastRefused as e:
            raise HTTPException(422, str(e)) from e
        episode = feed.episode(body.guid)
        if episode is None:
            raise HTTPException(422, "That episode isn't in the show's feed any more.")
        if not episode.seconds:
            # The app shows no price for one of these, so it offers no Transcribe either.
            raise HTTPException(
                422,
                "This show doesn't say how long the episode is, so what transcribing it would cost"
                " isn't known. Try another episode.",
            )
        if episode.seconds > MAX_SECONDS:
            raise HTTPException(
                422,
                f"Episodes up to {MAX_SECONDS // 60} minutes can be transcribed. Try a shorter one.",
            )
        key = (feed.url, episode.guid)
        if body.add:
            to_add[key] = language
        if key not in transcribing and podcast_store.transcript(engine.conn, *key) is not None:
            await add_transcribed(key)
            return TranscriptStateOut(state="ready")
        if key not in transcribing:
            transcribing.add(key)
            failed.pop(key, None)
            task = asyncio.create_task(make_transcript(language, feed, episode))
            tasks.add(task)
            task.add_done_callback(tasks.discard)
        return TranscriptStateOut(state="transcribing")

    @routes.get("/api/podcasts/transcript", dependencies=authed, response_model=TranscriptStateOut)
    async def transcript_state(feed: str, guid: str) -> TranscriptStateOut:
        key = (feed, guid)
        # Still "transcribing" while it's being added, so "ready" means it's on Listen.
        if (
            key not in transcribing
            and podcast_store.transcript(engine.conn, feed, guid) is not None
        ):
            return TranscriptStateOut(state="ready")
        if key in transcribing or (transcripts is not None and transcripts.running(feed, guid)):
            return TranscriptStateOut(state="transcribing")
        if key in failed:
            return TranscriptStateOut(state="failed", error=failed[key])
        return TranscriptStateOut(state="none")

    @routes.post("/api/podcasts/preview", dependencies=authed, response_model=PodcastPreviewOut)
    async def preview(body: EpisodeIn) -> PodcastPreviewOut:
        feed, episode, cues = await episode_of(body)
        try:
            found = engine.timed_preview(
                language_of(body.language), episode.title, cues, round(cues[-1].end_ms / 1000)
            )
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        return PodcastPreviewOut(
            title=found.title,
            show=feed.title,
            artwork=feed.artwork,
            seconds=found.seconds,
            coverage=found.coverage,
            words=found.words,
            new_words=list(found.new_words),
            new_count=found.new_count,
            lines=found.lines,
            cost_usd=found.cost_usd,
        )

    @routes.post(
        "/api/podcasts", status_code=202, dependencies=authed, response_model=PodcastAddedOut
    )
    async def add(body: EpisodeIn) -> PodcastAddedOut:
        # An episode already on the shelf is not made twice, so a batch that is run again after a
        # failure doesn't pay for the ones that went through.
        language = language_of(body.language)
        have = podcast_store.added(engine.conn, body.feed, language).get(body.guid)
        if have is not None:
            return PodcastAddedOut(id=have[0])
        feed, episode, cues = await episode_of(body)
        # Asked again now the feed and transcript have been read: the same episode may have been added
        # meanwhile, by a second request or by automatic preparing. Nothing is awaited from here on.
        have = podcast_store.added(engine.conn, feed.url, language).get(episode.guid)
        if have is not None:
            return PodcastAddedOut(id=have[0])
        try:
            text_id = engine.add_podcast(language, feed, episode, cues)
        except NotAvailable as e:
            raise HTTPException(503, str(e)) from e
        return PodcastAddedOut(id=text_id)

    @routes.get("/api/podcasts/follows", dependencies=authed, response_model=FollowsOut)
    async def followed() -> FollowsOut:
        """The shows being followed, with the episode each was last seen at."""
        return FollowsOut(
            shows=[FollowOut(**f.__dict__) for f in podcast_store.follows(engine.conn)]
        )

    @routes.post("/api/podcasts/follow", dependencies=authed, response_model=FollowOut)
    async def follow(body: FollowIn) -> FollowOut:
        """Follows a show, named from its own feed so the phone can't misname one. Following a show
        already followed only brings it up to date."""
        try:
            feed = await ready().feed(podcast.public_url(body.feed))
        except podcast.PodcastRefused as e:
            raise HTTPException(422, str(e)) from e
        show = podcast_store.Followed(
            feed.url,
            feed.title,
            feed.author,
            feed.artwork,
            body.seen_guid,
            language_of(body.language),
        )
        try:
            podcast_store.follow(engine.conn, show, engine.clock())
        except podcast_store.TooManyFollowed as e:
            raise HTTPException(
                422,
                f"You can follow up to {podcast_store.MAX_FOLLOWS} shows."
                " Unfollow one to follow this one.",
            ) from e
        return FollowOut(**show.__dict__)

    @routes.post("/api/podcasts/unfollow", dependencies=authed, status_code=204)
    async def unfollow(body: FeedIn) -> None:
        podcast_store.unfollow(engine.conn, body.feed)
        # Only a followed show prepares its new episodes.
        auto_store.turn_off(engine.conn, "podcast", body.feed)

    @routes.post("/api/podcasts/move", dependencies=authed, response_model=FollowOut)
    async def move(body: MoveIn) -> FollowOut:
        """Lists a followed show under another language, for one followed in the wrong one. What
        is prepared automatically from it is prepared in that language from now on."""
        language = language_of(body.language)
        if not podcast_store.move(engine.conn, body.feed, language):
            raise HTTPException(404, "That show isn't followed.")
        auto_store.set_language(engine.conn, "podcast", body.feed, language)
        return FollowOut(
            **next(f for f in podcast_store.follows(engine.conn) if f.feed == body.feed).__dict__
        )

    @routes.post("/api/podcasts/seen", dependencies=authed, status_code=204)
    async def seen(body: SeenIn) -> None:
        """A followed show was opened: its new episodes are counted from `guid` on."""
        podcast_store.mark_seen(engine.conn, body.feed, body.guid)

    return routes
