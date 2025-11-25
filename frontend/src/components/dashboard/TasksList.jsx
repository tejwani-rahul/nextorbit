const tasks = [
  { id: 1, label: 'Finish UX research reflection', done: false },
  { id: 2, label: 'Share product update with mentor', done: false },
  { id: 3, label: 'Submit weekly practice log', done: true },
];

const TasksList = () => {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
      <div>
        <h4 className="text-lg font-semibold text-gray-800">Upcoming Tasks</h4>
        <p className="text-sm text-gray-500">Stay light — three focused commitments.</p>
      </div>
      <div className="space-y-3">
        {tasks.map((task) => (
          <label key={task.id} className="flex items-start gap-3 text-gray-700">
            <input
              type="checkbox"
              defaultChecked={task.done}
              className="mt-1 w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
            />
            <span className="text-sm text-gray-600">{task.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
};

export default TasksList;

