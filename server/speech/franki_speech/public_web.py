"""Reading an address somebody else chose (a podcast's feed and its audio, a recording's link) without
letting it reach the server's own network, where the sync server and the other services answer
anyone.

`PublicTransport` is the check, under an `httpx.AsyncClient`: for every request, each redirect's
included, it looks the host up, refuses it when any of its addresses isn't public, and connects to
the address it checked rather than looking the name up again, so a name that changes its answer in
between can't get past it. The request still names the host it was for (Host, and TLS's name and
certificate check), so a site can't tell. `public_addresses` is the same check for a request made
some other way, which then has to connect to what it returns.
"""

from __future__ import annotations

import asyncio
import ipaddress
import socket
from collections.abc import Awaitable, Callable

import httpx

# How many of a host's addresses are tried, in case the first doesn't answer.
MAX_TRIED = 3

Resolver = Callable[[str, int], Awaitable[list[str]]]


class NotPublic(Exception):
    """An address on a private network, or not one at all: not to be read."""


class HostNotFound(httpx.ConnectError):
    """The host's name has no address."""


async def resolve(host: str, port: int) -> list[str]:
    """Every address `host` resolves to."""
    infos = await asyncio.get_running_loop().getaddrinfo(host, port, type=socket.SOCK_STREAM)
    return [str(info[4][0]) for info in infos]


def is_public(address: str) -> bool:
    # A scoped IPv6 address ("fe80::1%eth0") names its interface after the %.
    ip = ipaddress.ip_address(address.split("%")[0])
    return ip.is_global and not ip.is_multicast


async def public_addresses(host: str, port: int, resolve: Resolver = resolve) -> list[str]:
    """The addresses to reach `host` at, IPv4 first (Docker's network has no IPv6). `NotPublic` when
    any of them is private, `HostNotFound` when there are none."""
    try:
        found = list(dict.fromkeys(await resolve(host, port)))
    except (OSError, UnicodeError) as e:
        raise HostNotFound(f"{host} couldn't be found.") from e
    if not found:
        raise HostNotFound(f"{host} couldn't be found.")
    if not all(is_public(address) for address in found):
        raise NotPublic(f"{host} is on a private network, so it isn't read.")
    return sorted(found, key=lambda address: ":" in address)[:MAX_TRIED]


def port_of(url: httpx.URL) -> int:
    return url.port or (443 if url.scheme == "https" else 80)


class PublicTransport(httpx.AsyncBaseTransport):
    """See the module's docstring. Tests pass a scripted `inner` and `resolve`."""

    def __init__(
        self, inner: httpx.AsyncBaseTransport | None = None, resolve: Resolver = resolve
    ) -> None:
        # No connection is kept for a later request: kept by address, one made for a site would be
        # used for another at the same address, whose certificate was never checked.
        self.inner = inner or httpx.AsyncHTTPTransport(
            limits=httpx.Limits(max_keepalive_connections=0)
        )
        self.resolve = resolve

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        host = request.url.raw_host.decode("ascii")
        addresses = await public_addresses(host, port_of(request.url), self.resolve)
        failed: httpx.TransportError | None = None
        for address in addresses:
            checked = httpx.Request(
                request.method,
                request.url.copy_with(host=address),
                headers=request.headers,
                stream=request.stream,
                extensions={**request.extensions, "sni_hostname": host},
            )
            try:
                return await self.inner.handle_async_request(checked)
            except (httpx.ConnectError, httpx.ConnectTimeout) as e:
                failed = e
        assert failed is not None
        raise failed

    async def aclose(self) -> None:
        await self.inner.aclose()
