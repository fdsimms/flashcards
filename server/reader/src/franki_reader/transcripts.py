"""An episode's transcript made by Azure, when its show publishes none: paid for once however many ask
for it. The learner's tap on Transcribe (routes/podcasts.py) and automatic preparing
(auto_prepare.py) both come here, so one that asks while the other's call is on its way, which can
take minutes, waits for that one rather than paying for a second."""

from collections.abc import Callable

from franki_speech.transcribe import TranscribeFailed
from franki_speech.transcribe import cost_usd as transcribe_cost

from franki_reader import podcast, podcast_store, store
from franki_reader.engine import Engine
from franki_reader.languages import Code, speech_locale
from franki_reader.once import Once
from franki_reader.video import Cue


class Transcripts:
    def __init__(self, engine: Engine, transcribe: podcast.Transcribe) -> None:
        self.engine = engine
        self.transcribe = transcribe
        self._once: Once[list[Cue]] = Once()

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
            conn, clock = self.engine.conn, self.engine.clock
            kept = podcast_store.transcript(conn, feed.url, episode.guid)
            if kept is not None:
                return kept

            def paid(seconds: float) -> float:
                cost = transcribe_cost(seconds)
                store.save_call_cost(conn, "transcribe", language, clock(), cost)
                if spend is not None:
                    spend(cost)
                return cost

            try:
                found = await self.transcribe(episode.audio, speech_locale(language) or language)
            except TranscribeFailed as e:
                if e.seconds:
                    paid(e.seconds)
                raise
            cost = paid(found.duration_ms / 1000)
            cues = podcast.cues_of(found, language)
            if not cues:
                raise TranscribeFailed("Azure heard no words in this episode in that language.")
            podcast_store.keep_transcript(
                conn, feed.url, episode.guid, cues, podcast.words_of(found), cost, clock()
            )
            return cues

        return await self._once.run((feed.url, episode.guid), ask)
