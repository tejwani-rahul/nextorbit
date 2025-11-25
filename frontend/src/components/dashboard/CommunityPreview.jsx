const CommunityPreview = () => {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-gray-500">Community</p>
          <h4 className="text-lg font-semibold text-gray-800 mt-1">Inside the cohort</h4>
        </div>
        <span className="text-sm text-gray-500">48 peers online</span>
      </div>
      <div className="space-y-3">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
          <p className="text-sm font-semibold text-gray-800">Sprint feedback circle</p>
          <p className="text-sm text-gray-500">Thursday 6pm • 9 seats left</p>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
          <p className="text-sm font-semibold text-gray-800">Product Jam: Research Ops</p>
          <p className="text-sm text-gray-500">NextOrbit Forum · async</p>
        </div>
      </div>
      <button className="text-sm font-medium text-gray-900 hover:text-gray-700">Visit community →</button>
    </div>
  );
};

export default CommunityPreview;

