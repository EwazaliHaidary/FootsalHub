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
   Existing data is preserved by the migrations. Configure each venue's
   province and district as needed, add active courts, and set weekly hours
   or date exceptions in the manager interface or Django Admin. A closing
   time of `00:00` means midnight at the end of that working day.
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
- `PUBLIC_BOOKING_RATE` (default `5/minute` per IP) and `BOOKING_PHONE_RATE`
  (default `3/hour` per normalized Afghan phone number)
- `JWT_COOKIE_SECURE=True` in HTTPS production deployments
- a shared `DJANGO_CACHE_BACKEND` in production for throttling and login locks

The production settings enforce HTTPS, secure cookies, HSTS, and a shared cache.
Public booking dates and times use the fixed `Asia/Kabul` timezone.
Set exact production CORS and CSRF origins. Put an additional rate limit at
the reverse proxy or API gateway: DRF cache throttles alone are not atomic
across concurrent workers and should not be the only public abuse control.

## Main API routes

All API endpoints are rooted at `/api/`.

| Area | Routes |
| --- | --- |
| Authentication | `auth/csrf/`, `auth/register/`, `auth/login/`, `auth/token/refresh/`, `auth/logout/`, `auth/me/`, `auth/profile/`, `auth/password/` |
| Public venues | `venues/`, `venues/locations/`, `venues/cities/`, `venues/{slug}/` |
| Venue management | `venues/manage/`, `venues/manage/{id}/`, `venues/manage/{venue_id}/courts/`, `venues/courts/{id}/`, schedules, exceptions, and memberships beneath those resources |
| Availability and bookings | `bookings/availability/`, `bookings/`, `bookings/{id}/`, `bookings/{id}/status/`, `bookings/manage/`, `bookings/manage/manual/` |
| Superuser reporting | `platform/overview/`, `platform/users/` |

Public list endpoints are paginated. Manager endpoints are isolated by active
venue membership; only owners and managers can change venue, court, schedule,
booking-status, or staff data. Superuser reporting endpoints require a Django
superuser.

## Public booking behavior

- Venue filters use `province`, `city`, `district`, and `search` query parameters.
  Public venue responses contain only active venues and courts. Location
  options are derived from active venue records, so existing venues with blank
  province or district need those fields filled by an authorized manager.
- `GET /api/bookings/availability/?court_id=ID&date=YYYY-MM-DD` returns
  consecutive 90-minute `slots` with `available`, `reserved`, or `past`
  status. It returns no customer data. Closed days return no slots.
- `POST /api/bookings/` accepts `court_id`, timezone-aware `start_at`,
  `customer_name`, and `customer_phone`. No account or email is required.
  Afghan local and international phone formats are normalized to E.164.
  Successful bookings are immediately `confirmed` and return a stable
  `FH-########` reference. An overlap returns HTTP 409; a rate limit returns
  HTTP 429. The public confirmation is displayed only after HTTP 201.
- Manager bookings create a `confirmed` reservation and can use either a
  registered customer or walk-in guest details.
- Pending and confirmed bookings block the same court/time range.
- PostgreSQL's exclusion constraint is the final guard against overlap under
  concurrent requests.
- Weekly court hours and a date-specific exception determine availability.
- Bookings and customer phone numbers are visible only to the matching
  authenticated customer or authorized venue staff. Guest details are returned
  to the submitting request and are not available through a public detail URL.

## Verification

Run the backend suite inside the Docker service:

```powershell
docker compose exec web python manage.py test accounts venues bookings
docker compose exec web python manage.py check
docker compose exec web python manage.py makemigrations --check --dry-run
```

Run the frontend checks:

```powershell
cd Front-end
npm test
npm run lint
npm run build
```
