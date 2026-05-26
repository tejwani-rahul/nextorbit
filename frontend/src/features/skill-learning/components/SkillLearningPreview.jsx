import { useNavigate } from 'react-router-dom';
import { BookOpen, ChevronRight } from 'lucide-react';

const SkillLearningPreview = ({ inProgressCourses, isLearningLoading }) => {
  const navigate = useNavigate();

    // Level badge color styles matching LEVEL_CONFIG in CourseOverview
    const getLevelColor = (level) => {
      switch(level?.toLowerCase()) {
        case 'beginner': return 'bg-[#EAF4EE] text-[#1A6B4A] border border-[#B8DEC9]';
        case 'intermediate': return 'bg-[#EBF0FA] text-[#1E4DA1] border border-[#BACBF0]';
        case 'advanced': return 'bg-[#F8EBF0] text-[#7A1F3E] border border-[#EDB9CB]';
        default: return 'bg-slate-50 text-slate-700 border border-slate-200';
      }
    };

  // Progress bar color styles matching LEVEL_CONFIG in CourseOverview
  const getProgressBarStyle = (level) => {
    switch(level?.toLowerCase()) {
      case 'beginner':
        return { background: '#1A6B4A' };
      case 'intermediate':
        return { background: '#1E4DA1' };
      case 'advanced':
        return { background: '#7A1F3E' };
      default:
        return { background: '#10B981' };
    }
  };

  if (isLearningLoading) {
    return (
      <div className="w-full h-80 bg-white rounded-3xl border border-slate-100 shadow-sm p-6 relative overflow-hidden">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent" />    
        <div className="w-1/4 h-6 bg-slate-100 rounded-md mb-4 block" />
        <div className="space-y-4">
          <div className="w-full h-24 bg-slate-50 rounded-xl block" />
          <div className="w-full h-24 bg-slate-50 rounded-xl block" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm uppercase tracking-[0.3em] text-gray-500">Skill Learning</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/skills')}
            className="text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors flex items-center"
          >
            Browse
            <ChevronRight className="w-4 h-4 ml-1" />
          </button>
        </div>
      </div>
      
      {/* Course List */}
      {inProgressCourses && inProgressCourses.length > 0 ? (
        <div className="space-y-4">
          {inProgressCourses.slice(0, 2).map((levelItem) => {
            // Backend now returns LEVEL items (each level is a separate course)
            const skill = levelItem.skill;
            if (!skill) return null;
            
            const skillName = skill.name || 'Unknown Skill';
            const levelDisplayName = levelItem.levelDisplayName || levelItem.level; // 'Beginner', 'Intermediate', 'Advanced'
            const progressPercentage = levelItem.progressPercentage || 0;
            const skillId = skill._id || skill.id;
            const targetLevel = String(levelItem.level || levelDisplayName || 'beginner').toLowerCase();
            
            return (
              <div key={levelItem._id} className="bg-white rounded-2xl shadow-sm p-5 space-y-3 border border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <h4 className="text-lg font-semibold text-gray-800">{skillName}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs font-medium px-2 py-1 rounded-full ${getLevelColor(levelItem.level)}`}>
                        {levelDisplayName}
                      </span>
                      {skill.category && (
                        <span className="text-xs text-gray-500">• {skill.category}</span>
                      )}
                    </div>
                  </div>
                  <span className="text-sm font-medium text-gray-500">{progressPercentage}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${progressPercentage}%`, ...getProgressBarStyle(levelItem.level) }}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">
                    {levelItem.completedTopics} / {levelItem.totalTopics} topics completed
                  </span>
                  <button 
                    onClick={() => navigate(`/skills/${skillId}/learn?level=${targetLevel}`)}
                    className="px-3 py-2 rounded-full text-sm text-gray-900 bg-slate-100 hover:bg-slate-200 transition"
                  >
                    Resume Course
                  </button>
                </div>
              </div>
            );
          })}
          {inProgressCourses.length > 2 && (
            <button
              onClick={() => navigate('/progress')}
              className="w-full py-3 text-center text-sm text-indigo-600 hover:text-indigo-700 font-medium hover:bg-indigo-50 rounded-xl transition"
            >
              View {inProgressCourses.length - 2} more course{inProgressCourses.length - 2 > 1 ? 's' : ''}
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border-2 border-dashed border-slate-300 rounded-3xl p-4 text-center">
          <div className="w-15 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-10 h-10 text-slate-400" />
          </div>
          <p className="text-gray-600 mb-6">You have not enrolled in any courses yet.</p>
          {/* <button
            onClick={() => navigate('/skills')}
            className="px-4 py-2 rounded-full bg-gray-900 text-white hover:bg-gray-800 transition w-fit hover:scale-102 transition-all"
          >
            Browse Courses
          </button> */}
        </div>
      )}
    </div>
  );
};

export default SkillLearningPreview;
