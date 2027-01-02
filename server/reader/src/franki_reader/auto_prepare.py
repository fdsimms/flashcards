"""Automatic preparing (docs/read-and-listen/architecture.md, "Preparing automatically"): a followed
show's new episodes and a followed channel's or playlist's new videos, translated and glossed without
a tap, for the ones set to, within a monthly limit (`Settings.auto_prepare_usd`).

The server reads a show's feed itself, once an hour (`run_every`), and transcribes an episode with no
transcript of its own when Azure is set up. It can't reach YouTube, so the phone finds a channel's or
a playlist's new videos and sends their subtitles (`add_video`), and the limit is decided here for
both. An episode or a video is decided on once (`auto_store.considered`): prepared, left for the
limit, or left with a reason. One a passing failure stopped (a site down, Azure busy) isn't decided on
yet, and is tried again a few times (`auto_store.later`). One left for the limit isn't tried again next month, so a new month
doesn't start with a backlog. Nothing here rates a card or writes to the collection."""

import asyncio
import logging
from dataclasses import dataclass

from franki_speech.transcribe import MAX_SECONDS as LONGEST_TRANSCRIBED
from franki_speech.transcribe import TranscribeFailed
from franki_speech.transcribe import cost_usd as transcribe_cost

from franki_reader import auto_store, podcast, podcast_store, store, video, video_store
from franki_reader.engine import Engine, NotAvailable
from franki_reader.study_day import study_month_start
from franki_reader.transcripts import Transcripts

log = logging.getLogger(__name__)

# The most of one show's new episodes prepared in one pass: a show that puts out a season at once
# is taken a few at a time, which leaves room under the limit for the others.
PER_PASS = 3

LEFT_TOO_LONG = "It's longer than episodes that can be added."
LEFT_NO_LENGTH = "Its show doesn't say how long it is, and transcribing a long one could go over this month's limit."
LEFT_NOT_MEASURED = "How long it is couldn't be checked, and transcribing a long one could go over this month's limit."
LEFT_NO_TRANSCRIPT = "The show's feed has no transcript for it, and Azure isn't set up to make one."


@dataclass(frozen=True)
class Later:
    """A passing failure stopped an episode, which is worth another try; and why."""

    reason: str


@dataclass(frozen=True)
class Budget:
    limit_usd: float
    spent_usd: float

    def fits(self, cost_usd: float) -> bool:
        return self.spent_usd + cost_usd <= self.limit_usd


