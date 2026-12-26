"""Grammar points for French's course: each small word is found where it does the point's job, and
left alone where it does another."""

import pytest

from franki_reader import grammar_french
from franki_reader.grammar import find_in_lines, points_for
from franki_reader.lexicon import lexicon_from

CASES: list[tuple[str, str, list[str]]] = [
    ("Je suis journaliste et vous êtes de Paris.", "fr.etre", ["suis", "êtes"]),
    ("Où est-il ?", "fr.etre", ["est-il"]),
    (
        "Mon frère habite ici, je travaille et on va au parc.",
        "fr.present",
        ["habite", "travaille", "va"],
    ),
    # Also things: la porte, la ferme, le sort.
    (
        "Il ferme la porte, elle porte une robe et je sors.",
        "fr.present",
        ["ferme", "porte", "sors"],
    ),
    ("Vous étudiez ? Parles-tu anglais ?", "fr.present", ["étudiez", "parles-tu"]),
    ("Vous parlez anglais ? Tu parles anglais ?", "fr.tu_vous", ["vous", "tu"]),
    ("Le chien, l'enfant, les gens et une photo.", "fr.articles", ["le", "l'", "les", "une"]),
    ("Mon frère, ta sœur et leurs enfants.", "fr.possessive", ["mon", "ta", "leurs"]),
    ("J'ai un frère. As-tu un chien ?", "fr.avoir", ["ai", "as-tu"]),
    ("J'aime beaucoup les croissants.", "fr.aimer", ["aime"]),
    ("Je ne veux pas payer. C'est pas moi.", "fr.ne_pas", ["ne", "pas", "pas"]),
    ("Deux pommes et les gâteaux.", "fr.plural", ["deux pommes", "les gâteaux"]),
    ("Beaucoup d'enfants.", "fr.plural", ["beaucoup d' enfants"]),
    ("Je voudrais du pain et de la salade.", "fr.partitive", ["du", "de la"]),
    ("Je n'ai pas de lait.", "fr.partitive", ["pas de"]),
    ("De l'eau ?", "fr.partitive", ["de l'"]),
    ("Il n'y a plus de pain.", "fr.partitive", ["plus de"]),
    ("Il y a un marché ici.", "fr.il_y_a", ["il y a"]),
    ("Il n'y en a pas.", "fr.il_y_a", ["il n' y en a"]),
    ("Y a-t-il une banque ?", "fr.il_y_a", ["y a-t-il"]),
    ("La clé est dans la cuisine, sous la table.", "fr.dans_sur", ["dans", "sous"]),
    ("Un nouveau canapé et une table blanche.", "fr.adjectives", ["nouveau", "blanche"]),
    ("Je vais au musée à côté de la gare.", "fr.aller_a", ["au", "de la"]),
    ("Le livre du professeur est à la maison.", "fr.aller_a", ["du", "à la"]),
    (
        "Est-ce que tu viens ? Qu'est-ce qu'il fait ?",
        "fr.est_ce_que",
        ["est-ce que", "est-ce qu'"],
    ),
    ("On mange ? Où va-t-on ?", "fr.on", ["on", "va-t-on"]),
    ("Je pense que oui. Je crois qu'il est tard.", "fr.je_pense_que", ["pense que", "crois qu'"]),
    ("Je vais chez mon ami.", "fr.chez", ["chez"]),
    ("Ce pull, cet hôtel et celle-ci.", "fr.demonstratives", ["ce", "cet", "celle-ci"]),
    ("Je le prends. Je ne l'ai pas.", "fr.le_la", ["le", "l'"]),
    ("Marc la voit et je vais les acheter.", "fr.le_la", ["la", "les"]),
    ("Prends-le.", "fr.le_la", ["prends-le"]),
    (
        "Il fait très beau. Il ne fait pas chaud.",
        "fr.il_fait",
        ["fait très beau", "fait pas chaud"],
    ),
    ("J'ai froid et je n'ai pas faim.", "fr.avoir_froid", ["ai froid", "ai pas faim"]),
    ("J'ai un peu soif.", "fr.avoir_froid", ["ai un peu soif"]),
    ("Je me lève et il s'habille.", "fr.reflexive", ["me lève", "s' habille"]),
    ("Je dois me coucher.", "fr.reflexive", ["me coucher"]),
    ("Attends !", "fr.imperative", ["attends"]),
    ("Coupe le pain.", "fr.imperative", ["coupe"]),
    ("Ferme la porte.", "fr.imperative", ["ferme"]),
    ("S'il te plaît, ne fume pas.", "fr.imperative", ["fume"]),
    (
        "Lève-toi, dépêchez-vous et donne-le-moi.",
        "fr.imperative",
        [
            "lève-toi",
            "dépêchez-vous",
            "donne-le-moi",
        ],
    ),
    ("Il faut attendre. On ne peut pas fumer.", "fr.il_faut", ["il faut", "on ne peut"]),
    ("Tu en veux ? On n'en a pas.", "fr.en", ["en", "en"]),
    ("Je vais en acheter.", "fr.en", ["en"]),
    ("Merci pour le billet.", "fr.pour", ["pour"]),
    ("Il est déjà arrivé.", "fr.passe_etre", ["est déjà arrivé"]),
    ("C'est la plus belle et le meilleur.", "fr.superlative", ["la plus", "le meilleur"]),
    ("Ce que j'aime le plus, c'est la mer.", "fr.superlative", ["le plus"]),
    ("J'ai mal à la tête et il a très mal au dos.", "fr.avoir_mal", ["ai mal", "a très mal"]),
    ("Je tousse depuis deux jours.", "fr.depuis", ["depuis"]),
    ("Le chien qui dort et la femme que je connais.", "fr.relative", ["qui", "que"]),
    ("C'est le plus beau village que je connais.", "fr.relative", ["que"]),
    ("Je reste parce qu'il pleut.", "fr.parce_que", ["parce qu'"]),
    ("Il n'est plus triste.", "fr.ne_plus", ["n'", "plus"]),
    ("Il est plus grand que moi.", "fr.comparative", ["plus", "que"]),
    ("J'aime plus le thé que le café.", "fr.comparative", ["plus", "que"]),
    ("Si tu as le temps. S'il pleut.", "fr.si", ["si", "s'"]),
    # Typed with a curly apostrophe.
    ("J’ai mal à l’œil et j’en veux.", "fr.en", ["en"]),
]


