# FutsalHub frontend

The public React site is in Afghan Persian and uses RTL layout. Venue and
availability data come from the Django API; no venue fixtures are bundled with
the frontend.

```powershell
cd Front-end
npm install
npm run dev
```

Set `VITE_API_BASE_URL` if the API is not at `http://localhost:8001/api`.
The API must allow the Vite origin through `CORS_ALLOWED_ORIGINS` and
`DJANGO_CSRF_TRUSTED_ORIGINS`. Guest booking does not require login.

Run `npm test`, `npm run lint`, and `npm run build` before deployment.
