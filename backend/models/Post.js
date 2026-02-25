const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
    title: { type: String, required: true },
    content: { type: String, required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    imageUrl: { type: String, default: null },
    isShared: { type: Boolean, default: false },
    sharedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // Optional: Add replies field if you want to store them in Post
    // replies: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Reply' }],
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Post', postSchema);