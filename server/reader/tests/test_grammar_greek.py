"""The points of the Greek course: each is found in a sentence that uses it, and a word with another
job is left alone. Greek's tenses, να and its cases are in test_grammar_europe.py and
test_grammar_morph.py."""

import pytest
from test_grammar_europe import found

from franki_reader import grammar_greek
from franki_reader.grammar import POINTS

CASES: list[tuple[str, str, list[str]]] = [
    ("Είμαι από την Αμερική. Είσαι κουρασμένος;", "eimai", ["είμαι", "είσαι"]),
    ("Διαβάζω πολύ και μιλάω ελληνικά. Πάω σπίτι.", "present", ["διαβάζω", "μιλάω", "πάω"]),
    ("Δουλεύεις πολύ; Δεν μένουν εδώ.", "present", ["δουλεύεις", "μένουν"]),
    ("Γεια σου, μιλάς ελληνικά;", "esis", ["σου", "μιλάς"]),
    ("Συγγνώμη, μιλάτε αγγλικά; Από πού είστε;", "esis", ["μιλάτε", "είστε"]),
    ("Ο αδελφός, η κόρη και ένα σπίτι.", "articles", ["ο", "η", "ένα"]),
    ("Ο αδελφός μου μένει στο σπίτι μας.", "possessive", ["μου", "μας"]),
    ("Αυτό είναι το βιβλίο της. Είναι δικό μου.", "possessive", ["της", "δικό"]),
    ("Έχω μια αδελφή. Έχεις σκύλο;", "echo", ["έχω", "έχεις"]),
    (
        "Μου αρέσει ο καφές. Μου αρέσουν οι ελιές.",
        "mou_aresei",
        ["μου αρέσει", "μου αρέσουν"],
    ),
    ("Δεν καπνίζω.", "den", ["δεν"]),
    ("Δύο καφέδες και πέντε μήλα.", "plural", ["δύο καφέδες", "πέντε μήλα"]),
    ("Τα βιβλία είναι εδώ. Βλέπω τους φίλους μου.", "plural", ["τα βιβλία", "τους φίλους"]),
    ("Υπάρχει ένας φούρνος εδώ. Υπάρχουν δύο.", "yparchei", ["υπάρχει", "υπάρχουν"]),
    ("Είναι στην κουζίνα, στο τραπέζι. Μένω σε ένα σπίτι.", "se", ["στην", "στο", "σε"]),
    ("Έχω μια καινούργια λάμπα. Η τσάντα είναι ακριβή.", "adjectives", ["καινούργια", "ακριβή"]),
    ("Μπορώ να έρθω. Μπορείς να το φέρεις;", "boro_na", ["μπορώ να", "μπορείς να"]),
    ("Πρέπει να φύγω.", "prepei_na", ["πρέπει να"]),
    ("Νομίζω ότι είναι καλή ιδέα. Λέει πως ναι.", "oti", ["ότι", "πως"]),
    ("Ευχαριστώ, γιατρέ! Γεια σου, Νίκο!", "vocative", ["γιατρέ", "νίκο"]),
    ("Παίρνω αυτό το φόρεμα. Εκείνη η φούστα;", "demonstratives", ["αυτό", "εκείνη"]),
    ("Μένω σε αυτή την πόλη.", "demonstratives", ["αυτή"]),
    ("Το φόρεμα; Το παίρνω. Δεν την έχω. Θα τον δω.", "object_pronouns", ["το", "την", "τον"]),
    ("Άνοιξέ το, παρακαλώ.", "object_pronouns", ["το"]),
    ("Σήμερα κάνει πολύ κρύο. Έχει ήλιο. Βρέχει.", "kanei", ["κάνει", "έχει", "βρέχει"]),
    ("Κρυώνω. Δεν πεινάς;", "kryono", ["κρυώνω", "πεινάς"]),
    ("Σηκώνομαι νωρίς. Κοιμάται.", "reflexive", ["σηκώνομαι", "κοιμάται"]),
    ("Κόψε το κρεμμύδι και βάλε λάδι.", "imperative", ["κόψε", "βάλε"]),
    ("Ανοίξτε το παράθυρο. Άνοιξέ το!", "imperative", ["ανοίξτε", "άνοιξέ"]),
    ("Μη φύγεις. Μην το ξεχάσεις!", "imperative", ["μη φύγεις", "μην το ξεχάσεις"]),
    ("Είναι το πιο ήσυχο νησί. Είσαι η καλύτερη!", "superlative", ["το πιο", "η καλύτερη"]),
    ("Πιο πολύ μου αρέσει η θάλασσα.", "superlative", ["πιο πολύ"]),
    ("Με πονάει το κεφάλι. Σε πονάνε τα πόδια;", "ponaei", ["με πονάει", "σε πονάνε"]),
    ("Το σκυλί που μου αρέσει.", "pou", ["που"]),
    ("Γιατί γελάς; Επειδή είναι αστείο.", "giati", ["γιατί", "επειδή"]),
    ("Είναι πιο ψηλός από μένα, και μεγαλύτερος.", "comparative", ["πιο", "μεγαλύτερος"]),
    ("Μου αρέσει πιο πολύ το τσάι από τον καφέ.", "comparative", ["πιο"]),
    ("Θέλω να έρθεις. Ελπίζω να έρθει.", "allos_na", ["θέλω να έρθεις", "ελπίζω να έρθει"]),
    ("Θέλω ο Νίκος να μείνει.", "allos_na", ["να μείνει"]),
    ("Θα ήθελα έναν καφέ. Θα το έπαιρνα.", "tha_imperfect", ["θα ήθελα", "θα το έπαιρνα"]),
    ("Αν βρέξει, θα μείνω.", "an", ["αν"]),
    ("Θα γράφω κάθε μέρα. Θέλω να το διαβάζω.", "aspect", ["θα γράφω", "να το διαβάζω"]),
    ("Θα μιλάω ελληνικά. Να τρως πολύ.", "aspect", ["θα μιλάω", "να τρως"]),
    ("Θα κοιμάσαι όλη μέρα.", "aspect", ["θα κοιμάσαι"]),
]

