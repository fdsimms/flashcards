"""How Claude draws a picture for a card when none of Franki's own (icons.py) is of its word: the format,
the look and a few that are right. Read & Listen's note queue draws by it for a new word
(card_pictures.py), and the MCP gives it to Claude as the guide draw-a-picture, so a picture looks like
the rest whichever of them drew it.
"""

from franki_speech.icons import MAX_SHAPES, MAX_SHAPES_LENGTH, drawing_of

# Shown whole, as what to draw like: three things, someone doing something, a quality and a feeling.
EXAMPLES = ("mug", "hat", "key", "to-throw-away", "tall", "angry")

_GUIDE = """\
A picture is of what the word means in general. Someone who has never seen the word should name the thing, \
the action or the quality from it at a glance.

It is one string: shapes joined by |, back to front, in a box 120 wide and 120 high, x to the right and y \
down. A shape is how it is painted, one space, and SVG path data that starts with a capital M:
- #dd4b3e~2.4 M...Z is filled, with a dark ink outline 2.4 wide
- #dd4b3e M...Z is filled, with no outline (shading, a highlight)
- ~3 M... is an ink line 3 wide, and ~3#ffffff M... a white one
A color is # and three or six lowercase hex digits, never eight: nothing is see-through, and no shape is there without being seen. At most \
{shapes} shapes and {length:,} characters, and fewer is better: most need 10 to 25 shapes.

How they look:
- Flat color, like a good sticker: a few large simple shapes, each with the 2.4 ink outline, one darker \
shape with no outline for the shaded side (kept inside the outline), one light line for a highlight.
- The thing fills most of the box, between 4 and 116 both ways. Nothing is cut off, and nothing floats \
unless it does in life.
- Draw exactly the thing, in the view people know it from (an animal and a vehicle from the side), with what \
sets it apart from what looks like it: a hood and a front pocket for a hoodie, or it is a shirt. Get its \
proportions right, and the order of its parts: what is in front is drawn later.
- Only the thing: no ground, no background, no words or letters. When it needs something beside it to be \
understood, that is in #efebe2 with a #b9b2a6 outline.
- Work out where each part goes before you write it: its left, right, top and bottom. Parts that touch do \
touch, legs reach the same ground, outlines close.

A verb is someone doing it, the same person every time: a red shirt (#e4574a, shaded #bf4036), blue jeans \
(#37558f), skin #e6ae82, short dark hair (#3d2e35), seen from the side unless it is done facing you. They are \
110 high, a third of it a large round head, and each arm and leg is one thick line: an ink line with a narrower \
colored line of the same path over it. A hand is the plain round end of an arm, never fingers. What moves is \
shown in blue (#2f7fd0), by an arrow or two or three short lines. Draw the moment that says what is being done, \
with the thing it is done to large and close to the hands.

An adjective is the thing that has it, in full color, beside one that doesn't, in #efebe2 with a #b9b2a6 \
outline, or one thing alone when that says it. A feeling is a face. Don't draw the word verb or adjective, or \
a frame: Franki puts a verb's picture on an arrow and an adjective's on a tag.

These are right:
{examples}"""


def how_to_draw() -> str:
    """The guide with its examples, which are Franki's own drawings as they are now."""
    return _GUIDE.format(
        shapes=MAX_SHAPES,
        length=MAX_SHAPES_LENGTH,
        examples="\n".join(f"{name}: {drawing_of(name)}" for name in EXAMPLES),
    )
