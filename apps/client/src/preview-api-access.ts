const activityApi = /^\/api\/(?:discord\/activity-config|token|session-profiles(?:\/(?:default\/(?:singleplayer|multiplayer|discord)|revisions\/[\w-]+\/(?:manifest|publications\/[\w:%.-]+)|[\w-]+))?)$/;
const accountActivityApi = /^\/api\/(?:auth\/(?:capabilities|register|login|verify|resend|password-reset(?:\/confirm)?|password-update|change-password|logout|logout-all)|me(?:\/(?:inventory|wallet|bank|wallet\/entries|bank\/sell))?|discord\/(?:link\/start|link\/callback|unlink))$/;

export function isActivityPreviewApiPath(path: string): boolean {
  return activityApi.test(path) || accountActivityApi.test(path);
}
