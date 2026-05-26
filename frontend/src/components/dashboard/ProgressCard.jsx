import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronRight } from 'lucide-react';
import {
  fetchCareerRoadmaps,
  selectCareerRoadmaps,
  selectCareerRoadmapsLoading
} from '../../features/career-roadmap/store/careerRoadmapSlice';

const ProgressCard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const roadmaps = useSelector(selectCareerRoadmaps);
  const isLoading = useSelector(selectCareerRoadmapsLoading);

  useEffect(() => {
    dispatch(fetchCareerRoadmaps());
  }, [dispatch]);

  const activeRoadmap = useMemo(() => {
    if (!Array.isArray(roadmaps) || roadmaps.length === 0) return null;

    const getTime = (roadmap) => {
      const dateValue = roadmap.lastAccessedAt || roadmap.updatedAt || roadmap.startedAt || roadmap.createdAt;
      const time = dateValue ? new Date(dateValue).getTime() : 0;
      return Number.isNaN(time) ? 0 : time;
    };

    return [...roadmaps].sort((a, b) => getTime(b) - getTime(a))[0];
  }, [roadmaps]);

  const progressData = useMemo(() => {
    if (!activeRoadmap) {
      return {
        progress: 0,
        completed: 0,
        total: 0,
        trackName: 'Career Roadmap',
        nextCheckpoint: 'Create your roadmap to start learning',
      };
    }

    const completedUnits = Array.isArray(activeRoadmap.completedUnits)
      ? activeRoadmap.completedUnits
      : [];

    const allUnits = [];
    (activeRoadmap.roadmapData?.domains || []).forEach((domain) => {
      (domain.topics || []).forEach((topic) => {
        (topic.units || []).forEach((unit, index) => {
          const topicId = topic.id || topic._id || topic.title || 'topic';      
          allUnits.push({
            id: `${topicId}-unit-${index}`,
            title: typeof unit === 'string' ? unit : unit?.title,
          });
        });
      });
    });

    const total = allUnits.length;
    const completed = completedUnits.length;
    const progress = total > 0
      ? (completed >= total
        ? 100
        : Math.floor((completed / total) * 100))
      : Math.round(activeRoadmap.progress || 0);

    const nextUnit = allUnits.find((unit) => !completedUnits.includes(unit.id));

    return {
      progress: Math.min(100, Math.max(0, progress)),
      completed,
      total,
      trackName: activeRoadmap.careerName || 'Career Roadmap',
      nextCheckpoint: nextUnit?.title || (progress >= 100 ? 'All checkpoints completed' : 'Continue current roadmap'),
    };
  }, [activeRoadmap]);

  if (isLoading && roadmaps.length === 0) {
    return (
      <div className="w-full h-64 bg-white rounded-3xl border border-slate-100 shadow-sm p-6 relative overflow-hidden">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent" />    
        <div className="w-1/3 h-6 bg-slate-100 rounded-md mb-4 block" />
        <div className="w-full h-full bg-slate-50 rounded-xl block" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-gray-500">Career Progress</p>
          <h3 className="text-2xl font-semibold text-gray-800 mt-1">{progressData.trackName}</h3>
        </div>
        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-xl font-semibold text-gray-800">
          {progressData.progress}%
        </div>
      </div>
      <p className="text-gray-600 text-sm">
        {progressData.total > 0
          ? `You have completed ${progressData.completed} of ${progressData.total} units in your current roadmap.`
          : 'You have not started a career roadmap yet. Create one to begin tracking progress.'}
      </p>
      <div>
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${progressData.progress}%` }} />
        </div>
        <p className="text-xs text-gray-500 mt-2">
          {progressData.total > 0
            ? `${Math.max(0, progressData.total - progressData.completed)} units left · Next checkpoint: ${progressData.nextCheckpoint}`
            : '0 units left · Next checkpoint: Create a roadmap'}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {progressData.progress < 100 && (
          <button
            onClick={() => navigate('/career-roadmap')}
            className="px-4 py-2 rounded-full bg-gray-900 text-white hover:bg-gray-800 transition w-fit"
          >
            Resume learning
          </button>
        )}
        {roadmaps.length > 1 && (
          <button
            onClick={() => navigate('/career-roadmap')}
            className="text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors flex items-center"
          >
            Browse all courses
             <ChevronRight className="w-4 h-4 ml-1" />
          </button>
        )}
      </div>
    </div>
  );
};

export default ProgressCard;




// something else rekated to progress 



// const SkillProgressCard = ({ statistics }) => {
//   const progress = statistics?.overallProgress || 0;
//   const totalEnrollments = statistics?.totalEnrolled || 0;
//   const completedCourses = statistics?.completedCourses || 0;
//   const inProgressCourses = statistics?.inProgressCourses || 0;

//   if (totalEnrollments === 0) {
//     return (
//       <div className="bg-white rounded-2xl shadow-md p-6 space-y-4 hover:shadow-lg transition-shadow">
//         <div className="flex items-center justify-between">
//           <div>
//             <p className="text-xs uppercase tracking-wider text-gray-400">Skill Progress</p>
//             <h3 className="text-2xl font-bold text-gray-800 mt-1">Your Learning Progress</h3>
//           </div>
//           <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-lg font-bold text-gray-700 shadow-inner">
//             0%
//           </div>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div className="bg-white rounded-2xl shadow-md p-6 space-y-4 hover:shadow-lg transition-shadow">
//       {/* New Section: Courses Active / Completed / In Progress */}
//       <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
//         <div className="flex justify-between items-center mb-2">
//           <div className="text-sm text-gray-600">Courses Active</div>
//           <div className="text-sm font-semibold text-gray-800">{totalEnrollments}</div>
//         </div>
//         <div className="flex justify-between items-center mb-2">
//           <div className="text-sm text-gray-600">Completed</div>
//           <div className="text-sm font-semibold text-gray-800">{completedCourses}</div>
//         </div>
//         <div className="flex justify-between items-center mb-2">
//           <div className="text-sm text-gray-600">In Progress</div>
//           <div className="text-sm font-semibold text-gray-800">{inProgressCount}</div>
//         </div>
//         <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden mt-2">
//           <div
//             className="h-full bg-blue-500 transition-all duration-500"
//             style={{ width: `${overallProgress}%` }}
//           />
//         </div>
//         <div className="text-right text-xs text-gray-500 mt-1">{overallProgress}%</div>
//       </div>
//     </div>
//   );
// };

// export default SkillProgressCard;
 