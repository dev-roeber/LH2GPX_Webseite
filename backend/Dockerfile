FROM docker.io/library/python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN --mount=type=secret,id=ca sh -c 'if test -f /run/secrets/ca; then export PIP_CERT=/run/secrets/ca; fi; pip install --require-hashes --no-cache-dir -r requirements.txt'
COPY --chmod=755 app/ app/
USER 10001:10001
HEALTHCHECK --interval=30s --timeout=4s CMD ["python","-c","import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health',timeout=2)"]
CMD ["python","-m","app"]
