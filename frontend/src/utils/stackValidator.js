/**
 * Stack Validation Logic
 * Validates user tool selections against configuration constraints
 * Prevents invalid tech stack combinations before roadmap generation
 * 
 * Constraint types supported:
 *   - exclusive_group:   Pick at most one tool from a domain
 *   - requires_tool:     If trigger_tool selected, required_tools must also be selected
 *   - incompatible_pair: Two tools cannot coexist in the same selection (hard error)
 *   - discouraged_pair:  Two tools CAN coexist but shouldn't (soft warning)
 *   --- Legacy (backward compat for old DB records) ---
 *   - requires_category: If trigger_tool selected, required_domain must have a selection
 *   - tool_suggestion:   Soft recommendation
 *   - conditional_restriction: Warn about poor pairings
 */

/**
 * Validate user's tool selection against configuration constraints
 * @param {Object} userSelection - Object mapping domain names to selected tools arrays
 * @param {Object} configData - Career configuration data from backend
 * @returns {Object} { isValid: boolean, errors: string[], warnings: string[] }
 */
export function validateStackSelection(userSelection, configData) {
  const errors = [];
  const warnings = [];

  // Support both shapes: configData.dependencies.constraints (DB) or configData.constraints (direct)
  const constraints =
    configData?.dependencies?.constraints ||
    configData?.constraints ||
    [];

  if (constraints.length === 0) {
    return { isValid: true, errors: [], warnings: [] };
  }

  // Flat set of all selected tools for quick lookup
  const allSelected = new Set(getAllSelectedTools(userSelection));

  constraints.forEach((constraint) => {
    switch (constraint.type) {
      // ─── Current constraint types ───────────────────
      case 'exclusive_group':
        validateExclusiveGroup(constraint, userSelection, errors);
        break;

      case 'requires_tool':
        validateRequiresTool(constraint, allSelected, errors);
        break;

      case 'incompatible_pair':
        validateIncompatiblePair(constraint, allSelected, errors);
        break;

      case 'discouraged_pair':
        validateDiscouragedPair(constraint, allSelected, warnings);
        break;

      // ─── Legacy constraint types (old DB records) ───
      case 'requires_category':
        validateRequiresCategory(constraint, userSelection, errors);
        break;

      case 'tool_suggestion':
        validateToolSuggestion(constraint, userSelection, warnings);
        break;

      case 'conditional_restriction':
        validateConditionalRestriction(constraint, userSelection, warnings);
        break;

      default:
        console.warn(`Unknown constraint type: ${constraint.type}`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Rule Type A: Exclusive Group
 * 
 * New format (scoped): constraint.tools lists the specific competing tools.
 *   User can pick at most ONE from that subset. Tools NOT in the list are unaffected.
 * Legacy format (domain-wide): constraint.target_domain limits entire domain to one pick.
 *   Kept for backward compatibility with old DB records.
 */
function validateExclusiveGroup(constraint, userSelection, errors) {
  const { tools, group_name, target_domain, message } = constraint;

  // ── New scoped format: validate against specific tool list ──
  if (Array.isArray(tools) && tools.length >= 2) {
    const toolSetLower = new Set(tools.map(t => t.toLowerCase().trim()));
    // Flatten all selections and find how many match the competing group
    const allSelected = Object.values(userSelection).flat().filter(Boolean);
    const selectedFromGroup = allSelected.filter(t => toolSetLower.has(t.toLowerCase().trim()));

    if (selectedFromGroup.length > 1) {
      errors.push(
        message ||
          `Pick only ONE from "${group_name || 'this group'}": ${selectedFromGroup.map(t => `"${t}"`).join(', ')} are direct alternatives.`
      );
    }
    return;
  }

  // ── Legacy domain-scoped format (old DB records) ──
  if (target_domain) {
    const selectedTools = userSelection[target_domain] || [];

    if (selectedTools.length > 1) {
      errors.push(message || `Please select only ONE option from "${target_domain}".`);
    }
  }
}

/**
 * Rule Type: Requires Tool
 * If trigger_tool is selected, ALL required_tools must also be selected
 */
function validateRequiresTool(constraint, allSelected, errors) {
  const { trigger_tool, required_tools, reason } = constraint;

  if (!allSelected.has(trigger_tool)) return;

  const missing = (required_tools || []).filter(t => !allSelected.has(t));
  if (missing.length > 0) {
    errors.push(
      `"${trigger_tool}" requires ${missing.map(t => `"${t}"`).join(' and ')}. ${reason || ''}`
    );
  }
}

/**
 * Rule Type: Incompatible Pair
 * Two tools cannot coexist in the same selection
 */
function validateIncompatiblePair(constraint, allSelected, errors) {
  const { trigger_tool, incompatible_tool, reason } = constraint;

  if (allSelected.has(trigger_tool) && allSelected.has(incompatible_tool)) {
    errors.push(
      `"${trigger_tool}" and "${incompatible_tool}" cannot be used together. ${reason || ''}`
    );
  }
}

/**
 * Rule Type: Discouraged Pair (soft warning)
 * Two tools CAN coexist but it's not recommended — user can proceed
 */
function validateDiscouragedPair(constraint, allSelected, warnings) {
  const { trigger_tool, discouraged_tool, reason, severity } = constraint;

  if (allSelected.has(trigger_tool) && allSelected.has(discouraged_tool)) {
    const icon = severity === 'low' ? '💡' : '⚠️';
    warnings.push(
      `${icon} "${trigger_tool}" + "${discouraged_tool}" is not recommended. ${reason || ''}`
    );
  }
}

/**
 * Rule Type B: Requires Category
 * If trigger_tool is selected, user MUST select from required_domain
 */
function validateRequiresCategory(constraint, userSelection, errors) {
  const { trigger_tool, required_domain, message } = constraint;

  // Check if trigger tool is selected in ANY domain
  const isTriggerSelected = Object.values(userSelection).some(
    (tools) => Array.isArray(tools) && tools.includes(trigger_tool)
  );

  if (isTriggerSelected) {
    const requiredSelection = userSelection[required_domain] || [];
    if (requiredSelection.length === 0) {
      errors.push(
        message ||
          `You selected "${trigger_tool}" but no option from "${required_domain}". Please make a selection.`
      );
    }
  }
}

/**
 * Rule Type C: Tool Suggestion
 * Recommend specific tools based on user's selection (soft warning)
 */
function validateToolSuggestion(constraint, userSelection, warnings) {
  const { trigger_tool, suggested_tools, reason } = constraint;

  // Check if trigger tool is selected
  const isTriggerSelected = Object.values(userSelection).some(
    (tools) => Array.isArray(tools) && tools.includes(trigger_tool)
  );

  if (isTriggerSelected && Array.isArray(suggested_tools)) {
    // Check if ANY of the suggested tools are selected
    const hasSuggestedTool = Object.values(userSelection).some((tools) =>
      Array.isArray(tools) && tools.some((t) => suggested_tools.includes(t))
    );

    if (!hasSuggestedTool) {
      warnings.push(
        `💡 Suggestion: You selected "${trigger_tool}". Consider adding ${suggested_tools.join(' or ')}. ${
          reason || ''
        }`
      );
    }
  }
}

/**
 * Rule Type D: Conditional Restriction
 * Warn if incompatible tools are selected together
 */
function validateConditionalRestriction(constraint, userSelection, warnings) {
  const { trigger_tool, discouraged_tools, reason } = constraint;

  // Check if trigger tool is selected
  const isTriggerSelected = Object.values(userSelection).some(
    (tools) => Array.isArray(tools) && tools.includes(trigger_tool)
  );

  if (isTriggerSelected && Array.isArray(discouraged_tools)) {
    // Check if any discouraged tools are also selected
    const hasDiscouragedTool = Object.values(userSelection).some((tools) =>
      Array.isArray(tools) && tools.some((t) => discouraged_tools.includes(t))
    );

    if (hasDiscouragedTool) {
      warnings.push(
        `⚠️ Warning: "${trigger_tool}" may not pair well with ${discouraged_tools.join(
          ' or '
        )}. ${reason || ''}`
      );
    }
  }
}

/**
 * Get all selected tools as a flat array
 */
export function getAllSelectedTools(userSelection) {
  return Object.values(userSelection).flat().filter(Boolean);
}

/**
 * Check if minimum tools are selected (at least one from each major domain)
 */
export function hasMinimumSelection(userSelection, requiredDomains = []) {
  if (requiredDomains.length === 0) {
    // Check if at least 3 tools total are selected
    const totalTools = getAllSelectedTools(userSelection).length;
    return totalTools >= 3;
  }

  // Check if all required domains have at least one selection
  return requiredDomains.every((domain) => {
    const selected = userSelection[domain] || [];
    return selected.length > 0;
  });
}

/**
 * Format validation errors for user display
 */
export function formatValidationErrors(validationResult) {
  const { errors, warnings } = validationResult;

  return {
    hasErrors: errors.length > 0,
    hasWarnings: warnings.length > 0,
    errorMessages: errors,
    warningMessages: warnings,
    canProceed: errors.length === 0 // Can generate roadmap even with warnings
  };
}
/**
 * Auto-Correction Logic
 * Suggests or auto-fixes missing tool dependencies
 * 
 * @param {Object} userSelection - Current tool selections by domain
 * @param {Object} configData - Career configuration data from backend
 * @returns {Object} { needsFix: boolean, fixes: Array<{domain, tool, reason}> }
 */
export function getSuggestedFixes(userSelection, configData) {
  const fixes = [];
  const selectedTools = getAllSelectedTools(userSelection);
  const selectedSet = new Set(selectedTools);

  // Support both shapes
  const constraints =
    configData?.dependencies?.constraints ||
    configData?.constraints ||
    [];

  if (constraints.length === 0) {
    return { needsFix: false, fixes: [] };
  }

  constraints.forEach((constraint) => {
    // Handle requires_tool — suggest adding missing required tools
    if (constraint.type === 'requires_tool') {
      const { trigger_tool, required_tools, reason } = constraint;

      if (selectedSet.has(trigger_tool)) {
        for (const reqTool of (required_tools || [])) {
          if (!selectedSet.has(reqTool)) {
            // Find which domain contains the required tool
            const domain = findToolDomain(reqTool, configData.domains || {});
            if (domain) {
              fixes.push({
                domain,
                tool: reqTool,
                reason: reason || `"${trigger_tool}" requires "${reqTool}".`,
                triggerTool: trigger_tool
              });
            }
          }
        }
      }
    }

    // Legacy: Handle requires_category
    if (constraint.type === 'requires_category') {
      const { trigger_tool, required_domain } = constraint;

      if (selectedSet.has(trigger_tool)) {
        const requiredDomainSelection = userSelection[required_domain] || [];

        if (requiredDomainSelection.length === 0) {
          const domainTools = configData.domains?.[required_domain] || [];
          const defaultTool = domainTools[0];

          if (defaultTool) {
            fixes.push({
              domain: required_domain,
              tool: defaultTool,
              reason: `${trigger_tool} requires a tool from "${required_domain}". We suggest "${defaultTool}".`,
              triggerTool: trigger_tool
            });
          }
        }
      }
    }
  });

  return {
    needsFix: fixes.length > 0,
    fixes
  };
}

/**
 * Find which domain a tool belongs to
 * @param {string} toolName - Tool to search for
 * @param {Object} domains - { domainName: [tool, ...] }
 * @returns {string|null} Domain name or null
 */
function findToolDomain(toolName, domains) {
  for (const [domain, tools] of Object.entries(domains)) {
    if (Array.isArray(tools) && tools.includes(toolName)) {
      return domain;
    }
  }
  return null;
}

/**
 * Apply auto-fixes to user selection
 * Returns new selection object with fixes applied
 * 
 * @param {Object} userSelection - Current tool selections
 * @param {Array} fixes - Array of fixes from getSuggestedFixes()
 * @returns {Object} Updated userSelection
 */
export function applyFixes(userSelection, fixes) {
  const updated = JSON.parse(JSON.stringify(userSelection)); // Deep copy

  fixes.forEach(({ domain, tool }) => {
    if (!updated[domain]) {
      updated[domain] = [];
    }

    // Only add if not already selected
    if (!updated[domain].includes(tool)) {
      updated[domain].push(tool);
    }
  });

  return updated;
}