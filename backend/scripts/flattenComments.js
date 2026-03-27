/**
 * One-Time Migration Script: Flatten Nested Comments
 *
 * This script must run BEFORE deploying the updated Comment schema.
 * It prepends @username to every child comment's content so context is preserved,
 * then unsets the parentComment field to flatten the thread.
 *
 * Usage: node backend/scripts/flattenComments.js
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

// Use raw collection access so we don't depend on the updated schema
async function run() {
  console.log('[MIGRATION] Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('[MIGRATION] Connected.');

  const Comment = mongoose.connection.collection('comments');
  const User = mongoose.connection.collection('users');

  // Step 1 — Find all child comments (parentComment is not null)
  const childComments = await Comment.find({ parentComment: { $ne: null } }).toArray();
  console.log(`[MIGRATION] Found ${childComments.length} child comment(s) to migrate.`);

  let migrated = 0;
  let skipped = 0;

  for (const child of childComments) {
    // Step 2 — Look up the parent comment to get its author
    const parent = await Comment.findOne({ _id: child.parentComment });
    if (!parent) {
      console.warn(`[MIGRATION] Parent comment ${child.parentComment} not found for child ${child._id}. Unsetting parentComment anyway.`);
      await Comment.updateOne({ _id: child._id }, { $unset: { parentComment: '' } });
      skipped++;
      continue;
    }

    // Step 3 — Look up the parent author's username
    const parentAuthor = await User.findOne({ _id: parent.author });
    const username = parentAuthor?.username || parentAuthor?.fullName?.replace(/\s+/g, '') || 'unknown';

    // Step 4 — Prepend @username to the child's content (only if not already there)
    const tag = `@${username} `;
    const newContent = child.content.startsWith(tag) ? child.content : tag + child.content;

    // Step 5 — Update the document: set new content and unset parentComment
    await Comment.updateOne(
      { _id: child._id },
      {
        $set: { content: newContent },
        $unset: { parentComment: '', replyCount: '' },
      }
    );
    migrated++;
  }

  // Also unset replyCount from ALL root comments
  const rootResult = await Comment.updateMany(
    { parentComment: null },
    { $unset: { parentComment: '', replyCount: '' } }
  );
  console.log(`[MIGRATION] Cleaned up ${rootResult.modifiedCount} root comment(s).`);

  console.log(`[MIGRATION] Done. Migrated: ${migrated}, Skipped (orphaned): ${skipped}`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('[MIGRATION] Fatal error:', err);
  process.exit(1);
});
