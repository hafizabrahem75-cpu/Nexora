import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { communityPostsTable } from "./community_posts";

export const postTagsTable = pgTable("post_tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull().references(() => communityPostsTable.id, { onDelete: "cascade" }),
  tag: text("tag").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("post_tags_post_tag_unique").on(t.postId, t.tag),
  index("post_tags_tag_idx").on(t.tag),
]);

export type PostTag = typeof postTagsTable.$inferSelect;
