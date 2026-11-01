FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

ARG REQUIREMENTS_FILE=requirements/production.txt

COPY requirements ./requirements
RUN pip install --upgrade pip && pip install -r ${REQUIREMENTS_FILE}

COPY . .

EXPOSE 8000

CMD ["gunicorn", "--bind", "0.0.0.0:8000", "config.wsgi:application"]
