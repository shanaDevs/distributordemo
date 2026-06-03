# Backend API: Routes & Customers

Connect your Node.js backend to the Customer and Route management UI by implementing the following endpoints. The frontend uses the existing Axios client (`lib/api/client.ts`) with base URL `NEXT_PUBLIC_API_URL` (e.g. `http://localhost:3001/api`).

---

## 1. Routes

### `GET /api/routes`
**Response:** `{ success: true, data: Route[] }`

```ts
interface Route {
  id: number;
  name: string;
  description?: string | null;  // optional
  customerCount?: number;  // optional; frontend shows 0 if missing
  createdAt?: string;
  updatedAt?: string;
}
```

- Return all routes. Include `customerCount` (number of customers with `routeId = this route`) for the dashboard table.

### `GET /api/routes/:id`
**Response:** `{ success: true, data: RouteDetail }`

```ts
interface RouteDetail {
  id: number;
  name: string;
  customerCount?: number;
  customers?: { id: number; name: string; nic?: string; mobile?: string; address?: string }[];
  createdAt?: string;
  updatedAt?: string;
}
```

- Return a single route. Including `customers` is optional; the frontend also fetches customers via `GET /api/customers?routeId=:id` if needed.

### `POST /api/routes`
**Body:** `{ name: string; description?: string }`  
**Response:** `{ success: true, data: Route }`

- Create a new route.

### `PUT /api/routes/:id`
**Body:** `{ name?: string; description?: string }`  
**Response:** `{ success: true, data: Route }`

### `DELETE /api/routes/:id`
**Response:** `{ success: true }`

### `POST /api/routes/:routeId/customers`
**Body:** `{ customerId: number }`  
**Response:** `{ success: true }`

- Assign a customer to this route (set `customer.routeId = routeId`).

### `DELETE /api/routes/:routeId/customers/:customerId`
**Response:** `{ success: true }`

- Remove the customer from the route (set `customer.routeId = null`).

### `GET /api/routes/summary` (optional)
**Response:** `{ success: true, data: { totalRoutes: number } }`

---

## 2. Customers

### `GET /api/customers`
**Query:** `page?: number`, `limit?: number`, `search?: string`, `routeId?: number`  
**Response:** `{ success: true, data: { items: Customer[], totalPages: number, total: number } }`

```ts
interface Customer {
  id: number;
  name: string;
  nic: string;
  mobile: string;
  address?: string;
  routeId?: number | null;
  route?: { id: number; name: string } | null;
  createdAt?: string;
  updatedAt?: string;
}
```

- `routeId`: filter customers by route for the route detail page.
- Pagination: `page`, `limit`; return `total` and `totalPages`.

### `GET /api/customers/:id`
**Response:** `{ success: true, data: Customer }`

### `POST /api/customers`
**Body:** `{ name: string; nic: string; mobile: string; address?: string; routeId?: number | null }`  
**Response:** `{ success: true, data: Customer }`

- Validate NIC (Sri Lankan: 9 digits + V/X or 12 digits) and mobile (10 digits starting with 0 or 9 digits) if you want server-side validation.

### `PUT /api/customers/:id`
**Body:** `{ name?: string; nic?: string; mobile?: string; address?: string; routeId?: number | null }`  
**Response:** `{ success: true, data: Customer }`

### `DELETE /api/customers/:id`
**Response:** `{ success: true }`

### `GET /api/customers/summary` (optional)
**Response:** `{ success: true, data: { totalCustomers: number } }`

---

## 3. Auth

Use the same auth as the rest of the app: the frontend sends the access token in the `Authorization: Bearer <token>` header and uses cookies for refresh. Ensure these routes are protected the same way as `/warehouses`, `/users`, etc.

---

## 4. CORS & base URL

- Backend must allow credentials and the frontend origin (e.g. `http://localhost:3000`) in CORS.
- Set `NEXT_PUBLIC_API_URL` in the client `.env` to your API base (e.g. `http://localhost:3001/api`).
