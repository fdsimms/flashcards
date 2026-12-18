import pytest

from franki_reader.generator import SEASON_EPISODES, StoryContext
from franki_reader.season_plan import PlanFailed, render, request_message

ANSWER = {
    "question": "Will Noi keep the stall?",
    "wants": ["Noi: to keep the stall, but the rent doubles.", "- Lek: to open her own."],
    "episodes": [f"{n}: Episode {n} happens at the market." for n in range(1, 9)],
    "open_threads": ["The rent."],
}


def test_a_plan_is_written_in_the_shape_every_episode_keeps_it_in() -> None:
    plan = render(ANSWER)

    assert plan.startswith("Question: Will Noi keep the stall?\nWants:\n- Noi: to keep")
    # A number or bullet the model put in front isn't doubled.
    assert "\n- Lek: to open her own.\nEpisodes:\n1: Episode 1 happens at the market.\n" in plan
    assert f"\n{SEASON_EPISODES}: Episode {SEASON_EPISODES} happens" in plan
    assert plan.endswith("Open threads:\n- The rent.")


@pytest.mark.parametrize(
    "answer",
    [
        {**ANSWER, "episodes": ANSWER["episodes"][:-1]},
        {**ANSWER, "question": " "},
        ["not", "an", "object"],
    ],
)
def test_a_plan_no_episode_could_follow_is_refused(answer: object) -> None:
    with pytest.raises(PlanFailed):
        render(answer)


def test_a_new_story_is_planned_from_what_it_is_about() -> None:
    asked = request_message(
        StoryContext(episode=1, about="a noodle stall", taken=("Mali (a ghost story)",)), "mystery"
    )

    assert "new story" in asked and "It's about: a noodle stall." in asked
    assert "Invent two to four main characters" in asked
    assert "Genre: write a mystery" in asked
    assert "- Mali (a ghost story)" in asked
    assert f"exactly {SEASON_EPISODES} lines" in asked


def test_a_new_season_is_planned_from_the_story_so_far_and_the_reader_s_choice() -> None:
    story = StoryContext(
        episode=SEASON_EPISODES + 1,
        title="Noi's stall",
        cast="Noi sells noodles.",
        recaps=("Noi opens.", "Noi wins."),
        plan="Question: Will Noi keep the stall?\nOpen threads:\n- Lek's secret.",
        ending=("Noi smiles.",),
        chosen="Noi opens a second stall",
        known=("Noi: sells noodles",),
    )

    asked = request_message(story, "any")

    assert 'season 2 of "Noi\'s stall", starting at episode 9' in asked
    assert "Characters and setting: Noi sells noodles." in asked
    assert "- Noi opens.\n- Noi wins." in asked
    assert "The last season's plan" in asked and "- Lek's secret." in asked
    assert "> Noi smiles." in asked
    assert 'The reader chose what the new season is about: "Noi opens a second stall"' in asked
    assert "- Noi: sells noodles" in asked
    assert "Genre" not in asked
