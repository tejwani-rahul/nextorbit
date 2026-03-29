const { tavily } = require('@tavily/core');
const Skill = require('../models/Skill');

/**
 * Skill Resource Service  —  Tavily-Powered
 *
 * Searches the internet for high-quality learning resources using Tavily AI search.
 * Returns three categories:
 *   1. YouTube videos   (top 3 from youtube.com)
 *   2. Official docs    (from official/trusted documentation sites)
 *   3. Tutorials / blogs (everything else educational)
 *
 * Replaces the old YouTube API integration — no separate API key needed.
 */

// ─── Tavily client (lazy init) ───────────────────────
let tvly = null;

function getTavilyClient() {
  if (!tvly && process.env.TAVILY_API_KEY) {
    tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });
  }
  return tvly;
}

// Official documentation domains
const DOC_DOMAINS = new Set([
  'developer.mozilla.org', 'docs.python.org', 'react.dev', 'reactjs.org',
  'vuejs.org', 'angular.dev', 'angular.io', 'nodejs.org', 'expressjs.com',
  'typescriptlang.org', 'django-project.com', 'flask.palletsprojects.com',
  'spring.io', 'laravel.com', 'rubyonrails.org', 'php.net', 'go.dev',
  'golang.org', 'rust-lang.org', 'kotlinlang.org', 'swift.org',
  'developer.apple.com', 'developers.google.com', 'docs.microsoft.com',
  'learn.microsoft.com', 'aws.amazon.com', 'cloud.google.com',
  'azure.microsoft.com', 'kubernetes.io', 'docker.com', 'git-scm.com',
  'docs.github.com', 'nextjs.org', 'svelte.dev', 'tailwindcss.com',
  'mongoosejs.com', 'mongodb.com', 'redis.io', 'postgresql.org',
  'dev.mysql.com', 'graphql.org', 'webpack.js.org', 'vitejs.dev'
]);

function isDomain(url, domainSet) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return [...domainSet].some(d => host === d || host.endsWith('.' + d));
  } catch { return false; }
}

// ─── Core: Tavily search helper ──────────────────────

async function tavilySearch(query, options = {}) {
  const client = getTavilyClient();
  if (!client) {
    console.warn('⚠️ [Resources] TAVILY_API_KEY not configured, skipping search');
    return [];
  }

  try {
    const response = await client.search(query, {
      max_results: options.maxResults || 10,
      search_depth: options.searchDepth || 'basic',
      include_domains: options.includeDomains || [],
      ...options.extra
    });
    return response?.results || response?.data?.results || [];
  } catch (error) {
    console.error(`❌ [Resources] Tavily search failed for "${query}":`, error.message);
    return [];
  }
}

// ─── YouTube Video Search ────────────────────────────

/**
 * Find the top 3 YouTube tutorial videos for a given topic.
 */
async function fetchYouTubeVideos(topicTitle, skillName, maxResults = 3) {
  const query = `${topicTitle} ${skillName} tutorial site:youtube.com`;
  console.log(`🎥 [Resources] Searching YouTube: "${query}"`);

  const results = await tavilySearch(query, {
    maxResults: maxResults + 4, // extra to filter
    includeDomains: ['youtube.com']
  });

  const videos = results
    .filter(r => r.url && r.url.includes('youtube.com/watch'))
    .map(r => ({
      title: r.title || topicTitle,
      url: r.url,
      source: 'YouTube',
      thumbnail: extractYouTubeThumbnail(r.url),
      description: (r.content || '').slice(0, 200)
    }))
    .slice(0, maxResults);

  console.log(`   ✅ Found ${videos.length} YouTube videos`);
  return videos;
}

function extractYouTubeThumbnail(url) {
  try {
    const id = new URL(url).searchParams.get('v');
    return id ? `https://img.youtube.com/vi/${id}/mqdefault.jpg` : null;
  } catch { return null; }
}

// ─── Official Documentation Search ───────────────────

/**
 * Find the top 2 official documentation links for a topic.
 */
async function fetchDocumentationLinks(topicTitle, skillName, maxResults = 2) {
  const query = `${topicTitle} ${skillName} official documentation`;
  console.log(`📚 [Resources] Searching docs: "${query}"`);

  const results = await tavilySearch(query, { maxResults: 8 });

  // Prefer results from known doc domains
  const docResults = results.filter(r => isDomain(r.url, DOC_DOMAINS));
  const fallback   = results.filter(r => !isDomain(r.url, DOC_DOMAINS) && !r.url.includes('youtube.com'));

  const docs = [...docResults, ...fallback]
    .slice(0, maxResults)
    .map(r => ({
      title: r.title || `${skillName} Documentation`,
      url: r.url,
      source: isDomain(r.url, DOC_DOMAINS) ? 'Official Docs' : 'Documentation',
      description: (r.content || '').slice(0, 200)
    }));

  console.log(`   ✅ Found ${docs.length} documentation links`);
  return docs;
}

