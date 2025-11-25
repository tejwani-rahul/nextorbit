const ProgressCard = () => {
  const progress = 72;

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-gray-500">Career Progress</p>
          <h3 className="text-2xl font-semibold text-gray-800 mt-1">Product Strategy Track</h3>
        </div>
        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-xl font-semibold text-gray-800">
          {progress}%
        </div>
      </div>
      <p className="text-gray-600 text-sm">
        You&apos;re steadily moving through the leadership path. Keep building consistent habits.
      </p>
      <div>
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-gray-500 mt-2">28 days left · Next checkpoint: Strategic Storytelling</p>
      </div>
      <button className="px-4 py-2 rounded-full bg-gray-900 text-white hover:bg-gray-800 transition w-fit">
        Resume learning
      </button>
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
 