"""The suite runs in UTC+14, as CI does, so a UTC/local mix-up fails here first."""

import os
import time

os.environ.setdefault("TZ", "Pacific/Kiritimati")
time.tzset()
