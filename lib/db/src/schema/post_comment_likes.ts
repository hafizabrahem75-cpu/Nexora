import { pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { postCommentsTable } from "./post_comments";
import { usersTable } from "./users";

export const postCommentLikesTable = pgTable("post_comment_likes", {
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  commentId: uuid("comment_id").notNull().references(() => postCommentsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.commentId] }),
]);

export type PostCommentLike = typeof postCommentLikesTable.$inferSelect;
