"""Keeps what follows the ? out of uvicorn's access log. Some routes carry something private there: a
paid podcast's address holds its subscriber's key (GET /api/podcasts/transcript, /api/marks), and a
search or a phrase asked about is the learner's own words. The method, the path and the status are
what the log is read for, so every route's query is left out, a new one's included."""

import logging


def _without_query(record: logging.LogRecord) -> bool:
    # uvicorn's arguments: the client, the method, the path with its query, the HTTP version, the status.
    if isinstance(record.args, tuple):
        record.args = tuple(
            a.partition("?")[0] if isinstance(a, str) and a.startswith("/") else a
            for a in record.args
        )
    return True


def leave_out_queries() -> None:
    """Called once uvicorn has set its logging up (production_app)."""
    logging.getLogger("uvicorn.access").addFilter(_without_query)
