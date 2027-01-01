"""An episode's transcript made by Azure, when its show publishes none: paid for once however many ask
for it. The learner's tap on Transcribe (routes/podcasts.py) and automatic preparing
(auto_prepare.py) both come here, so one that asks while the other's call is on its way, which can
take minutes, waits for that one rather than paying for a second.

One made before each word's time was kept can be made again (Transcribe again, on Watch), which is
the only time an episode is paid for twice."""

import asyncio
import logging
from collections.abc import Callable

from franki_speech.transcribe import TranscribeFailed
from franki_speech.transcribe import cost_usd as transcribe_cost

from franki_reader import podcast, podcast_store, store
from franki_reader.engine import Engine, NotAvailable, Retranslating
from franki_reader.languages import Code, speech_locale
from franki_reader.once import Once
from franki_reader.own_text import OwnLine, estimate_cost
from franki_reader.video import Cue

log = logging.getLogger(__name__)

NO_AZURE = (
    "Azure isn't set up on the server, so it can't transcribe an episode"
    " (AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in server/.env turn this on)."
)


class Transcripts:
    def __init__(self, engine: Engine, transcribe: podcast.Transcribe) -> None:
        self.engine = engine
        self.transcribe = transcribe
        self._once: Once[list[Cue]] = Once()
        # Why transcribing a text's episode again last failed, by text, until it's tried again.
        self._failed: dict[int, str] = {}
        self._tasks: set[asyncio.Task[None]] = set()

    def running(self, feed: str, guid: str) -> bool:
        """Whether Azure is transcribing the episode now, whoever asked."""
        return self._once.running((feed, guid))

    async def make(
        self,
        language: Code,
        feed: podcast.Feed,
        episode: podcast.Episode,
        spend: Callable[[float], None] | None = None,
    ) -> list[Cue]:
        """The episode's lines as Azure heard them, kept with what they cost. `spend` is told the
        cost when this asker's call is the one that was made. Raises TranscribeFailed."""

        async def ask() -> list[Cue]:
            kept = podcast_store.transcript(self.engine.conn, feed.url, episode.guid)
            if kept is not None:
                return kept
            return await self._ask(language, feed.url, episode.guid, episode.audio, spend)

        return await self._once.run((feed.url, episode.guid), ask)

    async def _ask(
        self,
        language: Code,
        feed: str,
        guid: str,
        audio: str,
        spend: Callable[[float], None] | None = None,
    ) -> list[Cue]:
        """Has Azure transcribe the episode, and keeps what it heard in place of any it had."""
        conn, clock = self.engine.conn, self.engine.clock

        def paid(seconds: float) -> float:
            cost = transcribe_cost(seconds)
            store.save_call_cost(conn, "transcribe", language, clock(), cost)
            if spend is not None:
                spend(cost)
            return cost

        try:
            found = await self.transcribe(audio, speech_locale(language) or language)
        except TranscribeFailed as e:
            if e.seconds:
                paid(e.seconds)
            raise
        cost = paid(found.duration_ms / 1000)
        cues = podcast.cues_of(found, language)
        if not cues:
            raise TranscribeFailed("Azure heard no words in this episode in that language.")
        podcast_store.keep_transcript(
            conn, feed, guid, cues, podcast.words_of(found), cost, clock()
        )
        return cues

    def again_usd(self, text: store.StoredText) -> float | None:
        """About what transcribing an episode again would cost, with translating it, or None where
        nothing would be gained: a text that isn't an episode, one with its show's own transcript,
        and one whose words already have the times Azure heard them."""
        episode = podcast_store.of(self.engine.conn, text.id)
        if (
            episode is None
            or not episode.times
            or self.engine.write_translation is None
            or not podcast_store.lacks_words(self.engine.conn, episode.feed, episode.guid)
        ):
            return None
        lines = [OwnLine(line.text) for line in text.lines]
        return round(
            transcribe_cost(episode.times[-1][1] / 1000)
            + estimate_cost(lines, text.language, recorded=False, timed=True),
            2,
        )

    def again_state(self, text: store.StoredText) -> dict[str, object]:
        """What the app is told about transcribing a text's episode again: what it would cost, that
        it's being done, or why it last failed. Each is left out when there's nothing to say."""
        usd = self.again_usd(text)
        return {
            **({"transcribe_again_usd": usd} if usd is not None else {}),
            **({"transcribing_again": True} if text.id in self.engine.held else {}),
            **({"transcribe_error": e} if (e := self._failed.get(text.id)) else {}),
        }

    def start_again(self, text_id: int) -> None:
        """Has Azure transcribe a text's episode again, in the background, then cuts its lines from
        what it heard and translates them (Engine.cut_again). The lines stay as they are until
        then, and if it fails. Raises KeyError for a text that isn't an episode Azure transcribed,
        NotAvailable with no Claude key, and Retranslating when there's nothing to gain or it's
        being worked on already."""
        text = store.get_text(self.engine.conn, text_id)
        episode = podcast_store.of(self.engine.conn, text_id)
        if (
            text is None
            or episode is None
            or podcast_store.transcript(self.engine.conn, episode.feed, episode.guid) is None
        ):
            raise KeyError(text_id)
        if self.engine.write_translation is None:
            raise NotAvailable("The server has no Claude API key yet.")
        if text_id in self.engine.held:
            raise Retranslating("This episode is already being transcribed again.")
        if self.again_usd(text) is None:
            raise Retranslating("This episode's words already have exact times.")
        if self.engine.translating(text_id):
            raise Retranslating("This episode is being translated. Try again when that's done.")
        self._failed.pop(text_id, None)
        self.engine.held.add(text_id)
        task = asyncio.create_task(self._again(text_id, text.language, episode))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _again(
        self, text_id: int, language: Code, episode: podcast_store.PodcastText
    ) -> None:
        """Never raises: this runs unattended."""
        key = (episode.feed, episode.guid)

        async def ask() -> list[Cue]:
            cues = await self._ask(language, *key, episode.audio)
            # With nothing waited for since the transcript was kept, so it's never left with the old
            # lines.
            self.engine.cut_again(text_id)
            return cues

        try:
            await self._once.run(key, ask)
        except TranscribeFailed as e:
            self._failed[text_id] = str(e)
        except Exception as e:
            log.exception("Transcribing text %d again failed", text_id)
            self._failed[text_id] = (
                f"Couldn't transcribe the episode. Try again ({type(e).__name__})."
            )
        finally:
            self.engine.held.discard(text_id)
