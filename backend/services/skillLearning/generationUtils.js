const { callWithCascade, parseJSONResponse } = require('../roadmapLLMService');

const SKILL_PLANNER_MODEL = process.env.SKILL_PLANNER_MODEL || 'llama-3.3-70b-versatile';
const SKILL_BUILDER_MODEL = process.env.SKILL_BUILDER_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';
const SKILL_EXPANDER_MODEL = process.env.SKILL_EXPANDER_MODEL || SKILL_BUILDER_MODEL;

const parsedValidationRetries = parseInt(process.env.SKILL_LLM_VALIDATION_RETRIES || '3', 10);
const MAX_VALIDATION_RETRIES = Number.isFinite(parsedValidationRetries) && parsedValidationRetries > 0
  ? parsedValidationRetries
  : 3;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slugifyFragment(value, fallback = 'item') {
  if (!value || typeof value !== 'string') return fallback;
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function normalizeGeneratedIdsAndOrder(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  if (!Array.isArray(payload.levels)) return payload;

  payload.levels.forEach((level, levelIndex) => {
    if (!level || typeof level !== 'object') return;

    if (typeof level.level === 'string') {
      level.level = level.level.toLowerCase();
    }

    if (!Array.isArray(level.modules)) return;

    level.modules.forEach((moduleItem, moduleIndex) => {
      if (!moduleItem || typeof moduleItem !== 'object') return;

      if (!moduleItem.id || !String(moduleItem.id).trim()) {
        const levelToken = level.level || `level-${levelIndex + 1}`;
        const moduleToken = slugifyFragment(moduleItem.title, `module-${moduleIndex + 1}`);
        moduleItem.id = `${levelToken}-module-${moduleIndex + 1}-${moduleToken}`;
      }

      if (!Number.isInteger(moduleItem.order) || moduleItem.order < 1) {
        moduleItem.order = moduleIndex + 1;
      }

      if (Array.isArray(moduleItem.topicBlueprints)) {
        moduleItem.topicBlueprints.forEach((topicBlueprint, topicBlueprintIndex) => {
          if (!topicBlueprint || typeof topicBlueprint !== 'object') return;

          if (!topicBlueprint.id || !String(topicBlueprint.id).trim()) {
            const topicToken = slugifyFragment(topicBlueprint.title, `topic-${topicBlueprintIndex + 1}`);
            topicBlueprint.id = `${moduleItem.id}-plan-topic-${topicBlueprintIndex + 1}-${topicToken}`;
          }

          if (!Number.isInteger(topicBlueprint.order) || topicBlueprint.order < 1) {
            topicBlueprint.order = topicBlueprintIndex + 1;
          }
        });
      }

      if (!Array.isArray(moduleItem.topics)) return;

      moduleItem.topics.forEach((topicItem, topicIndex) => {
        if (!topicItem || typeof topicItem !== 'object') return;

        if (!topicItem.id || !String(topicItem.id).trim()) {
          const topicToken = slugifyFragment(topicItem.title, `topic-${topicIndex + 1}`);
          topicItem.id = `${moduleItem.id}-topic-${topicIndex + 1}-${topicToken}`;
        }

        if (!Number.isInteger(topicItem.order) || topicItem.order < 1) {
          topicItem.order = topicIndex + 1;
        }

        const unitItems = Array.isArray(topicItem.subtopics)
          ? topicItem.subtopics
          : (Array.isArray(topicItem.units) ? topicItem.units : null);

        if (Array.isArray(unitItems)) {
          if (!Array.isArray(topicItem.subtopics)) {
            topicItem.subtopics = unitItems;
          }

          unitItems.forEach((subtopicItem, subtopicIndex) => {
            if (!subtopicItem || typeof subtopicItem !== 'object') return;

            if (!subtopicItem.id || !String(subtopicItem.id).trim()) {
              const subtopicToken = slugifyFragment(subtopicItem.title, `subtopic-${subtopicIndex + 1}`);
              subtopicItem.id = `${topicItem.id}-subtopic-${subtopicIndex + 1}-${subtopicToken}`;
            }

            if (!Number.isInteger(subtopicItem.order) || subtopicItem.order < 1) {
              subtopicItem.order = subtopicIndex + 1;
            }

            if (Array.isArray(subtopicItem.tasks)) {
              subtopicItem.tasks.forEach((taskItem, taskIndex) => {
                if (!taskItem || typeof taskItem !== 'object') return;

                if (!taskItem.id || !String(taskItem.id).trim()) {
                  const taskToken = slugifyFragment(taskItem.title, `task-${taskIndex + 1}`);
                  taskItem.id = `${subtopicItem.id}-task-${taskIndex + 1}-${taskToken}`;
                }

                if (!Number.isInteger(taskItem.order) || taskItem.order < 1) {
                  taskItem.order = taskIndex + 1;
                }
              });
            }
          });
        }

        if (Array.isArray(topicItem.practicalTasks)) {
          topicItem.practicalTasks.forEach((taskItem, taskIndex) => {
            if (!taskItem || typeof taskItem !== 'object') return;

            if (!taskItem.id || !String(taskItem.id).trim()) {
              const taskToken = slugifyFragment(taskItem.title, `practical-task-${taskIndex + 1}`);
              taskItem.id = `${topicItem.id}-practical-${taskIndex + 1}-${taskToken}`;
            }

            if (!Number.isInteger(taskItem.order) || taskItem.order < 1) {
              taskItem.order = taskIndex + 1;
            }
          });
        }
      });
    });
  });

  return payload;
}

/**
 * Module-level ID/order normalization.
 * Used by the per-module expansion pipeline where the LLM returns a bare module
 * object (not wrapped in {levels:[...]}), so normalizeGeneratedIdsAndOrder no-ops.
 */
function normalizeModuleIdsAndOrder(moduleItem, levelName = 'unknown', moduleIndex = 0) {
  if (!moduleItem || typeof moduleItem !== 'object') return moduleItem;

  if (!moduleItem.id || !String(moduleItem.id).trim()) {
    const moduleToken = slugifyFragment(moduleItem.title, `module-${moduleIndex + 1}`);
    moduleItem.id = `${levelName}-module-${moduleIndex + 1}-${moduleToken}`;
  }

  if (!Number.isInteger(moduleItem.order) || moduleItem.order < 1) {
    moduleItem.order = moduleIndex + 1;
  }

  if (Array.isArray(moduleItem.topicBlueprints)) {
    moduleItem.topicBlueprints.forEach((tb, tbIndex) => {
      if (!tb || typeof tb !== 'object') return;
      if (!tb.id || !String(tb.id).trim()) {
        const topicToken = slugifyFragment(tb.title, `topic-${tbIndex + 1}`);
        tb.id = `${moduleItem.id}-plan-topic-${tbIndex + 1}-${topicToken}`;
      }
      if (!Number.isInteger(tb.order) || tb.order < 1) {
        tb.order = tbIndex + 1;
      }
    });
  }

  if (!Array.isArray(moduleItem.topics)) return moduleItem;

  moduleItem.topics.forEach((topicItem, topicIndex) => {
    if (!topicItem || typeof topicItem !== 'object') return;

    if (!topicItem.id || !String(topicItem.id).trim()) {
      const topicToken = slugifyFragment(topicItem.title, `topic-${topicIndex + 1}`);
      topicItem.id = `${moduleItem.id}-topic-${topicIndex + 1}-${topicToken}`;
    }

    if (!Number.isInteger(topicItem.order) || topicItem.order < 1) {
      topicItem.order = topicIndex + 1;
    }

    const unitItems = Array.isArray(topicItem.subtopics)
      ? topicItem.subtopics
      : (Array.isArray(topicItem.units) ? topicItem.units : null);

    if (Array.isArray(unitItems)) {
      if (!Array.isArray(topicItem.subtopics)) {
        topicItem.subtopics = unitItems;
      }

      unitItems.forEach((subtopicItem, subtopicIndex) => {
        if (!subtopicItem || typeof subtopicItem !== 'object') return;

        if (!subtopicItem.id || !String(subtopicItem.id).trim()) {
          const subtopicToken = slugifyFragment(subtopicItem.title, `subtopic-${subtopicIndex + 1}`);
          subtopicItem.id = `${topicItem.id}-subtopic-${subtopicIndex + 1}-${subtopicToken}`;
        }

        if (!Number.isInteger(subtopicItem.order) || subtopicItem.order < 1) {
          subtopicItem.order = subtopicIndex + 1;
        }

        if (Array.isArray(subtopicItem.tasks)) {
          subtopicItem.tasks.forEach((taskItem, taskIndex) => {
            if (!taskItem || typeof taskItem !== 'object') return;

            if (!taskItem.id || !String(taskItem.id).trim()) {
              const taskToken = slugifyFragment(taskItem.title, `task-${taskIndex + 1}`);
              taskItem.id = `${subtopicItem.id}-task-${taskIndex + 1}-${taskToken}`;
            }

            if (!Number.isInteger(taskItem.order) || taskItem.order < 1) {
              taskItem.order = taskIndex + 1;
            }
          });
        }
      });
    }

    if (Array.isArray(topicItem.practicalTasks)) {
      topicItem.practicalTasks.forEach((taskItem, taskIndex) => {
        if (!taskItem || typeof taskItem !== 'object') return;

        if (!taskItem.id || !String(taskItem.id).trim()) {
          const taskToken = slugifyFragment(taskItem.title, `practical-task-${taskIndex + 1}`);
          taskItem.id = `${topicItem.id}-practical-${taskIndex + 1}-${taskToken}`;
        }

        if (!Number.isInteger(taskItem.order) || taskItem.order < 1) {
          taskItem.order = taskIndex + 1;
        }
      });
    }
  });

  return moduleItem;
}

function clampText(value, maxChars) {
  if (typeof value !== 'string') return value;
  const compact = value.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxChars) return compact;

  const truncated = compact.slice(0, maxChars).trim();
  const lastPunctuation = Math.max(
    truncated.lastIndexOf('.'),
    truncated.lastIndexOf('!'),
    truncated.lastIndexOf('?')
  );

  if (lastPunctuation > Math.floor(maxChars * 0.6)) {
    return truncated.slice(0, lastPunctuation + 1).trim();
  }

  return `${truncated}`;
}

