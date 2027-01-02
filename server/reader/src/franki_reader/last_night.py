"""The evening a Just talk call is about (docs/read-and-listen/architecture.md, Situations, "Meeting
someone"): the learner was out at the bar, and calls their friend to tell them whom they met there. The
friend wasn't there and has heard none of it, so what really happened is given only for the sake of
following what the learner means. The app sends it all (src/reader/picture/tellFriend.ts).

The same goes for a lesson with the learner's tutor that has just been (`lesson`; "A lesson"), where the friend also has
them use what they learned, by talking about things to count."""

from dataclasses import dataclass


@dataclass(frozen=True)
class LastNight:
    again: bool  # they had met that person there before
    facts: tuple[str, ...]  # what the learner found out, a sentence each: "She loves dogs."
    missing: tuple[str, ...] = ()  # what they didn't: "what she does"
    shared: str = ""  # what's true of the friend too, of those: "love dogs"
    lesson: bool = False  # it was a lesson with their tutor, and the facts are what it was about
    acted: bool = (
        False  # the lesson was a role-play (acting.py), and the facts are what they did in it
    )


def _lesson_note(lesson: LastNight) -> str:
    facts = "\n".join(f"- {f}" for f in lesson.facts)
    if lesson.acted:
        return (
            "The learner has just acted out a situation with their tutor, and this call is for them to tell you about "
            "it. Ask where they went and what happened there, and react to what they say as a friend would. Then talk about "
            "places like it: whether it would go that way for real, a time you were somewhere like that yourself, and "
            "what each of you would do there. You aren't their teacher: never test them, never explain and never say that "
            f"something was wrong. What happened in it:\n{facts}"
        )
    return (
        "The learner has just had a lesson with their tutor, and this call is for them to tell you about it. Ask what "
        "they learned, and react to what they say as a friend would. After an answer or two, talk about everyday "
        "things that would have them use it, a little at a time: what you each bought, what you drank today, what you "
        "have at home, asking how many. Say how many you have yourself when it fits, so that they hear it used. You "
        "aren't their teacher: never test them, never explain and never say that something was wrong. What the lesson "
        f"was about:\n{facts}"
    )


def note(night: LastNight) -> str:
    """For the cached start of the friend's prompt, the same on every turn."""
    if night.lesson:
        return _lesson_note(night)
    who = "saw somebody they had met there before" if night.again else "met somebody new"
    facts = "\n".join(f"- {f}" for f in night.facts)
    asked = (
        f"Last night the learner was out at a bar and {who}, and this call is for them to tell you about "
        "it. You weren't there, and nobody has told you anything about last night. So ask how it was, and "
        "let them tell it: react to what they say, and follow up on that as a friend would, with a little "
        "curiosity. Never go through that person thing by thing, and don't ask one question after another "
        "about them: once you've heard a little, the talk goes wherever the learner takes it."
    )
    really = (
        "What really happened is only for you to follow what the learner means, when a word comes out wrong "
        f"or a phone has written a name down wrong:\n{facts}\n"
        "Never say any of it before the learner has, and never hint that you know it. If what they say is "
        "different, take it as they said it."
    )
    parts = [asked, really]
    if night.missing:
        parts.append(
            f"The learner never found out {' or '.join(night.missing)}, so don't ask about that."
        )
    if night.shared:
        parts.append(
            f"You {night.shared} too. When the learner says so of that person, and only then, be delighted "
            'that it\'s the same for you ("Just like me!"), and you may suggest doing something about it '
            "together."
        )
    return " ".join(parts)


def first(night: LastNight) -> str:
    """What the friend's first line is, in place of asking how the learner is."""
    if night.lesson:
        return "a friendly greeting, then how their lesson was"
    who = "anyone they know was there" if night.again else "they met anyone"
    return f"a friendly greeting, then how last night was and whether {who}"


def feedback_parts(night: LastNight) -> list[str]:
    """So that a name or a word the phone wrote down wrong can be told from one the learner said wrong."""
    return [
        "What the learner's lesson was about, which they were telling their friend:"
        if night.lesson
        else "What the learner was telling their friend about, as it really happened:",
        *(f"- {f}" for f in night.facts),
    ]
