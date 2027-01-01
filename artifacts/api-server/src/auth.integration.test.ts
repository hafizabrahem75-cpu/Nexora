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

  // Feed and post lifecycle: creation, visibility in feeds, ownership, edit and delete.
  const anonymousFeed = await request("/community/posts");
  assert.equal(anonymousFeed.status, 401, "feed requires authentication");

  const invalidPost = await request("/community/posts", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ content: "" }),
  });
  assert.equal(invalidPost.status, 400, "empty posts must be rejected");

  const createdPost = await request("/community/posts", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ content: "Nexora integration post" }),
  });
  assert.equal(createdPost.status, 201);
  const createdPostBody = await createdPost.json() as { post: { id: string; content: string; author: { id: string }; likesCount: number; commentsCount: number } };
  assert.equal(createdPostBody.post.content, "Nexora integration post");
  assert.equal(createdPostBody.post.author.id, registrationBody.user.id);
  assert.equal(createdPostBody.post.likesCount, 0);
  assert.equal(createdPostBody.post.commentsCount, 0);
  const postId = createdPostBody.post.id;

  // Hashtags and real-user mentions are persisted and mention notifications are scoped.
  const taggedMentionPost = await request("/community/posts", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ content: `Community launch #NexoraCommunity #Tech @${secondUsername}` }),
  });
  assert.equal(taggedMentionPost.status, 201);
  const taggedMentionBody = await taggedMentionPost.json() as { post: { id: string } };
  const taggedMentionPostId = taggedMentionBody.post.id;

  const tagResults = await request("/community/tags/NexoraCommunity/posts", { headers: firstAuth });
  assert.equal(tagResults.status, 200);
  const tagResultsBody = await tagResults.json() as { posts: Array<{ id: string }>; count: number };
  assert.ok(tagResultsBody.posts.some((post) => post.id === taggedMentionPostId));
  assert.equal(tagResultsBody.count, tagResultsBody.posts.length);

  const invalidTag = await request("/community/tags/x/posts", { headers: firstAuth });
  assert.equal(invalidTag.status, 400);
  const anonymousTagSearch = await request("/community/tags/NexoraCommunity/posts");
  assert.equal(anonymousTagSearch.status, 401);

  const secondNotifications = await request("/notifications", { headers: secondAuth });
  assert.equal(secondNotifications.status, 200);
  const secondNotificationsBody = await secondNotifications.json() as { notifications: Array<{ type: string; data: { postId?: string } }> };
  assert.ok(secondNotificationsBody.notifications.some((item) =>
    item.type === "post_mention" && item.data?.postId === taggedMentionPostId
  ), "mentioned account should receive a notification referencing the post");

  const firstNotifications = await request("/notifications", { headers: firstAuth });
  const firstNotificationsBody = await firstNotifications.json() as { notifications: Array<{ type: string; data: { postId?: string } }> };
  assert.equal(firstNotificationsBody.notifications.some((item) =>
    item.type === "post_mention" && item.data?.postId === taggedMentionPostId
  ), false, "mention notification must not be sent to the post author");

  // Community post search: authenticated, bounded input and literal text matching.
  const anonymousSearch = await request("/community/posts/search?q=Nexora");
  assert.equal(anonymousSearch.status, 401, "post search requires authentication");

  const invalidShortSearch = await request("/community/posts/search?q=x", { headers: firstAuth });
  assert.equal(invalidShortSearch.status, 400, "search terms shorter than two characters must be rejected");

  const invalidSearchLimit = await request("/community/posts/search?q=Nexora&limit=999", { headers: firstAuth });
  assert.equal(invalidSearchLimit.status, 400, "search result limit must be bounded");

  const matchingSearch = await request("/community/posts/search?q=Nexora%20integration", { headers: firstAuth });
  assert.equal(matchingSearch.status, 200);
  const matchingSearchBody = await matchingSearch.json() as { posts: Array<{ id: string; content: string; isLiked: boolean; images: unknown[] }>; count: number };
  assert.ok(matchingSearchBody.posts.some((post) => post.id === postId && post.content === "Nexora integration post"));
  assert.equal(matchingSearchBody.count, matchingSearchBody.posts.length);

  const noMatchSearch = await request("/community/posts/search?q=definitely-no-such-post-phrase", { headers: firstAuth });
  assert.equal(noMatchSearch.status, 200);
  assert.equal((await noMatchSearch.json() as { posts: unknown[] }).posts.length, 0);

  const mainFeed = await request("/community/posts", { headers: firstAuth });
  assert.equal(mainFeed.status, 200);
  const mainFeedBody = await mainFeed.json() as { posts: Array<{ id: string; content: string; isLiked: boolean }> };
  assert.ok(mainFeedBody.posts.some((post) => post.id === postId && post.content === "Nexora integration post"));

  const followingFeed = await request("/community/posts/following", { headers: firstAuth });
  assert.equal(followingFeed.status, 200);
  const followingFeedBody = await followingFeed.json() as { posts: Array<{ id: string }> };
  assert.ok(followingFeedBody.posts.some((post) => post.id === postId), "following feed includes own posts");

  const otherUserEdit = await request(`/community/posts/${postId}`, {
    method: "PUT", headers: secondAuth, body: JSON.stringify({ content: "Unauthorized edit" }),
  });
  assert.equal(otherUserEdit.status, 403, "only post owner can edit");

  const invalidEdit = await request(`/community/posts/${postId}`, {
    method: "PUT", headers: firstAuth, body: JSON.stringify({ content: "" }),
  });
  assert.equal(invalidEdit.status, 400, "empty post edits must be rejected");

  const editedPost = await request(`/community/posts/${postId}`, {
    method: "PUT", headers: firstAuth, body: JSON.stringify({ content: "Nexora edited post" }),
  });
  assert.equal(editedPost.status, 200);
  assert.equal((await editedPost.json() as { post: { content: string } }).post.content, "Nexora edited post");

  // Likes: one row per user/post, idempotent repeated likes and stable counters.
  const anonymousLike = await request(`/community/posts/${postId}/like`, { method: "POST" });
  assert.equal(anonymousLike.status, 401);

  const firstLike = await request(`/community/posts/${postId}/like`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal(firstLike.status, 200);
  assert.equal((await firstLike.json() as { likesCount: number }).likesCount, 1);

  const duplicateLike = await request(`/community/posts/${postId}/like`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal((await duplicateLike.json() as { likesCount: number }).likesCount, 1);

  const secondLike = await request(`/community/posts/${postId}/like`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({}),
  });
  assert.equal((await secondLike.json() as { likesCount: number }).likesCount, 2);

  const likesList = await request(`/community/posts/${postId}/likes`, { headers: firstAuth });
  assert.equal(likesList.status, 200);
  assert.equal((await likesList.json() as { likes: unknown[] }).likes.length, 2);

  const firstUnlike = await request(`/community/posts/${postId}/like`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal((await firstUnlike.json() as { likesCount: number }).likesCount, 1);

  const duplicateUnlike = await request(`/community/posts/${postId}/like`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal((await duplicateUnlike.json() as { likesCount: number }).likesCount, 1);

  // Comments: authenticated creation, validation, list and counter updates.
  const anonymousComment = await request(`/community/posts/${postId}/comments`, {
    method: "POST", body: JSON.stringify({ content: "anonymous" }),
  });
  assert.equal(anonymousComment.status, 401);

  const invalidComment = await request(`/community/posts/${postId}/comments`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({ content: "" }),
  });
  assert.equal(invalidComment.status, 400);

  const createdComment = await request(`/community/posts/${postId}/comments`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({ content: "Nexora integration comment" }),
  });
  assert.equal(createdComment.status, 201);
  const commentBody = await createdComment.json() as { comment: { id: string; content: string; parentCommentId: string | null; author: { id: string } }; commentsCount: number };
  assert.equal(commentBody.comment.content, "Nexora integration comment");
  assert.equal(commentBody.comment.author.id, secondBody.user.id);
  assert.equal(commentBody.commentsCount, 1);
  assert.equal(commentBody.comment.parentCommentId, null);

  const createdReply = await request(`/community/posts/${postId}/comments`, {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ content: "Nexora reply to comment", parentCommentId: commentBody.comment.id }),
  });
  assert.equal(createdReply.status, 201);
  const replyBody = await createdReply.json() as { comment: { id: string; parentCommentId: string }; commentsCount: number };
  assert.equal(replyBody.comment.parentCommentId, commentBody.comment.id);
  assert.equal(replyBody.commentsCount, 2);

  const invalidCrossPostReply = await request(`/community/posts/${postId}/comments`, {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ content: "Invalid parent", parentCommentId: "00000000-0000-4000-8000-000000000000" }),
  });
  assert.equal(invalidCrossPostReply.status, 404, "reply parent must belong to the same post");

  const nestedReply = await request(`/community/posts/${postId}/comments`, {
    method: "POST", headers: secondAuth,
    body: JSON.stringify({ content: "Reply to a reply must be rejected", parentCommentId: replyBody.comment.id }),
  });
  assert.equal(nestedReply.status, 400, "the current mobile thread UI supports one reply level only");

  const anonymousCommentLike = await request(`/community/comments/${commentBody.comment.id}/like`, { method: "POST" });
  assert.equal(anonymousCommentLike.status, 401);
  const commentLike = await request(`/community/comments/${commentBody.comment.id}/like`, { method: "POST", headers: firstAuth });
  assert.equal(commentLike.status, 200);
  assert.deepEqual(await commentLike.json(), { likedByMe: true, likesCount: 1 });
  const duplicateCommentLike = await request(`/community/comments/${commentBody.comment.id}/like`, { method: "POST", headers: firstAuth });
  assert.deepEqual(await duplicateCommentLike.json(), { likedByMe: true, likesCount: 1 });
  const replyCommentLike = await request(`/community/comments/${replyBody.comment.id}/like`, { method: "POST", headers: secondAuth });
  assert.deepEqual(await replyCommentLike.json(), { likedByMe: true, likesCount: 1 });
  const commentLikesList = await request(`/community/posts/${postId}/comments`, { headers: firstAuth });
  const commentLikesBody = await commentLikesList.json() as { comments: Array<{ id: string; likesCount: number; likedByMe: boolean }> };
  assert.equal(commentLikesBody.comments.find((item) => item.id === commentBody.comment.id)?.likesCount, 1);
  assert.equal(commentLikesBody.comments.find((item) => item.id === commentBody.comment.id)?.likedByMe, true);
  const removeCommentLike = await request(`/community/comments/${commentBody.comment.id}/like`, { method: "DELETE", headers: firstAuth });
  assert.deepEqual(await removeCommentLike.json(), { likedByMe: false, likesCount: 0 });

  const forbiddenCommentDelete = await request(`/community/comments/${commentBody.comment.id}`, { method: "DELETE", headers: firstAuth });
  assert.equal(forbiddenCommentDelete.status, 403, "only the comment author may delete it");
  const deleteParentComment = await request(`/community/comments/${commentBody.comment.id}`, { method: "DELETE", headers: secondAuth });
  assert.equal(deleteParentComment.status, 200);
  const deletedParentBody = await deleteParentComment.json() as { deleted: boolean; commentIds: string[]; commentsCount: number };
  assert.equal(deletedParentBody.deleted, true);
  assert.equal(deletedParentBody.commentIds.length, 2, "deleting a parent also deletes its replies");
  assert.equal(deletedParentBody.commentsCount, 0);

  const commentList = await request(`/community/posts/${postId}/comments`, { headers: firstAuth });
  assert.equal(commentList.status, 200);
  const commentListBody = await commentList.json() as { comments: Array<{ id: string; content: string; parentCommentId: string | null }> };
  assert.equal(commentListBody.comments.length, 0, "deleted parent and reply must no longer be returned");

  const postAfterInteractions = await request("/community/posts", { headers: firstAuth });
  const postAfterInteractionsBody = await postAfterInteractions.json() as { posts: Array<{ id: string; likesCount: number; commentsCount: number }> };
  const interactedPost = postAfterInteractionsBody.posts.find((post) => post.id === postId);
  assert.ok(interactedPost);
  assert.equal(interactedPost.likesCount, 1);
  assert.equal(interactedPost.commentsCount, 0);

  // Notifications: like/comment events reach only the post owner and can be marked read.
  let ownerNotifications: Array<{ id: string; type: string; read: boolean; userId: string }> = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await request("/notifications", { headers: firstAuth });
    assert.equal(response.status, 200);
    ownerNotifications = (await response.json() as { notifications: typeof ownerNotifications }).notifications;
    if (ownerNotifications.some((item) => item.type === "post_liked") &&
        ownerNotifications.some((item) => item.type === "post_commented")) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.ok(ownerNotifications.some((item) => item.type === "post_liked"), "post owner receives a like notification");
  assert.ok(ownerNotifications.some((item) => item.type === "post_commented"), "post owner receives a comment notification");
  assert.ok(ownerNotifications.every((item) => item.userId === registrationBody.user.id), "notifications are scoped to their recipient");

  const unreadCount = await request("/notifications/unread-count", { headers: firstAuth });
  assert.equal(unreadCount.status, 200);
  assert.ok((await unreadCount.json() as { count: number }).count >= 2);

  const invalidMarkRead = await request("/notifications/mark-read", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ ids: [] }),
  });
  assert.equal(invalidMarkRead.status, 400);

  const likeNotification = ownerNotifications.find((item) => item.type === "post_liked")!;
  const markOneRead = await request("/notifications/mark-read", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ ids: [likeNotification.id] }),
  });
  assert.equal(markOneRead.status, 200);
  const unreadAfterOne = await request("/notifications/unread-count", { headers: firstAuth });
  assert.ok((await unreadAfterOne.json() as { count: number }).count >= 1);

  const markAllRead = await request("/notifications/mark-read", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ all: true }),
  });
  assert.equal(markAllRead.status, 200);
  const unreadAfterAll = await request("/notifications/unread-count", { headers: firstAuth });
  assert.equal((await unreadAfterAll.json() as { count: number }).count, 0);

  const anonymousNotifications = await request("/notifications");
  assert.equal(anonymousNotifications.status, 401);

  // Direct messaging requires friendship and enforces participant-only access.
  const anonymousConversations = await request("/conversations");
  assert.equal(anonymousConversations.status, 401);

  const conversationWithoutFriendship = await request("/conversations", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ friendId: secondBody.user.id }),
  });
  assert.equal(conversationWithoutFriendship.status, 403, "non-friends cannot open a direct conversation");

  const renewedFriendRequest = await request("/friends/request", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ receiverId: secondBody.user.id }),
  });
  assert.equal(renewedFriendRequest.status, 201);
  const renewedRequestBody = await renewedFriendRequest.json() as { request: { id: string } };
  const renewedAcceptance = await request(`/friends/accept/${renewedRequestBody.request.id}`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({}),
  });
  assert.equal(renewedAcceptance.status, 200);

  const invalidConversation = await request("/conversations", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ friendId: "not-a-uuid" }),
  });
  assert.equal(invalidConversation.status, 400);

  const openedConversation = await request("/conversations", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ friendId: secondBody.user.id }),
  });
  assert.equal(openedConversation.status, 201);
  const conversationBody = await openedConversation.json() as { conversationId: string };
  assert.ok(conversationBody.conversationId);

  const existingConversation = await request("/conversations", {
    method: "POST", headers: secondAuth, body: JSON.stringify({ friendId: registrationBody.user.id }),
  });
  assert.equal(existingConversation.status, 200, "opening the same DM must reuse the existing conversation");
  assert.equal((await existingConversation.json() as { conversationId: string }).conversationId, conversationBody.conversationId);

  const emptyMessage = await request(`/conversations/${conversationBody.conversationId}/messages`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({ content: "" }),
  });
  assert.equal(emptyMessage.status, 400, "empty messages must be rejected");

  const sentMessage = await request(`/conversations/${conversationBody.conversationId}/messages`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({ content: "Hello from Nexora integration test" }),
  });
  assert.equal(sentMessage.status, 201);
  const sentMessageBody = await sentMessage.json() as { message: { id: string; content: string; senderId: string; conversationId: string } };
  assert.equal(sentMessageBody.message.content, "Hello from Nexora integration test");
  assert.equal(sentMessageBody.message.senderId, registrationBody.user.id);
  assert.equal(sentMessageBody.message.conversationId, conversationBody.conversationId);

  const receivedMessages = await request(`/conversations/${conversationBody.conversationId}/messages`, {
    headers: secondAuth,
  });
  assert.equal(receivedMessages.status, 200);
  const receivedMessagesBody = await receivedMessages.json() as { messages: Array<{ id: string; content: string }> };
  assert.ok(receivedMessagesBody.messages.some((message) => message.id === sentMessageBody.message.id));

  const secondSentMessage = await request(`/conversations/${conversationBody.conversationId}/messages`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({ content: "Reply received" }),
  });
  assert.equal(secondSentMessage.status, 201);

  const conversationList = await request("/conversations", { headers: firstAuth });
  assert.equal(conversationList.status, 200);
  const conversationListBody = await conversationList.json() as { conversations: Array<{ id: string; otherUser: { id: string }; lastMessage: { content: string }; unreadCount: number }> };
  const listedConversation = conversationListBody.conversations.find((item) => item.id === conversationBody.conversationId);
  assert.ok(listedConversation);
  assert.equal(listedConversation.otherUser.id, secondBody.user.id);
  assert.equal(listedConversation.lastMessage.content, "Reply received");
  assert.equal(listedConversation.unreadCount, 1);

  const anonymousMessages = await request(`/conversations/${conversationBody.conversationId}/messages`);
  assert.equal(anonymousMessages.status, 401);

  const outsiderConversation = await request("/conversations/00000000-0000-4000-8000-000000000000/messages", {
    headers: firstAuth,
  });
  assert.equal(outsiderConversation.status, 403);

  const outsiderSend = await request("/conversations/00000000-0000-4000-8000-000000000000/messages", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ content: "unauthorized" }),
  });
  assert.equal(outsiderSend.status, 403);

  // Save/report post actions: authentication, idempotency and input validation.
  const anonymousSave = await request(`/community/posts/${postId}/save`, { method: "POST" });
  assert.equal(anonymousSave.status, 401);

  const savedPost = await request(`/community/posts/${postId}/save`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal(savedPost.status, 200);
  assert.equal((await savedPost.json() as { saved: boolean }).saved, true);

  const savedPostAgain = await request(`/community/posts/${postId}/save`, {
    method: "POST", headers: firstAuth, body: JSON.stringify({}),
  });
  assert.equal((await savedPostAgain.json() as { saved: boolean }).saved, true);

  const unsavedPost = await request(`/community/posts/${postId}/save`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal((await unsavedPost.json() as { saved: boolean }).saved, false);

  const invalidReport = await request(`/community/posts/${postId}/report`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({ reason: "invalid-reason" }),
  });
  assert.equal(invalidReport.status, 400);

  const firstReport = await request(`/community/posts/${postId}/report`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({ reason: "spam" }),
  });
  assert.equal(firstReport.status, 200);
  assert.equal((await firstReport.json() as { reported: boolean }).reported, true);

  const duplicateReport = await request(`/community/posts/${postId}/report`, {
    method: "POST", headers: secondAuth, body: JSON.stringify({ reason: "spam" }),
  });
  assert.equal(duplicateReport.status, 409);

  const missingReport = await request("/community/posts/00000000-0000-4000-8000-000000000000/report", {
    method: "POST", headers: secondAuth, body: JSON.stringify({ reason: "other" }),
  });
  assert.equal(missingReport.status, 404);

  // Image upload: verify MIME signatures, server-derived ownership and one-time linking.
  const tinyPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/XioAAAAASUVORK5CYII=";
  const anonymousUpload = await request("/community/images", {
    method: "POST", body: JSON.stringify({ mimeType: "image/png", data: tinyPng }),
  });
  assert.equal(anonymousUpload.status, 401);

  const spoofedImage = await request("/community/images", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ mimeType: "image/jpeg", data: tinyPng }),
  });
  assert.equal(spoofedImage.status, 422);

  const invalidImage = await request("/community/images", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ mimeType: "image/png", data: "bm90YW5pbWFnZQ==" }),
  });
  assert.equal(invalidImage.status, 422);

  const uploadedImage = await request("/community/images", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ mimeType: "image/png", data: tinyPng }),
  });
  assert.equal(uploadedImage.status, 201);
  const uploadedImageBody = await uploadedImage.json() as { imageId: string };
  assert.ok(uploadedImageBody.imageId);

  const unlinkedImageRead = await request(`/community/images/${uploadedImageBody.imageId}`);
  assert.equal(unlinkedImageRead.status, 404, "unlinked uploads must not be publicly accessible");

  const stolenImageLink = await request("/community/posts", {
    method: "POST", headers: secondAuth,
    body: JSON.stringify({ content: "Attempt to claim another user's image", imageId: uploadedImageBody.imageId }),
  });
  assert.equal(stolenImageLink.status, 409, "image ownership must be enforced");

  const imagePost = await request("/community/posts", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ content: "Nexora image integration post", imageId: uploadedImageBody.imageId }),
  });
  assert.equal(imagePost.status, 201);
  const imagePostBody = await imagePost.json() as { post: { id: string; images: Array<{ id: string; mimeType: string }> } };
  assert.equal(imagePostBody.post.images.length, 1);
  assert.equal(imagePostBody.post.images[0]!.id, uploadedImageBody.imageId);
  assert.equal(imagePostBody.post.images[0]!.mimeType, "image/png");

  const linkedImageRead = await request(`/community/images/${uploadedImageBody.imageId}`);
  assert.equal(linkedImageRead.status, 200);
  assert.equal(linkedImageRead.headers.get("content-type"), "image/png");

  const otherUserDelete = await request(`/community/posts/${postId}`, {
    method: "DELETE", headers: secondAuth,
  });
  assert.equal(otherUserDelete.status, 403, "only post owner can delete");

  const deletedPost = await request(`/community/posts/${postId}`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal(deletedPost.status, 200);
  assert.equal((await deletedPost.json() as { deleted: boolean }).deleted, true);

  const deletedPostLookup = await request("/community/posts", { headers: firstAuth });
  const deletedPostFeed = await deletedPostLookup.json() as { posts: Array<{ id: string }> };
  assert.equal(deletedPostFeed.posts.some((post) => post.id === postId), false);

  const missingPostDelete = await request(`/community/posts/${postId}`, {
    method: "DELETE", headers: firstAuth,
  });
  assert.equal(missingPostDelete.status, 404);

  // Notes: content CRUD and ownership isolation.
  const anonymousNotes = await request("/notes");
  assert.equal(anonymousNotes.status, 401);

  const invalidNote = await request("/notes", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ content: "" }),
  });
  assert.equal(invalidNote.status, 400);

  const createdNote = await request("/notes", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ content: "Nexora private note" }),
  });
  assert.equal(createdNote.status, 201);
  const noteBody = await createdNote.json() as { note: { id: string; content: string; userId: string } };
  assert.equal(noteBody.note.content, "Nexora private note");
  assert.equal(noteBody.note.userId, registrationBody.user.id);
  const noteId = noteBody.note.id;

  const ownerNotes = await request("/notes", { headers: firstAuth });
  assert.ok(((await ownerNotes.json()) as { notes: Array<{ id: string }> }).notes.some((note) => note.id === noteId));

  const otherNotes = await request("/notes", { headers: secondAuth });
  assert.equal(((await otherNotes.json()) as { notes: Array<{ id: string }> }).notes.some((note) => note.id === noteId), false);

  const otherNoteUpdate = await request(`/notes/${noteId}`, {
    method: "PATCH", headers: secondAuth, body: JSON.stringify({ content: "intrusion" }),
  });
  assert.equal(otherNoteUpdate.status, 404);

  const updatedNote = await request(`/notes/${noteId}`, {
    method: "PATCH", headers: firstAuth, body: JSON.stringify({ content: "Updated Nexora private note" }),
  });
  assert.equal(updatedNote.status, 200);
  assert.equal((await updatedNote.json() as { note: { content: string } }).note.content, "Updated Nexora private note");

  const deletedNote = await request(`/notes/${noteId}`, { method: "DELETE", headers: firstAuth });
  assert.equal(deletedNote.status, 200);
  assert.equal((await request(`/notes/${noteId}`, { method: "DELETE", headers: firstAuth })).status, 404);

  // Tasks: authenticated CRUD, completion/reminder updates and per-user isolation.
  const anonymousTasks = await request("/tasks");
  assert.equal(anonymousTasks.status, 401);

  const invalidTask = await request("/tasks", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ title: "" }),
  });
  assert.equal(invalidTask.status, 400);

  const createdTask = await request("/tasks", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ title: "Nexora task integration", reminderAt: "2027-01-10T10:00:00.000Z" }),
  });
  assert.equal(createdTask.status, 201);
  const taskBody = await createdTask.json() as { task: { id: string; title: string; completed: boolean; userId: string; reminderAt: string | null } };
  assert.equal(taskBody.task.title, "Nexora task integration");
  assert.equal(taskBody.task.completed, false);
  assert.equal(taskBody.task.userId, registrationBody.user.id);
  const taskId = taskBody.task.id;

  const firstTaskList = await request("/tasks", { headers: firstAuth });
  const firstTaskListBody = await firstTaskList.json() as { tasks: Array<{ id: string }> };
  assert.ok(firstTaskListBody.tasks.some((task) => task.id === taskId));

  const secondTaskList = await request("/tasks", { headers: secondAuth });
  const secondTaskListBody = await secondTaskList.json() as { tasks: Array<{ id: string }> };
  assert.equal(secondTaskListBody.tasks.some((task) => task.id === taskId), false);

  const otherTaskUpdate = await request(`/tasks/${taskId}`, {
    method: "PATCH", headers: secondAuth, body: JSON.stringify({ completed: true }),
  });
  assert.equal(otherTaskUpdate.status, 404, "users cannot update another user's task");

  const updatedTask = await request(`/tasks/${taskId}`, {
    method: "PATCH", headers: firstAuth,
    body: JSON.stringify({ title: "Updated Nexora task", completed: true, reminderAt: null }),
  });
  assert.equal(updatedTask.status, 200);
  const updatedTaskBody = await updatedTask.json() as { task: { title: string; completed: boolean; reminderAt: string | null } };
  assert.equal(updatedTaskBody.task.title, "Updated Nexora task");
  assert.equal(updatedTaskBody.task.completed, true);
  assert.equal(updatedTaskBody.task.reminderAt, null);

  const deletedTask = await request(`/tasks/${taskId}`, { method: "DELETE", headers: firstAuth });
  assert.equal(deletedTask.status, 200);
  assert.equal((await request(`/tasks/${taskId}`, { method: "DELETE", headers: firstAuth })).status, 404);

  // Goals: same CRUD guarantees and strict ownership isolation.
  const anonymousGoals = await request("/goals");
  assert.equal(anonymousGoals.status, 401);

  const invalidGoal = await request("/goals", {
    method: "POST", headers: firstAuth, body: JSON.stringify({ title: "" }),
  });
  assert.equal(invalidGoal.status, 400);

  const createdGoal = await request("/goals", {
    method: "POST", headers: firstAuth,
    body: JSON.stringify({ title: "Nexora goal integration", reminderAt: "2027-02-01T09:00:00.000Z" }),
  });
  assert.equal(createdGoal.status, 201);
  const goalBody = await createdGoal.json() as { goal: { id: string; title: string; completed: boolean; userId: string } };
  assert.equal(goalBody.goal.title, "Nexora goal integration");
  assert.equal(goalBody.goal.completed, false);
  assert.equal(goalBody.goal.userId, registrationBody.user.id);
  const goalId = goalBody.goal.id;

  const firstGoalList = await request("/goals", { headers: firstAuth });
  assert.ok(((await firstGoalList.json()) as { goals: Array<{ id: string }> }).goals.some((goal) => goal.id === goalId));

  const secondGoalList = await request("/goals", { headers: secondAuth });
  assert.equal(((await secondGoalList.json()) as { goals: Array<{ id: string }> }).goals.some((goal) => goal.id === goalId), false);

  const otherGoalUpdate = await request(`/goals/${goalId}`, {
    method: "PATCH", headers: secondAuth, body: JSON.stringify({ completed: true }),
  });
  assert.equal(otherGoalUpdate.status, 404);

  const updatedGoal = await request(`/goals/${goalId}`, {
    method: "PATCH", headers: firstAuth,
    body: JSON.stringify({ title: "Updated Nexora goal", completed: true, reminderAt: null }),
  });
  assert.equal(updatedGoal.status, 200);
  const updatedGoalBody = await updatedGoal.json() as { goal: { title: string; completed: boolean; reminderAt: string | null } };
  assert.equal(updatedGoalBody.goal.title, "Updated Nexora goal");
  assert.equal(updatedGoalBody.goal.completed, true);
  assert.equal(updatedGoalBody.goal.reminderAt, null);

  const deletedGoal = await request(`/goals/${goalId}`, { method: "DELETE", headers: firstAuth });
  assert.equal(deletedGoal.status, 200);
  assert.equal((await request(`/goals/${goalId}`, { method: "DELETE", headers: firstAuth })).status, 404);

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
