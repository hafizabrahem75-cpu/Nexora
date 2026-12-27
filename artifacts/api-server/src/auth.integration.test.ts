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
const secondTestEmail = `auth-test-${crypto.randomUUID()}@nexora.invalid`;
const secondUsername = `test_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

after(async () => {
  await db.delete(usersTable).where(eq(usersTable.email, testEmail));
  await db.delete(usersTable).where(eq(usersTable.email, secondTestEmail));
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

  // A second isolated account exercises friendship and follow relationships.
  const secondRegistration = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: secondTestEmail, password, name: "Nexora Friend Test", username: secondUsername }),
  });
  assert.equal(secondRegistration.status, 201);
  const secondBody = await secondRegistration.json() as { token: string; user: { id: string } };
  const firstAuth = { authorization: `Bearer ${loginBody.token}` };
  const secondAuth = { authorization: `Bearer ${secondBody.token}` };

  const selfFriendRequest = await request("/friends/request", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ receiverId: registrationBody.user.id }),
  });
  assert.equal(selfFriendRequest.status, 400, "self friend requests must be rejected");

  const anonymousFriendList = await request("/friends", {});
  assert.equal(anonymousFriendList.status, 401, "friend list requires authentication");

  const sentRequest = await request("/friends/request", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ receiverId: secondBody.user.id }),
  });
  assert.equal(sentRequest.status, 201);
  const sentBody = await sentRequest.json() as { request: { id: string; senderId: string; receiverId: string; status: string } };
  assert.equal(sentBody.request.senderId, registrationBody.user.id);
  assert.equal(sentBody.request.receiverId, secondBody.user.id);
  assert.equal(sentBody.request.status, "pending");

  const duplicateFriendRequest = await request("/friends/request", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ receiverId: secondBody.user.id }),
  });
  assert.equal(duplicateFriendRequest.status, 409, "duplicate pending friend request must be rejected");

  const outgoingRequests = await request("/friends/requests", { headers: firstAuth });
  assert.equal(outgoingRequests.status, 200);
  const outgoingBody = await outgoingRequests.json() as { incoming: unknown[]; outgoing: Array<{ id: string }> };
  assert.equal(outgoingBody.outgoing.length, 1);

  const incomingRequests = await request("/friends/requests", { headers: secondAuth });
  const incomingBody = await incomingRequests.json() as { incoming: Array<{ id: string; senderId: string }>; outgoing: unknown[] };
  assert.equal(incomingBody.incoming.length, 1);
  assert.equal(incomingBody.incoming[0]?.senderId, registrationBody.user.id);

  const accepted = await request(`/friends/accept/${sentBody.request.id}`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({}),
  });
  assert.equal(accepted.status, 200);

  const firstFriends = await request("/friends", { headers: firstAuth });
  const firstFriendsBody = await firstFriends.json() as { friends: Array<{ id: string }> };
  assert.ok(firstFriendsBody.friends.some((friend) => friend.id === secondBody.user.id));

  const secondFriends = await request("/friends", { headers: secondAuth });
  const secondFriendsBody = await secondFriends.json() as { friends: Array<{ id: string }> };
  assert.ok(secondFriendsBody.friends.some((friend) => friend.id === registrationBody.user.id));

  const followSelf = await request(`/follows/${registrationBody.user.id}`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal(followSelf.status, 400, "self-follow must be rejected");

  const followed = await request(`/follows/${secondBody.user.id}`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal(followed.status, 200);
  assert.equal((await followed.json() as { followed: boolean }).followed, true);

  const duplicateFollow = await request(`/follows/${secondBody.user.id}`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal(duplicateFollow.status, 200, "duplicate follow remains idempotent");

  const followers = await request(`/follows/${secondBody.user.id}/followers`, { headers: secondAuth });
  const followersBody = await followers.json() as { followers: Array<{ id: string }> };
  assert.ok(followersBody.followers.some((user) => user.id === registrationBody.user.id));

  const following = await request(`/follows/${registrationBody.user.id}/following`, { headers: firstAuth });
  const followingBody = await following.json() as { following: Array<{ id: string }> };
  assert.ok(followingBody.following.some((user) => user.id === secondBody.user.id));

  const unfollowed = await request(`/follows/${secondBody.user.id}`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal(unfollowed.status, 200);
  const followingAfterUnfollow = await request(`/follows/${registrationBody.user.id}/following`, { headers: firstAuth });
  assert.equal((await followingAfterUnfollow.json() as { following: Array<unknown> }).following.length, 0);

  const removedFriend = await request(`/friends/${secondBody.user.id}`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal(removedFriend.status, 200);
  const friendsAfterRemoval = await request("/friends", { headers: firstAuth });
  assert.equal((await friendsAfterRemoval.json() as { friends: Array<unknown> }).friends.length, 0);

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