LEFT_ALONE: list[tuple[str, str]] = [
    # After να, θα and αν it is the form of one action, and έχω πάει is a perfect.
    ("Θέλεις να διαβάζω; Θα δουλεύω.", "present διαβάζω δουλεύω"),
    ("Αν φύγω, θα το πω.", "present"),
    ("Έχεις πάει στην Ελλάδα;", "present"),
    # A command, the past, and words that only end like a verb.
    ("Περιμένετε εδώ, πάνω από το σπίτι, παρακαλώ.", "present πάνω παρακαλώ"),
    ("Χθες μιλήσατε πολύ.", "esis"),
    ("Θέλω σου σπίτι.", "esis"),
    # Το before a verb is "it", and οκτώ and αυτό have no article.
    ("Το παίρνω. Τα θέλω.", "articles"),
    # "To me", "of the", and a greeting.
    ("Το βιβλίο μου αρέσει. Ο Νίκος μου έδωσε νερό.", "possessive"),
    ("Το αυτοκίνητο του Νίκου. Γεια σου!", "possessive"),
    ("Μαζί μου.", "possessive"),
    # A perfect, and the weather.
    ("Έχω γράψει το γράμμα. Έχει ήλιο.", "echo"),
    # One of them, and a price.
    ("Ο φίλος έχει ένα βιβλίο. Κάνει δύο ευρώ.", "plural"),
    # When, and "you".
    ("Φεύγω στις οκτώ. Σε βλέπω. Σε λίγο έρχομαι.", "se"),
    # Well, more and most.
    ("Είμαι καλά. Είναι πιο ακριβό.", "adjectives"),
    ("Μπορώ. Μπορεί.", "boro_na"),
    # He gave it, with an ε that isn't the ending for speaking to someone.
    ("Ο γιατρός ήρθε και ο φίλος μου έφυγε.", "vocative"),
    ("Βλέπω τον Νίκο.", "vocative"),
    ("Αυτός μένει εδώ. Αυτοί γελάνε.", "demonstratives"),
    ("Το φόρεμα είναι ωραίο. Βλέπω τον φίλο μου.", "object_pronouns"),
    ("Τι κάνει; Κάνει καφέ. Έχει σκύλο.", "kanei"),
    ("Ο καφές είναι κρύος.", "kryono"),
    ("Είμαι εδώ και είσαι εκεί.", "reflexive"),
    # He did it, and "not to".
    ("Έκοψε το ψωμί. Χθες δούλεψε πολύ. Ο Νίκος διάβασε.", "imperative"),
    ("Προσπαθώ να μην καπνίζεις. Δεν φεύγεις.", "imperative"),
    ("Είναι πιο ψηλός από μένα.", "superlative"),
    ("Είναι ο πιο ψηλός. Ο δεύτερος δρόμος. Έρχομαι αργότερα.", "comparative"),
    # Where, glad that, and now that.
    ("Πού είναι ο σταθμός; Χαίρομαι που ήρθες. Τώρα που ήρθες, τρώμε.", "pou"),
    # The same person wants it and does it.
    ("Θέλω να φύγω. Θέλεις να φύγεις; Θέλουμε να πάμε.", "allos_na"),
    ("Θα φύγω. Θα το γράψω.", "tha_imperfect"),
    ("Αν και βρέχει, πάω.", "an"),
    # One action, some of it on a stem that looks like the present's.
    ("Θα γράψω. Θέλω να το διαβάσω. Να μην αργήσεις.", "aspect"),
    ("Θα φέρω νερό. Θα γίνω γιατρός. Θα φάω.", "aspect"),
    # One form for both, and "would".
    ("Θα κάνω καφέ. Θα πάμε. Θα περιμένει. Θα είμαι εκεί.", "aspect"),
    ("Θα έμενα εδώ. Θα ήθελα νερό.", "aspect"),
]


@pytest.mark.parametrize(("text", "point", "matches"), CASES)
def test_a_point_is_found(text: str, point: str, matches: list[str]) -> None:
    assert found(text, "el").get(f"el.{point}") == matches


@pytest.mark.parametrize(("text", "said"), LEFT_ALONE)
def test_a_word_with_another_job_is_left_alone(text: str, said: str) -> None:
    point, *words = said.split()
    spans = found(text, "el").get(f"el.{point}", [])
    assert not [s for s in spans if not words or s in words]


def test_a_command_and_would_are_not_another_points() -> None:
    assert "el.past" not in found("Κόψε το κρεμμύδι. Περίμενε!", "el")
    here = found("Θα ήθελα έναν καφέ. Θα έμενα εδώ.", "el")
    assert not {"el.past", "el.imperfect", "el.tha"} & set(here)
    assert found("Θα φύγω. Ήθελα νερό.", "el")["el.tha"] == ["θα"]


def test_from_me_is_not_the_past_of_to_stay() -> None:
    assert "el.past" not in found("Είναι πιο ψηλός από μένα.", "el")


def test_a_pronoun_before_the_verbs_own_i_takes_no_noun() -> None:
    assert found("Τον βλέπω κάθε μέρα.", "el")["el.accusative"] == ["τον"]


def test_every_finder_has_a_case() -> None:
    tested = {f"el.{point}" for _, point, _ in CASES}
    assert set(grammar_greek.FINDERS) - tested == {"el.past", "el.imperfect", "el.tha"}
    assert set(grammar_greek.FINDERS) <= set(POINTS)
