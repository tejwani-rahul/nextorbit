# Like Feature Fix - Summary

## Issues Fixed

### 1. **Incorrect User ID Comparison (Frontend)**
   - **Problem**: Like button was checking if POST AUTHOR had liked the post instead of checking if CURRENT USER liked it
   - **Location**: `frontend/src/components/forum/Posts.jsx` & `ForumFeed.jsx`
   - **Root Cause**: Button logic compared against `post.authorId._id` instead of current user's MongoDB ID

### 2. **Missing Current User MongoDB ID (Frontend)**
   - **Problem**: Frontend only had Clerk user ID but backend stores MongoDB user IDs in likes array
   - **Solution**: Fetch current user's MongoDB ID from `/auth/me` endpoint on component mount

### 3. **Unsafe ObjectId Comparison (Backend)**
   - **Problem**: Using `.includes()` to compare string IDs with Mongoose ObjectId objects could fail
   - **Solution**: Use `.some()` with `.toString()` conversion and `.filter()` for safe comparison

### 4. **Missing Loading State for Like Button**
   - **Problem**: Multiple rapid clicks could cause duplicate submissions
   - **Solution**: Added `likeSubmitting` state to track in-progress requests and disable button

## Changes Made

### Backend Changes

**File**: `backend/controllers/forumController.js`

#### 1. Fixed `likePost()` function (lines ~220-245):
```javascript
// Changed from: post.likes.includes(userId)
// To:
const hasLiked = post.likes.some(like => like.toString() === userId);

if (hasLiked) {
    post.likes = post.likes.filter(like => like.toString() !== userId);
} else {
    post.likes.push(userId);
}
```

#### 2. Fixed `likeReply()` function (similar changes for replies):
```javascript
// Same pattern as likePost() for safe ObjectId comparison
const hasLiked = reply.likes.some(like => like.toString() === userId);
```

### Frontend Changes

**File**: `frontend/src/components/forum/Posts.jsx`

#### 1. Added state for MongoDB user ID and like submission tracking:
```javascript
const [currentMongoUserId, setCurrentMongoUserId] = useState(null);
const [likeSubmitting, setLikeSubmitting] = useState({});
```

#### 2. Fetch MongoDB user ID on component mount:
```javascript
useEffect(() => {
  const fetchToken = async () => {
    // ... existing code ...
    const res = await fetch('http://localhost:5000/auth/me', {
      headers: { 
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user?._id) {
        setCurrentMongoUserId(data.user._id);
      }
    }
  };
}, [getToken, propToken, userId]);
```

#### 3. Updated `handleLikePost()` function:
- Add loading state to prevent duplicate submissions
- Update both `posts` and `userPosts` arrays
- Add error handling and user feedback
- Disable button during request

#### 4. Fixed like button comparison logic:
```javascript
// Changed from: post.likes?.some(like => like === (post.authorId?._id || post.authorId?.id))
// To:
post.likes?.some(like => like === currentMongoUserId)
```

#### 5. Added disabled and loading state to button:
```javascript
<button
  disabled={likeSubmitting[post._id]}
  className={`... disabled:opacity-50 disabled:cursor-not-allowed ...`}
>
```

**File**: `frontend/src/components/forum/ForumFeed.jsx`

Applied identical fixes as in Posts.jsx:
- Added `currentMongoUserId` state
- Fetch MongoDB user ID from `/auth/me`
- Updated `handleLikePost()` with loading state
- Fixed like button comparison logic
- Added disabled button state

## How It Works Now

1. **On Component Load**: Frontend fetches current user's MongoDB ID from `/auth/me` endpoint
2. **User Clicks Like**: Button is disabled immediately to prevent double-clicks
3. **Backend Processing**: 
   - Safely compares MongoDB IDs using `.toString()` for ObjectId comparison
   - Prevents duplicate likes using safe filtering
   - Returns updated post with current likes array
4. **Frontend Update**: Immediately updates both `posts` and `userPosts` arrays with the response
5. **UI Feedback**: Button shows filled heart & red color when user has liked, gray otherwise

## Testing Checklist

- [ ] User can like their own posts
- [ ] User can unlike posts (toggles)
- [ ] Like count updates correctly
- [ ] Like button shows filled/empty state based on current user's like
- [ ] Prevents duplicate likes on rapid clicks
- [ ] Button is disabled during request
- [ ] Error messages display if API fails
- [ ] Works in both Posts.jsx and ForumFeed.jsx components
- [ ] Works for both regular posts and shared posts

## Database Schema (No Changes Required)

Both `Post` and `Reply` models already have the correct structure:
```javascript
likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
```

## API Endpoints (No Changes Required)

Existing endpoints work correctly:
- `POST /forum/posts/:postId/like` - Like/unlike a post
- `POST /forum/replies/:replyId/like` - Like/unlike a reply (not modified yet but has same fix)
- `GET /auth/me` - Get current user info (already exists)
