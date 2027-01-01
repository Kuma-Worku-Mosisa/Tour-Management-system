import assert from "node:assert/strict";
import test from "node:test";
import { resolveRoute } from "../js/auth/guards.js";

test("allows only the existing public routes for guests", () => {
  for (const route of ["#home", "#login", "#register"]) {
    assert.deepEqual(resolveRoute(route, null), {
      route: route.slice(1),
      redirect: false,
    });
  }
});

test("the direct registration hash opens the registration route for guests", () => {
  assert.deepEqual(
    resolveRoute("#register", null),
    { route: "register", redirect: false },
  );
});

test("redirects unknown routes to Home and protects Admin routes from guests", () => {
  for (const route of ["#"]) {
    assert.deepEqual(resolveRoute(route, null), {
      route: "home",
      redirect: true,
    });
  }
  assert.deepEqual(resolveRoute("#admin", null), {
    route: "login",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#admin/users", null), {
    route: "login",
    redirect: true,
  });
  for (const route of ["#places", "#tours", "#profile", "#bookings"]) {
    assert.deepEqual(resolveRoute(route, null), {
      route: "login",
      redirect: true,
    });
  }
  assert.deepEqual(resolveRoute("#booking/21", null), {
    route: "login",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#manager", null), {
    route: "login",
    redirect: true,
  });
});

test("redirects authenticated users away from login and registration", () => {
  const session = {
    token: "validated-token",
    expiresAt: null,
    user: { id: 1, full_name: "Customer", role: "Customer" },
  };

  assert.deepEqual(resolveRoute("#home", session), {
    route: "home",
    redirect: false,
  });
  for (const route of ["#login", "#register"]) {
    assert.deepEqual(resolveRoute(route, session), {
      route: "home",
      redirect: true,
    });
  }
});

test("allows discovery routes only for an authenticated Customer", () => {
  const customer = {
    token: "validated-token",
    expiresAt: "opaque-expiry",
    user: { id: 1, full_name: "Customer", role: "Customer" },
  };
  const manager = {
    ...customer,
    user: { ...customer.user, role: "Manager" },
  };

  assert.deepEqual(resolveRoute("#places?keyword=coast", customer), {
    route: "places",
    redirect: false,
    query: new URLSearchParams("keyword=coast"),
  });
  assert.deepEqual(resolveRoute("#place/17", customer), {
    route: "place-detail",
    redirect: false,
    id: "17",
  });
  assert.deepEqual(resolveRoute("#tour/4", manager), {
    route: "home",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#booking/21", customer), {
    route: "booking-detail",
    redirect: false,
    id: "21",
  });
  assert.deepEqual(resolveRoute("#booking/21", manager), {
    route: "home",
    redirect: true,
  });
  for (const route of ["#bookings", "#profile"]) {
    assert.deepEqual(resolveRoute(route, manager), {
      route: "home",
      redirect: true,
    });
  }
  assert.deepEqual(resolveRoute("#place/0", customer), {
    route: "home",
    redirect: true,
  });
});

test("protects the Manager dashboard from guests and other roles", () => {
  const manager = {
    token: "validated-token",
    expiresAt: null,
    user: { id: 8, full_name: "Manager", role: "Manager" },
  };
  const customer = {
    ...manager,
    user: { ...manager.user, role: "Customer" },
  };

  assert.deepEqual(resolveRoute("#manager", manager), {
    route: "manager-overview",
    redirect: false,
  });
  assert.deepEqual(resolveRoute("#manager/plans/27/edit", manager), {
    route: "manager-plan-edit",
    redirect: false,
    id: "27",
  });
  assert.deepEqual(resolveRoute("#manager/participants?schedule_id=41&page=2", manager), {
    route: "manager-participants",
    redirect: false,
    query: new URLSearchParams("schedule_id=41&page=2"),
  });
  assert.deepEqual(resolveRoute("#manager/plans", customer), {
    route: "home",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#manager/schedules", null), {
    route: "login",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#home", manager), {
    route: "manager-overview",
    redirect: true,
  });
});

test("protects Admin routes and parses supported Admin page routes", () => {
  const admin = {
    token: "validated-token",
    expiresAt: null,
    user: { id: 2, full_name: "Admin", role: "Admin" },
  };
  const manager = {
    ...admin,
    user: { ...admin.user, role: "Manager" },
  };
  const customer = {
    ...admin,
    user: { ...admin.user, role: "Customer" },
  };

  assert.deepEqual(resolveRoute("#admin", admin), {
    route: "admin-overview",
    redirect: false,
  });
  assert.deepEqual(resolveRoute("#admin/places/17/edit", admin), {
    route: "admin-place-edit",
    redirect: false,
    id: "17",
  });
  assert.deepEqual(resolveRoute("#admin/plans/21", admin), {
    route: "admin-plan-detail",
    redirect: false,
    id: "21",
  });
  assert.deepEqual(resolveRoute("#admin/participants?schedule_id=31&page=2", admin), {
    route: "admin-participants",
    redirect: false,
    query: new URLSearchParams("schedule_id=31&page=2"),
  });
  assert.deepEqual(resolveRoute("#admin/users", manager), {
    route: "home",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#admin/schedules", customer), {
    route: "home",
    redirect: true,
  });
  assert.deepEqual(resolveRoute("#home", admin), {
    route: "admin-overview",
    redirect: true,
  });
});
