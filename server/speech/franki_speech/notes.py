"""What a note's Notes field may say, shared by the MCP's lint and Read & Listen's note queue."""

import re

# A meaning besides the one glossed ("Also means \"to cough\"", "can also mean"). Notes sits below the
# answer, so a meaning written there reads as usage and can't be marked as missed: it belongs in Meaning.
OTHER_SENSE = re.compile(
    r"\b(?:also\s+means?|also\s+meaning|can\s+(?:also\s+)?mean|another\s+meaning|other\s+meanings?)\b",
    re.IGNORECASE,
)
