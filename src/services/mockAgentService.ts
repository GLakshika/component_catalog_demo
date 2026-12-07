import type { AgentContext, AgentResponse } from '../types/AgentTypes';
import type { ComponentId } from '../types/ComponentTypes';

const prerequisites: Record<ComponentId, ComponentId[]> = {
  'github-connection': [],
  'github-issues': ['github-connection'],
  'google-sheets-connection': [],
  'sheets-destination': ['google-sheets-connection'],
};

const promptForComponent: Record<ComponentId, string> = {
  'github-connection': 'First, let’s configure a GitHub connection.',
  'github-issues': 'Which repository and issue filters should I use?',
  'google-sheets-connection': 'Next, let’s configure a Google Sheets connection.',
  'sheets-destination': 'Which spreadsheet and worksheet should receive the issues?',
};

const componentNames: Record<ComponentId, string> = {
  'github-connection': 'GitHub connection',
  'github-issues': 'GitHub issue selection',
  'google-sheets-connection': 'Google Sheets connection',
  'sheets-destination': 'Sheets destination',
};

function getRequestedComponents(context: AgentContext): ComponentId[] {
  const userText = context.history
    .filter((turn) => turn.role === 'user')
    .map((turn) => turn.content)
    .join('\n')
    .toLowerCase();

  const mentionsGitHub = /\bgithub\b|\brepositories?\b|\brepos\b/.test(userText);
  const mentionsIssues = /\bissues?\b/.test(userText);
  const mentionsSheets = /\bgoogle\s*sheets?\b|\bspreadsheets?\b|\bworksheets?\b|\bsheets?\b/.test(userText);
  const mentionsConnection = /\bconnect(?:ion)?\b|\bauthenticate\b|\bauthentication\b|\btoken\b|\boauth\b/.test(userText);
  const mentionsIssueAction = /\b(retrieve|get|fetch|pull|sync|track|manage)\b/.test(userText);
  const mentionsWriteAction = /\b(save|store|write|export|send|append|destination)\b/.test(userText);

  const requestsIssues = mentionsIssues && (mentionsGitHub || mentionsSheets);
  const requestsGitHubConnection = requestsIssues
    || (mentionsGitHub && mentionsConnection);
  const requestsSheetsDestination = mentionsSheets
    && (mentionsWriteAction || (requestsIssues && mentionsIssueAction));
  const requestsSheetsConnection = requestsSheetsDestination
    || (mentionsSheets && mentionsConnection);

  const requested: ComponentId[] = [];
  if (requestsGitHubConnection) {
    requested.push('github-connection');
    if (requestsIssues) requested.push('github-issues');
  }
  if (requestsSheetsConnection) {
    requested.push('google-sheets-connection');
    if (requestsSheetsDestination) requested.push('sheets-destination');
  }

  if (requested.length === 0) return [];

  const domainPosition = (domain: 'github' | 'sheets') => {
    const matches = domain === 'github'
      ? [userText.indexOf('github'), userText.search(/\brepositories?\b|\brepos\b/)]
      : [userText.search(/\bgoogle\s*sheets?\b|\bspreadsheets?\b|\bworksheets?\b|\bsheets?\b/)];
    return Math.min(...matches.filter((position) => position >= 0));
  };

  return requested.sort((left, right) => {
    const leftPosition = left.startsWith('github') ? domainPosition('github') : domainPosition('sheets');
    const rightPosition = right.startsWith('github') ? domainPosition('github') : domainPosition('sheets');
    return leftPosition - rightPosition;
  });
}

function getDependencyOrderedRequirements(requested: ComponentId[]): ComponentId[] {
  const ordered: ComponentId[] = [];
  const addWithPrerequisites = (componentId: ComponentId) => {
    prerequisites[componentId].forEach(addWithPrerequisites);
    if (!ordered.includes(componentId)) ordered.push(componentId);
  };

  requested.forEach(addWithPrerequisites);
  return ordered;
}

function getClarifyingResponse(context: AgentContext): string {
  const userText = context.history
    .filter((turn) => turn.role === 'user')
    .map((turn) => turn.content)
    .join(' ')
    .toLowerCase();
  if (/\bissues?\b/.test(userText)) {
    return 'I can help configure issue retrieval. Which service should the issues come from, and where would you like to store them?';
  }
  return 'I can help configure GitHub issues, a Google Sheets destination, or both. What would you like to set up?';
}

function getCompletionMessage(context: AgentContext): string {
  if (context.latestSubmission) {
    return `Great, your ${componentNames[context.latestSubmission.componentId]} details are saved in this preview. The requested configuration is ready; nothing has been connected or executed.`;
  }
  return 'Your requested configuration is ready in this preview. Nothing has been connected or executed.';
}

function getNextStepMessage(context: AgentContext, componentId: ComponentId): string {
  const confirmation = context.latestSubmission
    ? `Thanks, your ${componentNames[context.latestSubmission.componentId]} details are saved. `
    : '';
  return `${confirmation}${promptForComponent[componentId]}`;
}

/**
 * Local rules-based preview only. Replace this service with an LLM-backed API
 * adapter when one is configured; no model is called from this application.
 */
export async function respondToConversation(context: AgentContext): Promise<AgentResponse> {
  await new Promise((resolve) => setTimeout(resolve, 350));

  const requested = getRequestedComponents(context);
  if (requested.length === 0) {
    return {
      message: getClarifyingResponse(context),
      conversationComplete: false,
    };
  }

  const requirements = getDependencyOrderedRequirements(requested);
  const nextComponent = requirements.find((componentId) => {
    if (context.configurations[componentId]) return false;
    return prerequisites[componentId].every((prerequisite) => Boolean(context.configurations[prerequisite]));
  });

  if (!nextComponent) {
    return {
      message: getCompletionMessage(context),
      conversationComplete: true,
    };
  }

  if (context.pendingComponents?.includes(nextComponent)) {
    return {
      message: `The ${componentNames[nextComponent]} form is ready above. Complete it when you’re ready, and I’ll use the submitted details to continue.`,
      conversationComplete: false,
    };
  }

  return {
    message: getNextStepMessage(context, nextComponent),
    component: { componentId: nextComponent },
    conversationComplete: false,
  };
}
