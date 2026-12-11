# FutsalHub

FutsalHub is a Django and React application for public futsal discovery,
court availability, secure bookings, and tenant-scoped venue operations.

## Run locally

1. Copy `.env.example` to `.env` and replace every placeholder, especially the
   Django secret and PostgreSQL password. Do not commit `.env`.
2. Start the API and PostgreSQL:

   ```powershell
   docker compose up -d --build
   docker compose exec web python manage.py migrate
   docker compose exec web python manage.py createsuperuser
   ```

   The API is available at `http://localhost:8001` and Django Admin at
   `http://localhost:8001/admin/`.
3. Start the frontend in a separate terminal:

   ```powershell
   cd Front-end
   npm install
   npm run dev
   ```

   Vite serves the website at `http://localhost:5173` by default.

## Configuration

Required database and Django settings are listed in `.env.example`:

- `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, and `DJANGO_CSRF_TRUSTED_ORIGINS`
- PostgreSQL connection settings
- `CORS_ALLOWED_ORIGINS`
- `JWT_COOKIE_SECURE=True` in HTTPS production deployments
- a shared `DJANGO_CACHE_BACKEND` in production for throttling and login locks

The production settings enforce HTTPS, secure cookies, HSTS, and a shared cache.

## Main API routes

All API endpoints are rooted at `/api/`.

| Area | Routes |
| --- | --- |
| Authentication | `auth/csrf/`, `auth/register/`, `auth/login/`, `auth/token/refresh/`, `auth/logout/`, `auth/me/`, `auth/profile/`, `auth/password/` |
| Public venues | `venues/`, `venues/{slug}/` |
| Venue management | `venues/manage/`, `venues/manage/{id}/`, `venues/manage/{venue_id}/courts/`, `venues/courts/{id}/`, schedules, exceptions, and memberships beneath those resources |
| Availability and bookings | `bookings/availability/`, `bookings/`, `bookings/{id}/`, `bookings/{id}/status/`, `bookings/manage/`, `bookings/manage/manual/` |
| Superuser reporting | `platform/overview/`, `platform/users/` |

Public list endpoints are paginated. Manager endpoints are isolated by active
venue membership; only owners and managers can change venue, court, schedule,
booking-status, or staff data. Superuser reporting endpoints require a Django
superuser.

## Booking behavior

Afghanistan court hours are local to Kabul. For installations upgraded from an older `.env`, set `DJANGO_TIME_ZONE=Asia/Kabul` and verify that existing court opening hours and future reservation timestamps match the venue’s intended time before deploying. Stored reservation timestamps are not shifted by this setting. Customers can download a private PNG card after requesting a reservation or from their history. Pending means the venue has not yet confirmed the reservation.

- Customer bookings create a `pending` reservation.
- Manager bookings create a `confirmed` reservation and can use either a
  registered customer or walk-in guest details.
- Pending and confirmed bookings block the same court/time range.
- PostgreSQL's exclusion constraint is the final guard against overlap under
  concurrent requests.
- Weekly court hours and a date-specific exception determine availability.

## Verification

Run the backend suite inside the Docker service:

```powershell
docker compose exec web python manage.py test accounts venues bookings
docker compose exec web python manage.py check
```

Run the frontend checks:

```powershell
cd Front-end
npm test
npm run lint
npm run build
```
