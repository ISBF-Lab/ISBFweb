export function isForumAssistantHidden(siteSettings) {
  return (
    siteSettings.isbf_workbench_enabled === false &&
    Boolean(
      siteSettings.ai_forum_assistant_enabled ||
      siteSettings.ai_forum_assistant_restrict_members
    )
  );
}
