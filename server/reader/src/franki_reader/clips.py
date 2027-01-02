"""Lines spoken with Azure outside a text (a situation's lines, a grammar lesson's examples), kept in
the clip cache (`tts.ClipCache`) and served by key from `/api/situations/audio/{key}`."""

from franki_reader.engine import Engine
from franki_reader.languages import LANGUAGES, VOICE_SLOTS, Code
from franki_reader.tts import SLOW_RATE, ClipCache, Synthesize, TtsFailed, billed_chars


async def speak_clip(
    engine: Engine,
    clips: ClipCache | None,
    language: Code,
    slot: str,
    line: str,
    slow: bool = False,
    voice: str | None = None,
) -> tuple[str | None, int]:
    """`line` spoken in one of the language's voices: `slot` is a man or a woman, or the second of
    either (`languages.VOICE_SLOTS`), and anything else a man. Returns the clip's key (None when there's
    no text to speech or Azure failed) and the characters Azure billed for it, 0 when the clip was
    already there. The slow clip (`tts.SLOW_RATE`) is its own, under its own key.

    `voice` is a person's own (character_voices.py). When Azure fails with it, the line is said in the
    slot's voice rather than not at all, and if that works, so it wasn't Azure being out of reach, the
    person's isn't asked for again for a while (`ClipCache.works`)."""
    if clips is None or engine.synthesize is None:
        return None, 0
    usual = engine.voices_for(language)[next((s for s in VOICE_SLOTS if s == slot), "male")]
    own = voice if voice and voice != usual and clips.works(voice, engine.clock()) else None
    if own:
        key, chars = await _speak(engine, engine.synthesize, clips, language, own, line, slow)
        if key:
            return key, chars
    key, chars = await _speak(engine, engine.synthesize, clips, language, usual, line, slow)
    if own and key:
        clips.failed(own, engine.clock())
    return key, chars


async def _speak(
    engine: Engine,
    synthesize: Synthesize,
    clips: ClipCache,
    language: Code,
    voice: str,
    line: str,
    slow: bool,
) -> tuple[str | None, int]:
    key = ClipCache.key(line, f"{voice}@slow{SLOW_RATE}" if slow else voice)
    if clips.path(key) is not None:
        return key, 0
    locale = LANGUAGES[language].locale
    try:
        spoken = await (
            synthesize(line, voice, locale, rate=SLOW_RATE)
            if slow
            else synthesize(line, voice, locale)
        )
    except TtsFailed:
        return None, 0
    clips.write(key, spoken.audio, engine.clock())
    return key, billed_chars(line)
