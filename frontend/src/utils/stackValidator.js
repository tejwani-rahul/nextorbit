/**
 * Stack Validation Logic
 * Validates user tool selections against configuration constraints
 * Prevents invalid tech stack combinations before roadmap generation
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

  if (!configData?.dependencies?.constraints) {
    // No constraints defined, allow all selections
    return { isValid: true, errors: [], warnings: [] };
  }

  const constraints = configData.dependencies.constraints;

  constraints.forEach((constraint) => {
    switch (constraint.type) {
      case 'exclusive_group':
        validateExclusiveGroup(constraint, userSelection, errors);
        break;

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
 * Ensures only ONE tool is selected from a specific domain
 */
function validateExclusiveGroup(constraint, userSelection, errors) {
  const { target_domain, message } = constraint;
  const selectedTools = userSelection[target_domain] || [];

  if (selectedTools.length > 1) {
    errors.push(message || `Please select only ONE option from "${target_domain}".`);
  }

  // Also check if no tools selected from critical domain
  if (selectedTools.length === 0) {
    errors.push(`Please select at least one option from "${target_domain}".`);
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

  if (!configData?.dependencies?.constraints) {
    return { needsFix: false, fixes: [] };
  }

  const constraints = configData.dependencies.constraints;

  // Process requires_category constraints to suggest missing dependencies
  constraints.forEach((constraint) => {
    if (constraint.type === 'requires_category') {
      const { trigger_tool, required_domain } = constraint;

      // Check if trigger tool is selected
      if (selectedTools.includes(trigger_tool)) {
        const requiredDomainSelection = userSelection[required_domain] || [];

        // If trigger tool is selected but required domain is empty
        if (requiredDomainSelection.length === 0) {
          // Find default tool from the required domain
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