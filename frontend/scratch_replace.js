const fs = require('fs');
const filepath = 'd:/NextOrbit/nextorbit/frontend/src/components/skills/LevelLearning.jsx';
const content = fs.readFileSync(filepath, 'utf8');
const lines = content.split('\n');

const newContent = `          <div className="relative">
            {moduleGroups?.length > 0 ? (
              // NEW NESTED MODULE-TOPIC VIEW
              <div className="space-y-12 pl-2">
                {moduleGroups.map((module, mIdx) => (
                  <div key={module.id} className="mb-10 last:mb-0">
                    
                    {/* Modern Module Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6 relative">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-sm font-bold shadow-sm">
                          {mIdx + 1}
                        </span>
                        <h4 className="text-sm uppercase tracking-widest font-bold text-slate-600">
                          Module {mIdx + 1}
                        </h4>
                      </div>
                      <div className="flex-1 h-px bg-slate-200 hidden sm:block" />
                      <h3 className="text-xl md:text-2xl font-bold text-slate-900">{module.title}</h3>
                    </div>

                    {/* Topics Timeline Wrapper */}
                    <div className="relative border-l-2 border-slate-200 ml-[1.125rem] md:ml-[1.125rem] space-y-6">
                      
                      {(module.topics || []).map((topic, tIdx) => {
                        const isActive = activeTopicId === topic.id;
                        const isCompleted = getTopicProgress(topic.id);
                        const enrichmentState = topicEnrichment[topic.id] || {};
                        const quizState = topicQuizState[topic.id] || {};

                        return (
                          <div key={topic.id} className="relative pl-8 md:pl-10">
                            {/* Timeline Node */}
                            <div
                              className={\`absolute left-0 top-6 -translate-x-[50%] w-7 h-7 rounded-full border-[3px] flex items-center justify-center transition-colors shadow-sm
                                \${isCompleted
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                                  : isActive
                                    ? \\\`bg-blue-50 border-blue-600 text-blue-700\\\`
                                    : 'bg-white border-slate-300 text-slate-400'
                                }
                              \`}
                            >
                              {isCompleted ? <CheckCircle className="w-3.5 h-3.5" /> : <span className="text-[11px] font-bold">{tIdx + 1}</span>}
                            </div>

                            {/* Topic Interactive Card */}
                            <div
                              onClick={() => handleTopicClick(topic.id)}
                              className={\`
                                group border rounded-xl cursor-pointer transition-all duration-200 relative overflow-hidden
                                \${isActive
                                  ? \\\`bg-white border-slate-300 shadow-md ring-1 ring-slate-100\\\`
                                  : isCompleted
                                    ? 'bg-emerald-50/30 border-emerald-100 hover:bg-emerald-50/60 hover:border-emerald-200'
                                    : 'bg-white border-slate-200 hover:border-blue-200 hover:shadow-sm'
                                }
                              \`}
                            >
                              {/* Topic Header Info */}
                              <div className={\`p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 transition-all\`}>
                                <div className="flex-1">
                                  <div className="flex items-center gap-2.5 mb-2">
                                    <h5 className={\`text-[15px] md:text-lg font-semibold transition-colors \${isActive ? 'text-slate-900' : isCompleted ? 'text-emerald-900' : 'text-slate-800 group-hover:text-slate-900'}\`}>
                                      {topic.title}
                                    </h5>
                                    {isCompleted && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-100 text-emerald-700">Done</span>}
                                  </div>
                                  <p className="text-sm text-slate-500 leading-relaxed pr-4">{topic.description}</p>
                                </div>

                                {/* Stats pills inline */}
                                <div className="flex flex-row md:flex-col items-center md:items-end gap-2.5 shrink-0">
                                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                    {topic.estimatedTime?.hours || 1}h est.
                                  </div>
                                </div>
                              </div>

                              {/* ══ EXPANDED ACTIONS & CONTENT ══ */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={\`grid transition-all duration-300 ease-in-out
                                \${isActive ? \\\`grid-rows-[1fr] opacity-100 border-t border-slate-200 bg-slate-50/50\\\` : 'grid-rows-[0fr] opacity-0'}\`}
                              >
                                <div className="overflow-hidden">
                                  <div className="p-5 md:p-6 space-y-6">
                                    {/* Action Buttons Row */}
                                    <div className="flex flex-wrap items-center gap-3">
                                      <button
                                        onClick={() => handleAttemptQuiz(topic)}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-sm transition duration-200"
                                      >
                                        <PlayCircle className="w-4 h-4 text-blue-500" />
                                        <span>{quizState.loading ? 'Generating...' : 'Check Knowledge'}</span>
                                      </button>

                                      <button
                                        onClick={() => handleOpenTopicResources(topic)}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-sm transition duration-200"
                                      >
                                        <BookOpen className="w-4 h-4 text-emerald-500" />
                                        <span>External Resources</span>
                                      </button>

                                      <div className="hidden md:block flex-1" />

                                      <button
                                        onClick={() => handleTopicToggle(topic.id, isCompleted)}
                                        className={\`shrink-0 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 border shadow-sm \${
                                          isCompleted
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                            : 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 hover:border-indigo-700'
                                        }\`}
                                      >
                                        {isCompleted ? (
                                          <>
                                            <CheckCircle className="w-4 h-4" />
                                            <span>Completed</span>
                                          </>
                                        ) : (
                                          <>
                                            <Circle className="w-4 h-4 opacity-70 border-white/50" />
                                            <span>Mark Complete</span>
                                          </>
                                        )}
                                      </button>
                                    </div>

                                    {/* Inline AI Resources Panel */}
                                    {enrichmentState.loading && (
                                      <div className="animate-pulse flex items-center text-sm text-slate-500 gap-2 p-4 bg-white border border-slate-200 rounded-xl"><div className="w-4 h-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin"></div> Fetching resources...</div>
                                    )}
                                    {enrichmentState.error && (
                                      <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100">{enrichmentState.error}</div>
                                    )}
                                    {!enrichmentState.loading && !enrichmentState.error && enrichmentState.data && (
                                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                                        <p className="text-xs font-bold text-slate-500 mb-4 uppercase tracking-wide flex items-center gap-2">
                                          <BookOpen className="w-4 h-4 text-slate-400"/> Recommended Study Materials
                                        </p>
                                        <div className="grid gap-6 md:grid-cols-3">
                                          <div>
                                            <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-100 pb-2">Watch <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.videos || []).length})</span></p>
                                            <div className="space-y-2">
                                              {(enrichmentState.data.resources?.videos || []).slice(0, 3).map((item, i) => (
                                                <a key={\`\${item.url}-\${i}\`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-blue-600 hover:text-blue-700 hover:underline truncate">
                                                  • {item.title}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                          <div>
                                            <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-100 pb-2">Read <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.documentation || []).length})</span></p>
                                            <div className="space-y-2">
                                              {(enrichmentState.data.resources?.documentation || []).slice(0, 3).map((item, i) => (
                                                <a key={\`\${item.url}-\${i}\`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-indigo-600 hover:text-indigo-700 hover:underline truncate">
                                                  • {item.title}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                          <div>
                                            <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-100 pb-2">Practice <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.tutorials || []).length})</span></p>
                                            <div className="space-y-2">
                                              {(enrichmentState.data.resources?.tutorials || []).slice(0, 3).map((item, i) => (
                                                <a key={\`\${item.url}-\${i}\`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-emerald-600 hover:text-emerald-700 hover:underline truncate">
                                                  • {item.title}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {/* Inline Quiz Panel */}
                                    {quizState.expanded && !quizState.loading && (
                                      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
                                        {quizState.error && (
                                          <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100">{quizState.error}</div>
                                        )}
                                        {!quizState.error && (!quizState.questions || quizState.questions.length === 0) && (
                                          <div className="p-6 bg-slate-50/50 border border-slate-200 text-center rounded-xl">
                                            <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                            <p className="text-sm font-medium text-slate-600">Quiz is not available right now. Please try again later.</p>
                                          </div>
                                        )}
                                        {quizState.questions && quizState.questions.length > 0 && (
                                          <div className="space-y-6">
                                            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                                              <h4 className="font-bold text-slate-900 flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center border border-indigo-100">
                                                  <Trophy className="w-4 h-4 text-indigo-500"/>
                                                </div>
                                                Knowledge Review
                                              </h4>
                                              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">{quizState.questions.length} Questions</span>
                                            </div>
                                            
                                            {quizState.questions.map((q, qIndex) => (
                                              <div key={q.id}>
                                                <h5 className="text-[15px] font-semibold text-slate-900 mb-4 px-2 tracking-tight">
                                                  <span className="text-indigo-500 mr-2">{qIndex + 1}.</span> {q.question}
                                                </h5>
                                                <div className="space-y-2.5">
                                                  {q.options.map((opt, optIndex) => {
                                                    const isSelected = quizState.answers?.[qIndex] === optIndex;
                                                    const showResult = quizState.submitted;
                                                    const isCorrect = q.correctIndex === optIndex;
                                                    
                                                    let optionClasses = \`w-full text-left p-4 rounded-xl text-[14px] font-medium transition-all duration-200 border text-slate-700 \`;
                                                    
                                                    if (showResult) {
                                                      if (isCorrect) optionClasses += 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-sm';
                                                      else if (isSelected) optionClasses += 'bg-red-50 border-red-200 text-red-800 opacity-80';
                                                      else optionClasses += 'bg-slate-50 border-slate-200 opacity-60';
                                                    } else {
                                                      if (isSelected) optionClasses += 'bg-indigo-50 border-indigo-300 text-indigo-800 shadow-md ring-1 ring-indigo-100 scale-[1.01]';
                                                      else optionClasses += 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50 hover:shadow-sm';
                                                    }

                                                    return (
                                                      <button
                                                        key={optIndex}
                                                        disabled={showResult}
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setTopicQuizState((prev) => ({
                                                            ...prev,
                                                            [topic.id]: {
                                                              ...prev[topic.id],
                                                              error: '',
                                                              answers: {
                                                                ...(prev[topic.id]?.answers || {}),
                                                                [qIndex]: optIndex,
                                                              },
                                                            },
                                                          }));
                                                        }}
                                                        className={optionClasses}
                                                      >
                                                        <div className="flex items-center gap-4">
                                                          <div className={\`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors \${showResult && isCorrect ? 'bg-emerald-500 border-emerald-500 text-white' : showResult && isSelected ? 'bg-red-500 border-red-500 text-white' : isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-slate-50'}\`}>
                                                            {(showResult && isCorrect) ? <CheckCircle className="w-3 h-3" /> : (showResult && isSelected) ? <XCircle className="w-3 h-3" /> : isSelected ? <div className="w-1.5 h-1.5 bg-white rounded-full"/> : null}
                                                          </div>
                                                          <span className="leading-snug">{opt}</span>
                                                        </div>
                                                      </button>
                                                    );
                                                  })}
                                                </div>
                                                {quizState.submitted && q.explanation && (
                                                  <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3 shadow-sm mx-1">
                                                    <div className="text-slate-400 shrink-0"><BookOpen className="w-4 h-4"/></div>
                                                    <p className="text-sm text-slate-700 leading-relaxed font-medium">{q.explanation}</p>
                                                  </div>
                                                )}
                                              </div>
                                            ))}

                                            <div className="flex items-center justify-between pt-6 border-t border-slate-100 mt-6">
                                              {quizState.submitted ? (
                                                <div className={\`flex items-center gap-3 px-5 py-3 rounded-xl text-sm font-bold shadow-sm \${quizState.passed ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}\`}>
                                                  {quizState.passed ? <Trophy className="w-5 h-5 text-emerald-600" /> : <AlertTriangle className="w-5 h-5 text-red-500" />}
                                                  <span>Score: {quizState.score}% ({quizState.correct}/{quizState.total})<span className="hidden sm:inline"> – {quizState.passed ? 'Passed!' : 'Review the material and try again'}</span></span>
                                                </div>
                                              ) : (
                                                <div /> // spacer
                                              )}
                                              {!quizState.submitted && quizState.questions && quizState.questions.length > 0 && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleSubmitQuiz(topic);
                                                  }}
                                                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-xl hover:bg-indigo-600 text-sm font-bold transition-all shadow-sm hover:shadow-md ml-auto"
                                                >
                                                  <span>Submit Answers</span>
                                                  <ArrowRight className="w-4 h-4" />
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              // LEGACY FLAT TOPIC VIEW (For older generated courses without modules)
              <div className="relative before:absolute before:inset-0 before:ml-[1.125rem] before:-translate-x-px before:h-full before:w-0.5 before:bg-slate-200 space-y-6 pl-2">
                <div className="text-sm font-medium text-slate-500 italic mb-4">Legacy Format View</div>
                {topics.map((topic, index) => {
                  const isActive = activeTopicId === topic.id;
                  const isCompleted = getTopicProgress(topic.id);
                  return (
                    <div key={topic.id} className="relative pl-10 group" onClick={() => handleTopicClick(topic.id)}>
                      <div className={\`absolute left-0 top-5 -translate-x-[50%] w-6 h-6 rounded-full border-2 flex items-center justify-center bg-white transition-colors group-hover:border-blue-400 cursor-pointer \${isCompleted ? 'border-emerald-500' : isActive ? 'border-blue-500' : 'border-slate-300'}\`}>
                        {isCompleted ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <Circle className="w-2 h-2 fill-current text-slate-300 group-hover:text-blue-400 transition-colors" />}
                      </div>
                      <div className={\`p-5 border rounded-xl transition-all duration-200 cursor-pointer \${isActive ? 'bg-white border-blue-300 shadow-sm ring-1 ring-blue-100' : isCompleted ? 'bg-emerald-50/30 border-emerald-200' : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'}\`}>
                        <h5 className="font-semibold text-slate-800">{topic.title}</h5>
                        <p className="text-sm text-slate-500 mt-1">{topic.description}</p>
                        
                        <div className={\`grid transition-all duration-300 ease-in-out \${isActive ? \\\`grid-rows-[1fr] opacity-100 mt-4\\\` : 'grid-rows-[0fr] opacity-0'}\`}>
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-3">
                              <button onClick={(e) => { e.stopPropagation(); handleAttemptQuiz(topic); }} className="text-sm font-semibold flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50"><PlayCircle className="w-4 h-4 text-blue-500" /> Quiz</button>
                              <button onClick={(e) => { e.stopPropagation(); handleOpenTopicResources(topic); }} className="text-sm font-semibold flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50"><BookOpen className="w-4 h-4 text-emerald-500" /> Resources</button>
                              <button onClick={(e) => { e.stopPropagation(); handleTopicToggle(topic.id, isCompleted); }} className="ml-auto text-sm font-semibold px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800">{isCompleted ? 'Completed' : 'Mark Complete'}</button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>\`;

const newLines = lines.slice(0, 587).concat([newContent]).concat(lines.slice(836));

fs.writeFileSync(filepath, newLines.join('\\n'), 'utf8');