def found(text: str) -> dict[str, list[str]]:
    ids = tuple(p.id for p in points_for("fr"))
    return {k: v for k, v in find_in_lines([text], lexicon_from([], "fr"), ids).items() if v}


@pytest.mark.parametrize(("text", "point", "matches"), CASES)
def test_each_point_of_the_french_course_is_found(
    text: str, point: str, matches: list[str]
) -> None:
    assert found(text).get(point) == matches


def test_every_finder_here_has_a_case() -> None:
    assert set(grammar_french.FINDERS) <= {point for _, point, _ in CASES}


@pytest.mark.parametrize(
    ("text", "point"),
    [
        ("Il est parti.", "fr.etre"),  # what the past is made with
        ("Est-ce que tu viens ?", "fr.etre"),
        ("La montre et la porte.", "fr.present"),
        ("C'est une belle montre.", "fr.present"),
        ("Je vais partir.", "fr.present"),  # the near future
        ("Attends ici.", "fr.present"),
        ("Il a dit non.", "fr.present"),
        ("Un café, s'il vous plaît.", "fr.tu_vous"),
        ("J'ai rendez-vous.", "fr.tu_vous"),
        ("Je la prends.", "fr.articles"),
        ("Je leur parle.", "fr.possessive"),  # to them
        ("J'ai mangé.", "fr.avoir"),
        ("J'ai faim.", "fr.avoir"),
        ("Il y a deux chats.", "fr.avoir"),
        ("Un pas à gauche.", "fr.ne_pas"),  # a step
        ("Je les prends. Deux fois plus.", "fr.plural"),
        ("La porte du jardin est à côté de la gare.", "fr.partitive"),  # of the
        ("Je parle du film.", "fr.partitive"),
        ("J'ai envie de la voir.", "fr.partitive"),
        ("Il n'a pas plus de temps.", "fr.partitive"),
        ("Je suis arrivé il y a deux ans.", "fr.il_y_a"),  # two years ago
        ("Dans deux jours.", "fr.dans_sur"),
        ("J'ai froid et il fait froid.", "fr.adjectives"),
        ("Le petit déjeuner.", "fr.adjectives"),
        ("Au revoir !", "fr.aller_a"),
        ("Je voudrais du pain et des œufs.", "fr.aller_a"),  # some
        ("Je commence à la voir.", "fr.aller_a"),
        ("Est-ce ton frère ?", "fr.est_ce_que"),
        ("Je pense à toi.", "fr.je_pense_que"),
        ("C'est ce que je veux et ce sont mes amis.", "fr.demonstratives"),  # it, what
        ("La cuisine, le verre et la mer.", "fr.le_la"),
        ("La montre est là et les soupes sont ici.", "fr.le_la"),
        ("Il fait la cuisine.", "fr.il_fait"),
        ("Il fait froid.", "fr.avoir_froid"),
        ("Il me voit. S'il vient.", "fr.reflexive"),
        ("Je m'appelle Léa.", "fr.reflexive"),  # learned as a phrase
        ("Tu ne fumes pas et Marc ne fume pas.", "fr.imperative"),
        ("Porte fermée. Table libre.", "fr.imperative"),
        ("Excusez-moi, où allons-nous ?", "fr.imperative"),
        ("On mange ici.", "fr.il_faut"),
        ("Je vais en France en voiture.", "fr.en"),
        ("Dix pour cent.", "fr.pour"),
        ("J'ai mal dormi. C'est pas mal.", "fr.avoir_mal"),  # slept badly
        ("Je pense que c'est bon.", "fr.relative"),
        ("Il est plus grand que mon frère.", "fr.relative"),
        ("Ma mère dit que tu viens.", "fr.relative"),
        ("Je dis à ma sœur que je viens.", "fr.relative"),
        ("Je veux plus de pain. Moi non plus.", "fr.ne_plus"),  # more; either
        ("Il n'est pas plus grand.", "fr.ne_plus"),
        ("C'est le plus beau. Il n'est plus triste.", "fr.comparative"),
        ("J'aime plus le thé parce que c'est bon.", "fr.comparative"),
        ("C'est si beau. Mais si !", "fr.si"),  # so; yes
        ("S'il te plaît.", "fr.si"),
    ],
)
def test_a_french_word_with_another_job_is_left_alone(text: str, point: str) -> None:
    assert point not in found(text)
