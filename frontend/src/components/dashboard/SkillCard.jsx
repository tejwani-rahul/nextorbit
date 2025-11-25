const SkillCard = ({ title, description, progress }) => {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-lg font-semibold text-gray-800">{title}</h4>
          <p className="text-sm text-gray-500">{description}</p>
        </div>
        <span className="text-sm font-medium text-gray-500">{progress}%</span>
      </div>
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${progress}%` }} />
      </div>
      <button className="px-3 py-2 rounded-full text-sm text-gray-900 bg-slate-100 hover:bg-slate-200 transition w-fit">
        Continue
      </button>
    </div>
  );
};

export default SkillCard;