function clampStringArray(values, maxItems, maxChars) {
  if (!Array.isArray(values)) return values;
  return values
    .slice(0, maxItems)
    .map((item) => clampText(item, maxChars))
    .filter((item) => typeof item === 'string' && item.length > 0);
}

function normalizeUnitTitle(value) {
  if (typeof value !== 'string') return value;

  let cleaned = value.replace(/\s+/g, ' ').trim();

  cleaned = cleaned
    .replace(/^(introduction to|intro to|overview of|basics of|understanding|working with)\s+/i, '')
    .replace(/\s+and\s+(its|their)\s+usage.*$/i, '')
    .replace(/\s+and\s+usage.*$/i, '')
    .trim();

  return cleaned || value;
}

function sanitizeGeneratedSkillPayload(payload) {
  if (!payload || typeof payload !== 'object') return payload;

  if (typeof payload.description === 'string') {
    payload.description = clampText(payload.description, 220);
  }

  if (Array.isArray(payload.keySkillAreas)) {
    payload.keySkillAreas = clampStringArray(payload.keySkillAreas, 8, 80);
  }

  if (Array.isArray(payload.realWorldApplications)) {
    payload.realWorldApplications = payload.realWorldApplications.map((app) => ({
      ...app,
      title: clampText(app?.title, 80),
      description: clampText(app?.description, 160),
      industry: clampText(app?.industry, 60),
    }));
  }

  if (!Array.isArray(payload.levels)) return payload;

  payload.levels.forEach((level) => {
    if (!level || typeof level !== 'object') return;

    level.title = clampText(level.title, 90);
    level.description = clampText(level.description, 160);
    level.learningObjectives = clampStringArray(level.learningObjectives, 8, 110);
    level.learningFlow = clampStringArray(level.learningFlow, 20, 120);

    if (!Array.isArray(level.modules)) return;

    level.modules.forEach((moduleItem) => {
      if (!moduleItem || typeof moduleItem !== 'object') return;

      moduleItem.title = clampText(moduleItem.title, 90);
      moduleItem.description = '';
      moduleItem.learningObjectives = clampStringArray(moduleItem.learningObjectives, 6, 100);

      if (Array.isArray(moduleItem.topicBlueprints)) {
        moduleItem.topicBlueprints = moduleItem.topicBlueprints.map((topicBlueprint) => ({
          ...topicBlueprint,
          title: clampText(topicBlueprint?.title, 90),
          description: '',
        }));
      }

      if (!Array.isArray(moduleItem.topics)) return;

      moduleItem.topics.forEach((topic) => {
        if (!topic || typeof topic !== 'object') return;

        topic.title = clampText(topic.title, 90);
        topic.description = '';
        topic.learningOutcomes = clampStringArray(topic.learningOutcomes, 6, 100);

        const unitItems = Array.isArray(topic.subtopics)
          ? topic.subtopics
          : (Array.isArray(topic.units) ? topic.units : []);

        if (Array.isArray(unitItems)) {
          topic.subtopics = unitItems;

          topic.subtopics.forEach((subtopic) => {
            if (!subtopic || typeof subtopic !== 'object') return;

            subtopic.title = clampText(normalizeUnitTitle(subtopic.title), 90);
            subtopic.description = '';
            subtopic.keyPoints = [];

            if (Array.isArray(subtopic.tasks)) {
              subtopic.tasks.forEach((task) => {
                if (!task || typeof task !== 'object') return;
                task.title = clampText(task.title, 90);
                task.description = clampText(task.description, 130);
              });
            }
          });

          if (Array.isArray(topic.units)) {
            delete topic.units;
          }
        }

        if (Array.isArray(topic.practicalTasks)) {
          topic.practicalTasks.forEach((task) => {
            if (!task || typeof task !== 'object') return;
            task.title = clampText(task.title, 90);
            task.description = clampText(task.description, 130);
          });
        }
      });
    });
  });

  return payload;
}

