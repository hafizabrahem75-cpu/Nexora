import { index, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { communityPostsTable } from "./community_posts";
import { usersTable } from "./users";

export const postMentionsTable = pgTable("post_mentions", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull().references(() => communityPostsTable.id, { onDelete: "cascade" }),
  mentionedUserId: uuid("mentioned_user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("post_mentions_post_user_unique").on(t.postId, t.mentionedUserId),
  index("post_mentions_user_idx").on(t.mentionedUserId),
]);

export type PostMention = typeof postMentionsTable.$inferSelect;
