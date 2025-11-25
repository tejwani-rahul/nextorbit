const badges = [
  { id: 1, label: 'Consistency', color: 'bg-amber-100 text-amber-700' },
  { id: 2, label: 'Mentor Ready', color: 'bg-indigo-100 text-indigo-700' },
  { id: 3, label: 'Deep Work', color: 'bg-emerald-100 text-emerald-700' },
];

const BadgeGallery = () => {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
      <div>
        <h4 className="text-lg font-semibold text-gray-800">Achievements</h4>
        <p className="text-sm text-gray-500">Light reminder of your latest milestones.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {badges.map((badge) => (
          <span key={badge.id} className={`px-3 py-1 rounded-full text-sm font-medium ${badge.color}`}>
            {badge.label}
          </span>
        ))}
      </div>
    </div>
  );
};

export default BadgeGallery;

