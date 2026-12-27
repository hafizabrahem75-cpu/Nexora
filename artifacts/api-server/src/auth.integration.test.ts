import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";

process.env.DATABASE_URL ??= "postgres://nexora:nexora@127.0.0.1:5432/nexora_test";

const [{ default: app }, { db, pool, usersTable }] = await Promise.all([
  import("./app"),
  import("@workspace/db"),
]);

const server = app.listen(0);
await new Promise<void>((resolve, reject) => {
  server.once("listening", resolve);
  server.once("error", reject);
});
const address = server.address();
if (!address || typeof address === "string") throw new Error("Could not determine test server address");
const baseUrl = `http://127.0.0.1:${address.port}/api`;

async function request(path: string, options: RequestInit = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
}

const testEmail = `auth-test-${crypto.randomUUID()}@nexora.invalid`;
const password = "Nexora-Test-Password-2026!";
const username = `test_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

after(async () => {
  await db.delete(usersTable).where(eq(usersTable.email, testEmail));
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await pool.end();
});

test("authentication API: validation, register, login, /me and logout", async () => {
  const invalid = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: "not-an-email", password: "123", name: "", username: "x" }),
  });
  assert.equal(invalid.status, 400);

  const registered = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: testEmail, password, name: "Nexora Test", username }),
  });
  assert.equal(registered.status, 201);
  const registrationBody = await registered.json() as { token: string; user: { id: string; email: string; passwordHash?: string } };
  assert.ok(registrationBody.token);
  assert.equal(registrationBody.user.email, testEmail);
  assert.equal("passwordHash" in registrationBody.user, false);

  const duplicate = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: testEmail, password, name: "Duplicate", username: `${username}_2` }),
  });
  assert.equal(duplicate.status, 409);

  const badLogin = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: testEmail, password: "wrong-password" }),
  });
  assert.equal(badLogin.status, 401);

  const login = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: testEmail, password }),
  });
  assert.equal(login.status, 200);
  const loginBody = await login.json() as { token: string };
  assert.ok(loginBody.token);

  const me = await request("/auth/me", { headers: { authorization: `Bearer ${loginBody.token}` } });
  assert.equal(me.status, 200);
  const meBody = await me.json() as { user: { id: string; email: string; passwordHash?: string } };
  assert.equal(meBody.user.id, registrationBody.user.id);
  assert.equal(meBody.user.email, testEmail);
  assert.equal("passwordHash" in meBody.user, false);

  const unauthenticatedProfile = await request("/auth/profile", {
    method: "PUT",
    body: JSON.stringify({ name: "Should Not Update" }),
  });
  assert.equal(unauthenticatedProfile.status, 401, "profile updates require authentication");

  const invalidProfile = await request("/auth/profile", {
    method: "PUT",
    headers: { authorization: `Bearer ${loginBody.token}` },
    body: JSON.stringify({ name: "" }),
  });
  assert.equal(invalidProfile.status, 400, "invalid profile data must be rejected");

  const profileUpdate = await request("/auth/profile", {
    method: "PUT",
    headers: { authorization: `Bearer ${loginBody.token}` },
    body: JSON.stringify({ name: "Nexora Profile Test", bio: "Integration profile", profileVisibility: "friends" }),
  });
  assert.equal(profileUpdate.status, 200);
  const updatedProfile = await profileUpdate.json() as { user: { id: string; name: string; bio: string; profileVisibility: string; passwordHash?: string } };
  assert.equal(updatedProfile.user.id, registrationBody.user.id);
  assert.equal(updatedProfile.user.name, "Nexora Profile Test");
  assert.equal(updatedProfile.user.bio, "Integration profile");
  assert.equal(updatedProfile.user.profileVisibility, "friends");
  assert.equal("passwordHash" in updatedProfile.user, false);

  const publicProfile = await request(`/users/profile/${registrationBody.user.id}`, {
    headers: { authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(publicProfile.status, 200);
  const publicProfileBody = await publicProfile.json() as { user: { id: string; name: string; bio: string }; stats: { postsCount: number; friendsCount: number; followersCount: number; followingCount: number; isFollowing: boolean } };
  assert.equal(publicProfileBody.user.id, registrationBody.user.id);
  assert.equal(publicProfileBody.user.name, "Nexora Profile Test");
  assert.equal(publicProfileBody.user.bio, "Integration profile");
  assert.equal(publicProfileBody.stats.postsCount, 0);
  assert.equal(publicProfileBody.stats.isFollowing, false);

  const missingProfile = await request("/users/profile/00000000-0000-4000-8000-000000000000", {
    headers: { authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(missingProfile.status, 404, "unknown profile IDs should return 404");

  const logout = await request("/auth/logout", {
    method: "POST",
    headers: { authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(logout.status, 200);

  const afterLogout = await request("/auth/me", { headers: { authorization: `Bearer ${loginBody.token}` } });
  assert.equal(afterLogout.status, 401);

  const anonymous = await request("/auth/me");
  assert.equal(anonymous.status, 401);
});
