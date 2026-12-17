# Project_Allocation_Tracking_Portal

## Register an admin

1. Generate a private setup code with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. Set `ADMIN_SETUP_CODE` in `Backend/.env` for local development or in the API service's Render environment. Restart the backend to load it.
3. From the login page, select **Register an admin account**. Enter an unused `@skit.ac.in` email, your name and department, a password of 8 to 15 characters, and the setup code.
4. Sign in and open **Profile** from the admin sidebar or account menu. Use it to change your mobile number, profile picture, or password.
5. Remove `ADMIN_SETUP_CODE` from the backend environment and restart or redeploy to close registration. Accounts you created can still sign in.

### Register with Postman

Send `POST http://localhost:8000/api/user/register` with **Body → raw → JSON**. Use the same endpoint as teacher registration and set `role` to `admin`. Replace the email, password, and setup code with your own values.

```json
{
  "name": "Portal Admin",
  "email": "yourname@skit.ac.in",
  "password": "AdminPass123!",
  "role": "admin",
  "department": "CSE",
  "setupCode": "{{adminSetupCode}}"
}
```

Save the backend's `ADMIN_SETUP_CODE` as the Postman variable `adminSetupCode`. The API returns `201 Created`. You can include an optional 10-digit `phoneNo`. To sign in, send the same email and password to `POST /api/user/login`. Use the returned `token.accessToken` as the Bearer Token for `GET /api/user/admin/me`.

## Student sections

Include a `section` string such as `"A"` in the Postman request to `POST /api/user/register` when `role` is `"student"`. Students who already have an account can enter their section once under **Profile → Section**, or send `PATCH /api/student/me/section` with their own Bearer token and JSON body `{"section":"A"}`.

Section codes are case-insensitive. Team Selection lists available students in the same department and section. Creating a team or accepting an invitation requires a section.

## Deploy to Render

Use [render.yaml](render.yaml) to create an API web service and a frontend static site, or apply these settings to your existing services.

| Setting | API web service | Frontend static site |
| --- | --- | --- |
| Root directory | `Backend` | `frontend` |
| Build command | `npm ci --include=dev && npm run build` | `npm ci --include=dev && npm run build` |
| Start command | `npm start` | |
| Health check path | `/health` | |
| Publish directory | | `dist` |
| Rewrite | | `/*` to `/index.html` |

- Set `NODE_VERSION=22` on both services. Set `NODE_ENV=production`, `MONGO_URI`, `DB_NAME`, and `REDIS_URL` on the API. Use a MongoDB deployment and a Redis-compatible service reachable from Render. The auth package requires Redis 6.2 or later.
- Set the API's `FRONTEND_URL` to the frontend's public HTTPS URL and the frontend's `VITE_API_BASE_URL` to the API's public HTTPS URL. Use full URLs without an `/api` suffix. Rebuild the frontend after changing its API URL.
- The Blueprint generates `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. If configuring services manually, set two different random values of at least 32 characters.
- For profile pictures and project uploads, set `CLOUD_NAME`, `API_KEY`, and `API_SECRET` on the API. For password reset emails, set `BREVO_API_KEY` and a verified `SENDER_EMAIL` in Brevo.

For local settings, see [Backend/.env.example](Backend/.env.example). Start the backend with `npm run dev` from `Backend` and the frontend with `npm run dev` from `frontend`. The frontend defaults to `http://localhost:8000` for API requests.

[Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Static site rewrites](https://render.com/docs/redirects-rewrites) · [Render Node.js versions](https://render.com/docs/node-version)
