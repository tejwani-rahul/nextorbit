const milestones = [
  { title: 'Q1 • Foundation', detail: 'Design principles refresh' },
  { title: 'Q2 • Momentum', detail: 'Run user interviews independently' },
  { title: 'Q3 • Transition', detail: 'Lead cross-functional planning' },
];

const RoadmapPreview = () => {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-gray-500">Roadmap</p>
          <h4 className="text-lg font-semibold text-gray-800 mt-1">NextOrbit progression</h4>
        </div>
        <span className="text-sm text-gray-500">aligned • updated weekly</span>
      </div>
      <div className="space-y-3">
        {milestones.map((item) => (
          <div key={item.title} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-sm font-medium text-gray-800">{item.title}</p>
            <p className="text-sm text-gray-500">{item.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RoadmapPreview;

