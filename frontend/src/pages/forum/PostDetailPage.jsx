import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchPostById, clearCurrentPost } from '../../store/slices/forumSlice';
import PostCard from '../../components/forum/PostCard';
import CommentSection from '../../components/forum/CommentSection';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import ForumMobileActions, { ForumMobileSearchBar } from '../../components/forum/ForumMobileActions';
import { ArrowLeft, Loader2 } from 'lucide-react';

export default function PostDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { currentPost, loading, error } = useSelector((state) => state.forum);

  useEffect(() => {
    if (id) {
      dispatch(fetchPostById(id));
      
      // Cleanup on unmount
      return () => {
        dispatch(clearCurrentPost());
      };
    }
  }, [id, dispatch]);

  if (loading) {
     return (
       <div className="flex justify-center items-center h-screen bg-slate-50">
         <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
       </div>
     );
  }

  if (error || !currentPost) {
     return (
       <div className="flex flex-col items-center justify-center h-screen bg-slate-50 text-slate-800">
         <h2 className="text-2xl font-bold mb-4">Post not found</h2>
         <button onClick={() => navigate('/forum')} className="text-indigo-600 hover:underline">
           Return to Forum
         </button>
       </div>
     );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar 
        mobileCenterContent={<ForumMobileSearchBar />}
        mobileActions={<ForumMobileActions />}
      />
      <main className="flex-1 pb-20 lg:pb-0 overflow-y-auto h-screen pt-14 lg:pt-0">
        <GlobalHeader />
        <div className="max-w-2xl mx-auto pt-8 px-4 sm:px-6">
        <PostCard post={currentPost} />
        
        <div className="bg-white rounded-xl p-6 shadow-sm border border-slate-200 mt-6">
          <CommentSection postId={currentPost._id || currentPost.id} />
        </div>
        </div>
      </main>
    </div>
  );
}