// ─── Tutorial / Blog Search ──────────────────────────

/**
 * Find 2 quality tutorials or blog articles.
 */
async function fetchTutorialLinks(topicTitle, skillName, maxResults = 2) {
  const query = `${topicTitle} ${skillName} tutorial guide`;
  console.log(`📝 [Resources] Searching tutorials: "${query}"`);

  const results = await tavilySearch(query, { maxResults: 8 });

  const tutorials = results
    .filter(r => !r.url.includes('youtube.com') && !isDomain(r.url, DOC_DOMAINS))
    .slice(0, maxResults)
    .map(r => ({
      title: r.title || `${skillName} Tutorial`,
      url: r.url,
      source: 'Tutorial',
      description: (r.content || '').slice(0, 200)
    }));

  console.log(`   ✅ Found ${tutorials.length} tutorial links`);
  return tutorials;
}

// ─── Aggregate: get all resources for a topic ────────

/**
 * Fetch all three resource categories for a single topic.
 * Returns: { videos: [], documentation: [], tutorials: [] }
 */
async function fetchTopicResources(topicTitle, skillName) {
  console.log(`\n🔍 [Resources] Fetching resources for topic: "${topicTitle}" (${skillName})`);

  const [videos, documentation, tutorials] = await Promise.all([
    fetchYouTubeVideos(topicTitle, skillName, 3),
    fetchDocumentationLinks(topicTitle, skillName, 2),
    fetchTutorialLinks(topicTitle, skillName, 2)
  ]);

  return { videos, documentation, tutorials };
}

// ─── Skill-wide enrichment ───────────────────────────

/**
 * Enrich all topics inside a saved Skill document with resources.
 * Updates the Skill in-place and saves to DB.
 */
async function enrichSkillWithResources(skillId) {
  const skill = await Skill.findById(skillId);
  if (!skill) throw new Error('Skill not found');

  console.log(`\n🔄 [Resources] Enriching skill "${skill.name}" (${skillId})`);

  let topicsProcessed = 0;
  let resourcesAdded = 0;

  // Walk through levels → modules → topics  OR  legacy roadmap → topics
  const levels = skill.levels?.length ? skill.levels : skill.roadmap || [];

  for (const level of levels) {
    const modules = level.modules || [];
    const topics  = level.topics  || [];

    // Direct topics (legacy roadmap)
    for (const topic of topics) {
      if (topic.resources?.videos?.length > 0) continue; // already enriched
      const resources = await fetchTopicResources(topic.title, skill.name);
      topic.resources = resources;
      topicsProcessed++;
      resourcesAdded += resources.videos.length + resources.documentation.length + resources.tutorials.length;
    }

    // Module-based topics (new LLM structure)
    for (const mod of modules) {
      for (const topic of (mod.topics || [])) {
        if (topic.resources?.videos?.length > 0) continue;
        const resources = await fetchTopicResources(topic.title, skill.name);
        topic.resources = resources;
        topicsProcessed++;
        resourcesAdded += resources.videos.length + resources.documentation.length + resources.tutorials.length;
      }
    }
  }

  skill.enrichmentStatus = {
    totalTopics: topicsProcessed,
    enrichedTopics: topicsProcessed
  };

  await skill.save();

  console.log(`✅ [Resources] Enrichment done: ${resourcesAdded} resources across ${topicsProcessed} topics`);
  return { topicsProcessed, resourcesAdded };
}

// ─── Single topic resource lookup ────────────────────

/**
 * Get resources for a specific topic from the saved Skill document,
 * fetching live if nothing is stored yet.
 */
async function getTopicWithResources(skillId, topicId) {
  const skill = await Skill.findById(skillId);
  if (!skill) throw new Error('Skill not found');

  // Search across levels/modules/topics for the target topicId
  let target = null;

  const levels = skill.levels?.length ? skill.levels : skill.roadmap || [];
  for (const level of levels) {
    for (const topic of (level.topics || [])) {
      if ((topic.id || topic._id?.toString()) === topicId) { target = topic; break; }
    }
    if (target) break;
    for (const mod of (level.modules || [])) {
      for (const topic of (mod.topics || [])) {
        if ((topic.id || topic._id?.toString()) === topicId) { target = topic; break; }
      }
      if (target) break;
    }
    if (target) break;
  }

  if (!target) throw new Error('Topic not found');

  // Fetch live if empty
  if (!target.resources?.videos?.length) {
    const resources = await fetchTopicResources(target.title, skill.name);
    target.resources = resources;
    await skill.save();
  }

  return {
    id: target.id || target._id?.toString(),
    title: target.title,
    description: target.description,
    resources: target.resources,
    isEnriched: true
  };
}

// ─── Exports ─────────────────────────────────────────
module.exports = {
  fetchTopicResources,
  enrichSkillWithResources,
  getTopicWithResources,
  fetchYouTubeVideos,
  fetchDocumentationLinks,
  fetchTutorialLinks
};
