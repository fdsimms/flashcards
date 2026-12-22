"""Addresses somebody else chose, looked up, checked and connected to by the address checked."""

import asyncio

import httpx
import pytest

from franki_speech.public_web import (
    HostNotFound,
    NotPublic,
    PublicTransport,
    public_addresses,
)

ADDRESSES = {
    "show.example": ["2606:2800:220:1::1", "93.184.216.34"],
    "inside.example": ["10.0.0.5"],
    "half.example": ["93.184.216.35", "127.0.0.1"],
    "nowhere.example": [],
}


async def fake_resolve(host: str, port: int) -> list[str]:
    if host[0].isdigit() or ":" in host:
        return [host]
    if host not in ADDRESSES:
        raise OSError("not found")
    return ADDRESSES[host]


class Site:
    def __init__(self, down: tuple[str, ...] = ()) -> None:
        self.asked: list[httpx.Request] = []
        self.down = down

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.asked.append(request)
        if request.url.host in self.down:
            raise httpx.ConnectError("no route")
        return httpx.Response(200, text="ok")


def get(site: Site, url: str) -> httpx.Response:
    async def go() -> httpx.Response:
        transport = PublicTransport(httpx.MockTransport(site), fake_resolve)
        async with httpx.AsyncClient(transport=transport) as http:
            return await http.get(url)

    return asyncio.run(go())


def test_connects_to_the_address_it_checked_and_still_names_the_host() -> None:
    site = Site()
    answer = get(site, "https://show.example:8443/feed?a=1")
    [asked] = site.asked
    assert str(asked.url) == "https://93.184.216.34:8443/feed?a=1"
    assert asked.headers["host"] == "show.example:8443"
    # What TLS asks for, and checks the certificate against.
    assert asked.extensions["sni_hostname"] == "show.example"
    # The caller sees the address it asked for, so a relative redirect is worked out from that.
    assert str(answer.url) == "https://show.example:8443/feed?a=1"


def test_goes_on_to_the_next_address_when_one_doesnt_answer() -> None:
    site = Site(down=("93.184.216.34",))
    assert get(site, "http://show.example/").text == "ok"
    assert [r.url.host for r in site.asked] == ["93.184.216.34", "2606:2800:220:1::1"]
    with pytest.raises(httpx.ConnectError):
        get(Site(down=("93.184.216.34", "2606:2800:220:1::1")), "http://show.example/")


@pytest.mark.parametrize(
    "url",
    [
        "http://inside.example/",
        "http://half.example/",  # one private address is enough
        "http://127.0.0.1:27701/",
        "http://169.254.169.254/latest/meta-data",
        "http://[::1]/",
        "http://[::ffff:10.0.0.5]/",
        "http://224.0.0.1/",
    ],
)
def test_never_asks_a_private_address(url: str) -> None:
    site = Site()
    with pytest.raises(NotPublic):
        get(site, url)
    assert site.asked == []


def test_a_number_that_is_an_address_is_looked_up_as_one() -> None:
    # The system's own lookup reads these as 127.0.0.1.
    for host in ("2130706433", "0x7f.1", "localhost"):
        with pytest.raises(NotPublic):
            asyncio.run(public_addresses(host, 80))


def test_a_name_with_no_address_couldnt_be_found() -> None:
    for url in ("http://nowhere.example/", "http://unknown.example/"):
        with pytest.raises(HostNotFound, match="couldn't be found"):
            get(Site(), url)