function prefixLevelIds(level, levelName) {
  const prefix = `${levelName}-`;

  const ensurePrefix = (id) => {
    if (!id || typeof id !== 'string') return id;
    if (id.startsWith(prefix)) return id;
    return `${prefix}${id}`;
  };

  if (!Array.isArray(level.modules)) return;

  level.modules.forEach((mod) => {
    mod.id = ensurePrefix(mod.id);

    if (Array.isArray(mod.topicBlueprints)) {
      mod.topicBlueprints.forEach((topicBlueprint) => {
        topicBlueprint.id = ensurePrefix(topicBlueprint.id);
      });
    }

    if (Array.isArray(mod.topics)) {
      mod.topics.forEach((topic) => {
        topic.id = ensurePrefix(topic.id);

        if (Array.isArray(topic.subtopics)) {
          topic.subtopics.forEach((subtopic) => {
            subtopic.id = ensurePrefix(subtopic.id);

            if (Array.isArray(subtopic.tasks)) {
              subtopic.tasks.forEach((task) => {
                task.id = ensurePrefix(task.id);
              });
            }
          });
        }

        if (Array.isArray(topic.practicalTasks)) {
          topic.practicalTasks.forEach((task) => {
            task.id = ensurePrefix(task.id);
          });
        }
      });
    }
  });
}