class AutoPreparer:
    def __init__(
        self,
        engine: Engine,
        podcasts: podcast.Podcasts | None,
        transcripts: Transcripts | None,
        measure: podcast.MeasureEpisode | None = None,
    ) -> None:
        self.engine = engine
        self.podcasts = podcasts
        self.transcripts = transcripts
        self.measure = measure
        self._running = asyncio.Lock()
        self._tasks: set[asyncio.Task[None]] = set()

    def budget(self) -> Budget:
        """This month's limit and what has been spent of it (the month of the study day)."""
        e = self.engine
        start = study_month_start(e.clock(), e.rollover(), e.zone)
        return Budget(
            store.load_settings(e.conn).auto_prepare_usd, auto_store.spent_since(e.conn, start)
        )

    async def podcasts_pass(self) -> None:
        """Prepares the new episodes of every show set to. A pass asked for while one runs does
        nothing. Never raises: this runs unattended."""
        if self.podcasts is None or self._running.locked():
            return
        async with self._running:
            titles = {f.feed: f.title for f in podcast_store.follows(self.engine.conn)}
            for source in auto_store.sources(self.engine.conn, "podcast"):
                try:
                    if not await self._show(self.podcasts, source):
                        return
                except NotAvailable:
                    return
                except Exception:
                    # Its name, not its address: a paid show's holds the subscriber's key.
                    log.exception(
                        "Preparing %s's new episodes failed", titles.get(source.source, "a show")
                    )

    async def _show(self, podcasts: podcast.Podcasts, source: auto_store.Source) -> bool:
        """One show's new episodes; False once the limit is reached, so the pass stops."""
        conn, clock = self.engine.conn, self.engine.clock
        try:
            feed = await podcasts.feed(source.source)
        except podcast.PodcastRefused:
            return True
        decided = auto_store.considered(conn, "podcast", source.source)
        waiting = auto_store.waiting(conn, "podcast", source.source, clock())
        shelf = podcast_store.added(conn, feed.url, source.language)
        done = 0
        for episode in feed.episodes:
            if done >= PER_PASS:
                break
            if episode.guid in decided:
                continue
            if episode.guid in shelf:
                auto_store.consider(
                    conn, "podcast", source.source, episode.guid, auto_store.PREPARED, clock()
                )
                continue
            if episode.guid in waiting:
                continue
            outcome = await self._episode(podcasts, source, feed, episode)
            if isinstance(outcome, Later):
                auto_store.later(
                    conn, "podcast", source.source, episode.guid, outcome.reason, clock()
                )
                continue
            auto_store.consider(conn, "podcast", source.source, episode.guid, outcome, clock())
            if outcome == auto_store.LIMIT:
                return False
            if outcome == auto_store.PREPARED:
                done += 1
        return True

    async def _episode(
        self,
        podcasts: podcast.Podcasts,
        source: auto_store.Source,
        feed: podcast.Feed,
        episode: podcast.Episode,
    ) -> str | Later:
        """Prepares one episode, transcribing it first if it has to; says how it was decided on, or
        that a passing failure leaves that for later."""
        conn, clock, language = self.engine.conn, self.engine.clock, source.language
        if episode.seconds and episode.seconds > podcast.MAX_EPISODE_SECONDS:
            return LEFT_TOO_LONG
        cues = podcast_store.transcript(conn, feed.url, episode.guid)
        if cues is None and episode.transcript is not None:
            try:
                cues = await podcasts.cues(episode.transcript)
            except podcast.PodcastRefused as e:
                return Later(str(e)) if e.temporary else str(e)
        if cues is None:
            if self.transcripts is None:
                return LEFT_NO_TRANSCRIPT
            left = await self._too_long_to_transcribe(episode)
            if left is not None:
                return left
            try:
                cues = await self.transcripts.make(
                    language,
                    feed,
                    episode,
                    lambda cost: auto_store.spend(conn, clock(), transcribe_usd=cost),
                )
            except TranscribeFailed as e:
                return Later(str(e)) if e.temporary else str(e)
        if not cues:
            return "Its transcript has no lines."
        seconds = round(cues[-1].end_ms / 1000)
        if seconds > podcast.MAX_EPISODE_SECONDS:
            return LEFT_TOO_LONG
        preview = self.engine.timed_preview(language, episode.title, cues, seconds)
        if not self.budget().fits(preview.cost_usd):
            return auto_store.LIMIT
        # Added by a tap while its transcript was on its way: it's on the shelf, not to be made twice.
        if episode.guid in podcast_store.added(conn, feed.url, language):
            return auto_store.PREPARED
        text_id = self.engine.add_podcast(language, feed, episode, cues)
        auto_store.spend(conn, clock(), text_id=text_id, estimate_usd=preview.cost_usd)
        return auto_store.PREPARED

    async def _too_long_to_transcribe(self, episode: podcast.Episode) -> str | Later | None:
        """Why an episode isn't to be transcribed, for its length: it's over the longest there can be,
        or Azure's price for it doesn't fit the month's limit. Azure charges for the audio there is, so
        the audio is measured, whatever its feed says. None when it may be."""
        seconds: float | None = episode.seconds
        if seconds and not self.budget().fits(transcribe_cost(seconds)):
            return auto_store.LIMIT
        unknown = LEFT_NO_LENGTH
        if self.measure is not None:
            try:
                seconds = await self.measure(episode.audio)
            except podcast.PodcastRefused as e:
                if e.temporary:
                    return Later(str(e))
                seconds, unknown = None, LEFT_NOT_MEASURED
        if seconds and seconds > podcast.MAX_EPISODE_SECONDS:
            return LEFT_TOO_LONG
        # One whose length isn't known could be the longest Azure takes.
        if not self.budget().fits(transcribe_cost(seconds or LONGEST_TRANSCRIBED)):
            return auto_store.LIMIT if seconds else unknown
        return None

    def add_video(
        self, source: auto_store.Source, captions: video.Captions
    ) -> tuple[str, int | None]:
        """Prepares a followed channel's or playlist's new video from the subtitles the phone read,
        if the month's limit has room; says how it was decided on, and the text's id when prepared.
        Raises NotAvailable while the deck can't be read or there's no Claude key."""
        conn, clock = self.engine.conn, self.engine.clock
        kind, item = source.kind, captions.video_id
        have = video_store.added(conn, [item], source.language).get(item)
        if have is not None:
            auto_store.consider(conn, kind, source.source, item, auto_store.PREPARED, clock())
            return auto_store.PREPARED, have[0]
        try:
            preview = self.engine.video_preview(source.language, captions)
        except video.VideoRefused as e:
            auto_store.consider(conn, kind, source.source, item, str(e), clock())
            return str(e), None
        if not self.budget().fits(preview.cost_usd):
            auto_store.consider(conn, kind, source.source, item, auto_store.LIMIT, clock())
            return auto_store.LIMIT, None
        text_id = self.engine.add_video(source.language, captions)
        auto_store.spend(conn, clock(), text_id=text_id, estimate_usd=preview.cost_usd)
        auto_store.consider(conn, kind, source.source, item, auto_store.PREPARED, clock())
        return auto_store.PREPARED, text_id

    def start_podcasts_pass(self) -> None:
        """Starts `podcasts_pass` without waiting for it."""
        task = asyncio.create_task(self.podcasts_pass())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def run_every(self, seconds: float) -> None:
        """A pass now and then every `seconds`, until cancelled (the server stopping)."""
        while True:
            await self.podcasts_pass()
            await asyncio.sleep(seconds)
