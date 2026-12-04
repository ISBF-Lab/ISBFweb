import { withoutPrefix } from "discourse/lib/get-url";

const WORKBENCH_PAGE =
  /^\/isbf\/(?:workbench(?:\/resume(?:\/.*)?)?|learning|library|careers|alumni|marketplace|mbti|teamup)\/?$/;
const ASSISTANT_PAGE = /^\/discourse-ai\/ai-bot\/conversations\/?$/;

const WORKBENCH_ROUTES = new Set([
  "isbfWorkbench",
  "isbfLearning",
  "isbfLibrary",
  "isbfCareers",
  "isbfResume",
  "isbfResumeGenerate",
  "isbfResumeShares",
  "isbfAlumni",
  "isbfMarketplace",
  "isbfMbti",
  "isbfTeamup",
]);

function usesForumAssistant(siteSettings) {
  return Boolean(
    siteSettings.ai_forum_assistant_enabled ||
    siteSettings.ai_forum_assistant_restrict_members
  );
}

export function workbenchEnabled(siteSettings) {
  return siteSettings.isbf_workbench_enabled !== false;
}

export function isClosedWorkbenchPage(siteSettings, url, routeName) {
  if (workbenchEnabled(siteSettings)) {
    return false;
  }

  const path = withoutPrefix(url?.split(/[?#]/, 1)[0] ?? "");
  return (
    WORKBENCH_ROUTES.has(routeName?.split(".", 1)[0]) ||
    WORKBENCH_PAGE.test(path) ||
    (usesForumAssistant(siteSettings) &&
      (routeName === "discourse-ai-bot-conversations" ||
        ASSISTANT_PAGE.test(path)))
  );
}