async function generateStructuredWithRetries({
  label,
  prompt,
  schema,
  model,
  tier,
  temperature,
  maxTokens,
  systemPrompt,
  preprocessForValidation = (payload) => payload,
}) {
  // Resolve which cascade tier to use.
  // Callers that explicitly pass `tier` take precedence (new API).
  // Legacy callers that pass `model` are routed through SKILL_ROADMAP by default.
  const cascadeTier = tier || 'SKILL_ROADMAP';

  let lastError;
  let retryPrompt = prompt;

  for (let attempt = 1; attempt <= MAX_VALIDATION_RETRIES; attempt++) {
    try {
      const response = await callWithCascade(cascadeTier, retryPrompt, {
        systemPrompt,
        temperature,
        maxTokens,
        _label: `${label}:attempt-${attempt}`,
      });

      const parsed = parseJSONResponse(response);
      const normalized = normalizeGeneratedIdsAndOrder(parsed);
      const preprocessed = preprocessForValidation(normalized);
      return schema.parse(preprocessed);
    } catch (error) {
      lastError = error;
      const errorMessage = error?.issues ? JSON.stringify(error.issues) : error.message;

      retryPrompt = `${prompt}

FIX REQUIRED — VALIDATION ERRORS FROM PREVIOUS ATTEMPT:
${errorMessage}

MANDATORY FIX RULES:
- Correct every field path listed in the errors above.
- Do NOT drop modules, topics, or units — only add/fix missing or invalid values.
- For "under-detailed" unit errors: add the missing units to that topic.
- For "moduleProject" missing: add a moduleProject with title, description (≥12 chars), 4 concrete requirements, estimatedTime, difficulty.
- Omit optional fields (description, keyPoints, resources) to save tokens.
- All text 15–100 chars. No generic placeholders ("Requirement 1", "Learn about X").
- Return strict JSON only, no markdown.`;

      console.warn(`[${label}] attempt ${attempt} failed, retrying...`);
    }
  }

  throw lastError || new Error(`${label} failed after retries`);
}

module.exports = {
  SKILL_PLANNER_MODEL,
  SKILL_BUILDER_MODEL,
  SKILL_EXPANDER_MODEL,
  MAX_VALIDATION_RETRIES,
  wait,
  slugifyFragment,
  normalizeGeneratedIdsAndOrder,
  normalizeModuleIdsAndOrder,
  sanitizeGeneratedSkillPayload,
  prefixLevelIds,
  generateStructuredWithRetries,
};
