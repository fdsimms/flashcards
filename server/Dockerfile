# Anki's own sync server, from the `anki` Python package (the same Rust server Anki desktop has
# built in, prebuilt for x86-64 and ARM Linux, so nothing compiles on a small server). Keep
# ANKI_VERSION at or above the newest Anki you sync with; Franki is tested against 26.09.
# Images are pinned by digest, so a rebuild gets exactly the image tested; Dependabot proposes updates
# (../.github/dependabot.yml), and merging one is how a security fix reaches the server.
FROM python:3.13-slim@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f AS anki
ARG ANKI_VERSION=26.09.4
RUN pip install --no-cache-dir "anki==${ANKI_VERSION}" \
 && useradd --create-home --uid 1000 anki \
 && mkdir /data /backups && chown anki:anki /data /backups
USER anki

# Nightly copies of the collection (backup.py), made with the same Anki as the server's.
FROM anki AS backup
COPY backup.py /backup.py
CMD ["python", "/backup.py"]

FROM anki AS sync
ENV SYNC_BASE=/data SYNC_HOST=0.0.0.0 SYNC_PORT=8080
EXPOSE 8080
VOLUME /data
CMD ["python", "-m", "anki.syncserver"]
